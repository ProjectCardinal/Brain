'use strict';

/**
 * Cardinal/player.js
 * Authoritative player entity, inventory/equipment rules, proficiency, capabilities,
 * dirty-flag tracking, and status/mastery progression.
 *
 * Anti-cheat invariant: clients NEVER mutate any field here directly. Every update enters
 * through an authenticated Paper game node (SAOMainServer / SAODungeonServer), and privileged
 * authority/capability grants require Cardinal's separate approval secret.
 */

const { STATES, getAuthorityClass, Item, findItem } = require('./game');
const { defaultRegistry } = require('./server');
const {
  calculateAntiParalysisRequirement,
  applyStruggleXp,
  MAX_PRESSES_PER_BATCH,
  WEAPON_TYPES,
  MAX_PROFICIENCY,
} = require('./skills');

const MAX_INVENTORY_SLOTS = Number(process.env.CARDINAL_MAX_INVENTORY_SLOTS) || 54;
const MAX_REACTION_SAMPLES = 20;
const MAX_ITEM_COUNT_PER_CALL = 100_000;
const EQUIPMENT_SLOTS = Object.freeze(['mainHand', 'offHand', 'armor']);
const MAIN_HAND_TAGS = new Set(['weapon', 'sword', 'dagger', 'rapier', 'spear', 'mace', 'bow']);

function normalizeEquipment(raw) {
  const out = { mainHand: null, offHand: null, armor: null };
  if (raw && typeof raw === 'object') {
    for (const slot of EQUIPMENT_SLOTS) {
      const val = raw[slot];
      if (Number.isInteger(val) && val > 0) out[slot] = val;
    }
  }
  return out;
}

class Player {
  /**
   * @param {object} [opts]
   * @param {number|null} [opts.id] Only for restoring a saved player (keeps its original id).
   * @param {boolean} [opts.restoring] True when rebuilding from the database (bypasses the player cap).
   */
  constructor({
    id = null,
    restoring = false,
    uuid = null,
    displayname = '',
    username = 'Adventurer',
    skills = new Map(),
    inventory = new Map(),
    proficiency = new Map(),
    equipment = null,
    capabilities = new Set(),
    panelRevision = 1,
    currency = 0,
    state = 'ALIVE',
    authority = 0,
    floor = 1,
    ownerNode = 'main',
    reactionSamples = [],
    maxSlots = MAX_INVENTORY_SLOTS,
    registry = defaultRegistry,
  } = {}) {
    this.id = registry.allocateId(uuid, { forcedId: id, restoring });
    this.uuid = uuid || `local-${this.id}`;
    this.username = String(username).trim() || `Player${this.id}`;
    this.displayname = String(displayname).trim() || this.username;
    this.skills = new Map(skills);
    this.inventory = new Map(inventory);
    this.proficiency = new Map(proficiency);
    this.equipment = normalizeEquipment(equipment);
    this.capabilities = new Set(capabilities);
    this.panelRevision = Number.isInteger(panelRevision) && panelRevision >= 1 ? panelRevision : 1;
    this.currency = Math.max(0, Math.floor(Number(currency) || 0));
    this.state = STATES.has(state) ? state : 'ALIVE';
    this.authority = Number.isInteger(authority) && authority >= 0 ? authority : 0;
    this.authorityClass = getAuthorityClass(this.authority);
    this.floor = Math.max(1, Math.min(100, Math.floor(Number(floor)) || 1));
    this.ownerNode = ownerNode || 'main';
    this.maxSlots = Math.max(1, Math.floor(maxSlots));
    this.reactionSamples = Array.isArray(reactionSamples)
      ? reactionSamples.filter((n) => Number.isFinite(n) && n > 0).slice(-MAX_REACTION_SAMPLES)
      : [];
    this.paralysisPresses = 0;
    this.dirty = !restoring;

    if (!this.skills.has('anti_paralysis')) {
      this.skills.set('anti_paralysis', { level: 0, xp: 0 });
    }
    this.paralysisRequired = calculateAntiParalysisRequirement(this.skills.get('anti_paralysis').level);

    registry.registerPlayer(this);
  }

  markDirty() {
    this.dirty = true;
  }

  clearDirty() {
    this.dirty = false;
  }

  bumpPanelRevision() {
    this.panelRevision += 1;
    this.markDirty();
    return this.panelRevision;
  }

  setAuthority(level) {
    if (getAuthorityClass(level) === 'UNKNOWN') {
      throw new RangeError(`Invalid authority level: ${String(level)} (allowed: 0-10 or 999).`);
    }
    this.authority = level;
    this.authorityClass = getAuthorityClass(level);
    this.bumpPanelRevision();
  }

