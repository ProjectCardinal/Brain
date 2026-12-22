'use strict';

/**
 * Cardinal/player.js
 * Authoritative player entity, inventory rules, and status/mastery progression.
 *
 * TODO [Anti-Cheat Blueprint]:
 *   - Rate-limit struggle presses (about 18/s) in SAOMainServer BEFORE forwarding batches to Cardinal.
 *   - Cardinal already writes audit rows for inventory changes (db.logAudit); add a periodic job that flags
 *     players whose item counts rise without a matching audit event (dupe detection).
 * TODO [Equipment]: equipment slots (main hand, off hand, armor) once items carry slot tags.
 */

const { STATES, getAuthorityClass, Item, findItem } = require('./game');
const { defaultRegistry, PlayerRegistry } = require('./server');
const {
  calculateAntiParalysisRequirement,
  applyStruggleXp,
  MAX_PRESSES_PER_BATCH,
} = require('./skills');

const MAX_INVENTORY_SLOTS = Number(process.env.CARDINAL_MAX_INVENTORY_SLOTS) || 54;
const MAX_REACTION_SAMPLES = 20;
const MAX_ITEM_COUNT_PER_CALL = 100_000;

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

    if (!this.skills.has('anti_paralysis')) {
      this.skills.set('anti_paralysis', { level: 0, xp: 0 });
    }
    this.paralysisRequired = calculateAntiParalysisRequirement(this.skills.get('anti_paralysis').level);

    registry.registerPlayer(this);
  }

  setState(state) {
    if (!STATES.has(state)) throw new TypeError(`Invalid state: ${String(state)}`);
    this.state = state;
    this.paralysisPresses = 0;
    if (state === 'PARALYZED') {
      this.paralysisRequired = calculateAntiParalysisRequirement(this.skills.get('anti_paralysis')?.level ?? 0);
    }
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
  }

  removeItem(internalId, count = 1) {
    if (!Number.isInteger(count) || count <= 0) throw new RangeError('count must be a positive integer.');
    const { has, amount } = this.hasItem(internalId);
    if (!has || amount < count) return false;
    const remaining = amount - count;
    if (remaining === 0) this.inventory.delete(internalId);
    else this.inventory.set(internalId, remaining);
    return true;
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
      usedSlots: this.getUsedSlots(),
      maxSlots: this.maxSlots,
      medianReactionMs: this.getMedianReactionMs(),
      inventory: this.getInventory(),
      skills: Object.fromEntries(this.skills.entries()),
    };
  }
}
/**
 * @param {Date} Date 
 */
function parse(Date) {let IUX = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];let date = Date.toUTCString().split(' ');date.shift();for (let i = 0; i < IUX.length; i++) if(date[1]==IUX[i])date[1]=i+1;date[4]=(Date.getUTCMilliseconds().toString());date=date.join(':');return date}

class AnalyzedPlayer extends Player {
  constructor(Player,{
    floorData = {},
    mobData = {},
    Deaths = {Counter:0,Document:[]},
    Quits = {Counter:0,Document:[]},
    Skills = {}

  } = {}) {
    super(Player,Player.registry = new PlayerRegistry(defaultRegistry.size));
    this.floorData = floorData
    this.mobData = mobData
    
    this.DetailedDeaths = Deaths
    this.Quits = Quits
    this.DetailedSkills = Skills

    this.doc = Deaths.Document;
    this.doc2 = Quits.Document;
  }
  /**
   * @param {Date} time 
   */
  registerDeath(time,reason,killedBy) {
    const stamp = parse(time);
    this.doc.push(stamp)
    this.DetailedDeaths.Counter++;
  }
  
}

module.exports = { Player, AnalyzedPlayer, MAX_INVENTORY_SLOTS };