  setState(state) {
    if (!STATES.has(state)) throw new TypeError(`Invalid state: ${String(state)}`);
    this.state = state;
    this.paralysisPresses = 0;
    if (state === 'PARALYZED') {
      this.paralysisRequired = calculateAntiParalysisRequirement(this.skills.get('anti_paralysis')?.level ?? 0);
    }
    this.markDirty();
  }

  hasItem(internalId) {
    const amount = this.inventory.get(internalId) ?? 0;
    return { has: this.inventory.has(internalId), amount };
  }

  /** @param {Item} item an Item instance @param {number} [count=1] */
  addItem(item, count = 1) {
    if (!(item instanceof Item)) throw new TypeError('Is not a valid Item instance.');
    this.addItemById(item.internalId, count);
  }

  /** Adds by registry id (what the HTTP layer uses). Enforces unique items and slot capacity. */
  addItemById(internalId, count = 1) {
    const record = findItem(internalId);
    if (!record || record.Destroyed) {
      throw new TypeError('Item does not exist or has been destroyed.');
    }
    if (!Number.isInteger(count) || count <= 0 || count > MAX_ITEM_COUNT_PER_CALL) {
      throw new RangeError(`count must be a positive integer (max ${MAX_ITEM_COUNT_PER_CALL}).`);
    }

    const { amount } = this.hasItem(internalId);
    const nextAmount = amount + count;
    if (record.Unique && nextAmount > 1) {
      throw new RangeError(`Unique item "${record.Name}" cannot exceed quantity 1.`);
    }

    const oldItemSlots = amount > 0 ? Math.ceil(amount / record.StackSize) : 0;
    const newItemSlots = Math.ceil(nextAmount / record.StackSize);
    const projectedSlots = this.getUsedSlots() - oldItemSlots + newItemSlots;
    if (projectedSlots > this.maxSlots) {
      throw new RangeError(`Inventory capacity exceeded (${projectedSlots}/${this.maxSlots} slots).`);
    }

    this.inventory.set(internalId, nextAmount);
    this.markDirty();
  }

  removeItem(internalId, count = 1) {
    if (!Number.isInteger(count) || count <= 0) throw new RangeError('count must be a positive integer.');
    const { has, amount } = this.hasItem(internalId);
    if (!has || amount < count) return false;
    const remaining = amount - count;
    if (remaining === 0) {
      this.inventory.delete(internalId);
      for (const slot of EQUIPMENT_SLOTS) {
        if (this.equipment[slot] === internalId) this.equipment[slot] = null;
      }
    } else {
      this.inventory.set(internalId, remaining);
      if (this.equipment.mainHand === internalId && this.equipment.offHand === internalId && remaining < 2) {
        this.equipment.offHand = null;
      }
    }
    this.markDirty();
    return true;
  }

  /**
   * Equips an owned item into mainHand, offHand, or armor using tag-based rules:
   * - offHand accepts shields, or light swords ONLY if the player currently holds `dual_blades`.
   * - A unique item (or single copy of a stackable weapon) cannot fill both hand slots.
   */
  equipItem(slot, internalId) {
    if (!EQUIPMENT_SLOTS.includes(slot)) {
      throw new RangeError(`Invalid equipment slot "${String(slot)}" (allowed: ${EQUIPMENT_SLOTS.join(', ')}).`);
    }
    const id = Number(internalId);
    const record = Number.isInteger(id) ? findItem(id) : undefined;
    if (!record || record.Destroyed) {
      throw Object.assign(new Error('Item does not exist or has been destroyed.'), { status: 404 });
    }
    const owned = this.hasItem(id).amount;
    if (owned < 1) {
      throw Object.assign(new Error('Player does not own that item.'), { status: 409 });
    }

    const tags = new Set(record.Tags || []);
    if (slot === 'mainHand') {
      const ok = [...tags].some((t) => MAIN_HAND_TAGS.has(t));
      if (!ok) throw new RangeError(`Item "${record.Name}" lacks a weapon tag for mainHand.`);
      if (this.equipment.offHand === id && (record.Unique || owned < 2)) {
        throw Object.assign(new Error('Cannot equip the same single copy in both hands.'), { status: 409 });
      }
    } else if (slot === 'offHand') {
      const isShield = tags.has('shield');
      const isLightSword = tags.has('light') && tags.has('sword');
      if (isLightSword && !this.skills.has('dual_blades')) {
        throw Object.assign(new Error('Dual-wielding a light sword in offHand requires the dual_blades skill.'), { status: 403 });
      }
      if (!isShield && !isLightSword) {
        throw new RangeError(`Item "${record.Name}" cannot be equipped in offHand (requires shield or dual_blades + light sword).`);
      }
      if (this.equipment.mainHand === id && (record.Unique || owned < 2)) {
        throw Object.assign(new Error('Cannot equip the same single copy in both hands.'), { status: 409 });
      }
    } else if (slot === 'armor') {
      if (!tags.has('armor')) {
        throw new RangeError(`Item "${record.Name}" lacks the "armor" tag.`);
      }
    }

    this.equipment[slot] = id;
    this.markDirty();
    return { ...this.equipment };
  }

  unequipSlot(slot) {
    if (!EQUIPMENT_SLOTS.includes(slot)) {
      throw new RangeError(`Invalid equipment slot "${String(slot)}" (allowed: ${EQUIPMENT_SLOTS.join(', ')}).`);
    }
    this.equipment[slot] = null;
    this.markDirty();
    return { ...this.equipment };
  }

  addProficiency(weaponType, amount) {
    if (!WEAPON_TYPES.has(weaponType)) {
      throw new RangeError(`Unknown weaponType "${String(weaponType)}".`);
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_PROFICIENCY) {
      throw new RangeError(`Proficiency delta must be an integer between 1 and ${MAX_PROFICIENCY}.`);
    }
    const current = this.proficiency.get(weaponType) ?? 0;
    const next = Math.min(MAX_PROFICIENCY, current + amount);
    this.proficiency.set(weaponType, next);
    this.markDirty();
    return { weaponType, previous: current, value: next };
  }

  getUsedSlots() {
    let slots = 0;
    this.inventory.forEach((qty, itemId) => {
      const rec = findItem(itemId);
      slots += Math.ceil(qty / (rec ? rec.StackSize : 1));
    });
    return slots;
  }

  recordReaction(reactionMs) {
    if (!Number.isFinite(reactionMs) || reactionMs < 50 || reactionMs > 5000) {
      throw new RangeError('reactionMs must be between 50 and 5000 milliseconds.');
    }
    this.reactionSamples.push(Math.round(reactionMs));
    if (this.reactionSamples.length > MAX_REACTION_SAMPLES) this.reactionSamples.shift();
    this.markDirty();
    return this.getMedianReactionMs();
  }

  getMedianReactionMs() {
    if (this.reactionSamples.length === 0) return null;
    const sorted = [...this.reactionSamples].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }

  /**
   * Registers a batch of validated Spacebar presses while PARALYZED.
   * @param {number} [presses=1] positive integer, clamped to MAX_PRESSES_PER_BATCH per call
   */
  registerParalysisStruggle(presses = 1) {
    if (this.state !== 'PARALYZED') return { cleared: false, remaining: 0 };
    const n = Math.floor(Number(presses));
    if (!Number.isFinite(n) || n < 1) throw new RangeError('presses must be a positive integer.');
    const safeDelta = Math.min(MAX_PRESSES_PER_BATCH, n);
    this.paralysisPresses += safeDelta;

    const skill = applyStruggleXp(this.skills.get('anti_paralysis') || { level: 0, xp: 0 }, safeDelta);
    this.skills.set('anti_paralysis', skill);

    const cleared = this.paralysisPresses >= this.paralysisRequired;
    if (cleared) {
      this.state = 'ALIVE';
      this.paralysisPresses = 0;
      this.paralysisRequired = calculateAntiParalysisRequirement(skill.level);
    }
    this.markDirty();
    return {
      cleared,
      masteryLevel: skill.level,
      required: this.paralysisRequired,
      remaining: Math.max(0, this.paralysisRequired - this.paralysisPresses),
    };
  }

  /**
   * Inventory keyed by item name (name collisions get an " #id" suffix).
   * Entries whose item was removed from the registry are reported as "[Missing #id]".
   */
  getInventory() {
    const obj = {};
    this.inventory.forEach((val, key) => {
      const item = findItem(key);
      if (!item) {
        obj[`[Missing #${key}]`] = { internalId: key, total: val, stacks: val, destroyed: true };
        return;
      }
      const label = item.Name in obj ? `${item.Name} #${key}` : item.Name;
      obj[label] = {
        internalId: key,
        total: val,
        stacks: Math.ceil(val / item.StackSize),
        destroyed: item.Destroyed,
      };
    });
    return obj;
  }

  toJSON() {
    return {
      id: this.id,
      uuid: this.uuid,
      username: this.username,
      displayname: this.displayname,
      currency: this.currency,
      state: this.state,
      authority: this.authority,
      authorityClass: this.authorityClass,
      floor: this.floor,
      ownerNode: this.ownerNode,
      panelRevision: this.panelRevision,
      usedSlots: this.getUsedSlots(),
      maxSlots: this.maxSlots,
      medianReactionMs: this.getMedianReactionMs(),
      inventory: this.getInventory(),
      equipment: { ...this.equipment },
      proficiency: Object.fromEntries(this.proficiency.entries()),
      skills: Object.fromEntries(this.skills.entries()),
      capabilities: [...this.capabilities].sort(),
    };
  }
}

module.exports = { Player, MAX_INVENTORY_SLOTS, EQUIPMENT_SLOTS };
