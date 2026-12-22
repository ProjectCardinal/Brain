'use strict';

/**
 * Cardinal/game.js
 * Core game constants, authority hierarchy, and the authoritative Item registry.
 *
 * ITEMS holds frozen records (never mutate them). Persistence lives in db.js; this module is pure memory.
 */

const STATES = new Set(['ALIVE', 'DEAD', 'POISONED', 'PARALYZED', 'STUNNED', 'BLEEDING']);

const ITEMS = new Map();
const MOBS = new Map();

let nextItemId = 1;

const THRESHOLD = 999; // Heathcliff / System Authority level

const PEASANT_MIN = 0;
const PEASANT_MAX = 5;
const ADMIN_MIN = 6;
const ADMIN_MAX = 10;

const CRUCIBLE_ID_RE = /^[A-Za-z0-9_:.-]{1,64}$/;
const TAG_RE = /^[a-z0-9_-]{1,24}$/;
const MAX_TAGS = 8;
const MAX_NAME_LENGTH = 64;

function numFromLimits(low, high) {
  if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) {
    throw new RangeError(`Invalid authority range: [${low}, ${high}]`);
  }
  const array = [];
  for (let i = low; i <= high; i++) array.push(i);
  return array;
}

const HIERARCHY = Object.freeze({
  Peasant: Object.freeze(numFromLimits(PEASANT_MIN, PEASANT_MAX)),
  Admin: Object.freeze(numFromLimits(ADMIN_MIN, ADMIN_MAX)),
  System: Object.freeze([THRESHOLD]),
});

/** Resolves a numeric authority level to its role class without boundary overlap. */
function getAuthorityClass(level) {
  if (!Number.isInteger(level) || level < PEASANT_MIN) return 'UNKNOWN';
  if (level <= PEASANT_MAX) return 'Peasant';
  if (level >= ADMIN_MIN && level <= ADMIN_MAX) return 'Admin';
  if (level === THRESHOLD) return 'System';
  return 'UNKNOWN';
}

function genNewId() {
  // Monotonic counter: O(1) and never reuses a destroyed id (saves reference ids forever).
  while (ITEMS.has(nextItemId)) nextItemId += 1;
  const id = nextItemId;
  nextItemId += 1;
  return id;
}

/** Clears the in-memory registry. Used when re-hydrating from the database (boot, tests). */
function resetItems() {
  ITEMS.clear();
  nextItemId = 1;
}

/**
 * Removes destroyed tombstones from the registry. The caller must also strip these ids from player
 * inventories and the database (see app.js POST /items/cleanup), otherwise holders keep dangling ids.
 * @returns {number[]} the removed internal ids
 */
function enumerateDestroyedItems() {
  const removed = [];
  for (const [id, rec] of ITEMS) {
    if (rec.Destroyed) {
      ITEMS.delete(id);
      removed.push(id);
    }
  }
  return removed;
}

/** Marks an item destroyed (tombstone). Returns the new record, or null if the id is unknown. */
function destroyItemById(internalId, reason) {
  const existing = ITEMS.get(internalId);
  if (!existing) return null;
  if (existing.Destroyed) return existing;
  const next = Object.freeze({
    ...existing,
    Destroyed: true,
    Reason: (reason && String(reason).trim()) || 'No reason provided',
  });
  ITEMS.set(internalId, next);
  return next;
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) throw new TypeError('tags must be an array of strings.');
  if (tags.length > MAX_TAGS) throw new RangeError(`At most ${MAX_TAGS} tags per item.`);
  const clean = [...new Set(tags.map((t) => String(t).trim().toLowerCase()))];
  for (const t of clean) {
    if (!TAG_RE.test(t)) throw new RangeError(`Invalid tag "${t}" (use a-z, 0-9, _ or -, max 24 chars).`);
  }
  return Object.freeze(clean);
}

class Item {
  /**
   * @param {object} [opts]
   * @param {number} [opts.internalId] Optional explicit id (>= 1, must be unused). Ids are never reused.
   * @param {string} [opts.itemname] Display name (max 64 chars)
   * @param {number} [opts.maxcount=64] Stack size 1..64
   * @param {boolean} [opts.unique=false] Forces stack size 1 and max ownership 1 per player
   * @param {string} [opts.category='General'] Category key for UI / MythicCrucible mapping
   * @param {string|null} [opts.crucibleId=null] MythicCrucible item internal name that renders this item in-game
   * @param {string[]} [opts.tags=[]] Free-form lowercase tags, e.g. ['sword', 'one-handed', 'light']
   */
  constructor({
    internalId,
    itemname = '',
    maxcount = 64,
    unique = false,
    category = 'General',
    crucibleId = null,
    tags = [],
  } = {}) {
    if (internalId !== undefined && internalId !== null) {
      if (!Number.isInteger(internalId) || internalId < 1) {
        throw new RangeError('internalId must be a positive integer.');
      }
      if (ITEMS.has(internalId)) {
        throw Object.assign(new Error(`Item ID collision: ${internalId} already exists.`), { status: 409 });
      }
    } else {
      internalId = undefined;
    }

    if (!Number.isInteger(maxcount) || maxcount < 1 || maxcount > 64) {
      throw new RangeError('maxcount must be an integer between 1 and 64.');
    }
    const name = String(itemname ?? '').trim() || 'New Item';
    if (name.length > MAX_NAME_LENGTH) throw new RangeError(`itemname is limited to ${MAX_NAME_LENGTH} characters.`);
    if (crucibleId !== null && crucibleId !== undefined && !CRUCIBLE_ID_RE.test(String(crucibleId))) {
      throw new RangeError('crucibleId may only contain letters, digits, _ : . - (max 64 chars).');
    }

    const assignedId = internalId !== undefined ? internalId : genNewId();
    if (assignedId >= nextItemId) nextItemId = assignedId + 1;

    this.internalId = assignedId;
    this.itemname = name;
    this.maxcount = unique ? 1 : maxcount;
    this.unique = Boolean(unique);
    this.category = String(category || 'General');
    this.crucibleId = crucibleId ? String(crucibleId) : null;
    this.tags = normalizeTags(tags);
    this.destroyed = false;
    this.reason = null;

    ITEMS.set(
      this.internalId,
      Object.freeze({
        internalId: this.internalId,
        Name: this.itemname,
        StackSize: this.maxcount,
        Unique: this.unique,
        Category: this.category,
        CrucibleId: this.crucibleId,
        Tags: this.tags,
        Destroyed: false,
        Reason: null,
      }),
    );
  }

  /** Tombstones the item. Holders are cleaned up lazily (Player.getInventory) or via POST /items/cleanup. */
  destroy(reason) {
    if (this.destroyed) return;
    const rec = destroyItemById(this.internalId, reason);
    this.destroyed = true;
    this.reason = rec ? rec.Reason : (reason && String(reason).trim()) || 'No reason provided';
  }
}

/**
 * Temporary MythicMobs existence check.
 * TODO: pin the exact MythicMobs version, verify the plugin is enabled, validate the identifier,
 * query the documented mob/template registry, return false for missing templates, distinguish
 * missing definitions from API failures, and add integration tests against that exact version.
 * This permissive placeholder is NOT proof that the external mob exists.
 * @param {string} identifier
 */
function checkIfMM(identifier) {
  void identifier;
  return 'unverified';
}

class Mob {
  /**
   * @param {object} [opts]
   * @param {string} [opts.internalId] Internal Id used in MythicMobs
   * @param {string} [opts.faction] Internal Faction indentifier used in MythicMobs
   * @param {number} [opts.attack] Internal Attack used in MythicMobs
   * @param {number} [opts.health] Internal Health used in MythicMobs
   * @param {number} [opts.level] Internal Level used in MythicMobs
   * @param {string} [opts.scaleFactor] MythicMobs scale factor/equation used to calculate 'Mob Level'
   */
  constructor({
    internalId,
    faction = 'none',
    attack = 0,
    health = 1,
    level,
    scaleFactor,
  } = {}) {
    if (internalId !== undefined && internalId !== null) {
      if (!(typeof(internalId)=='string') || checkIfMM(internalId) === false) {
        throw new TypeError('internalId must be a mythicmobs identifier');
      }
      if (MOBS.has(internalId)) {
        throw Object.assign(new Error(`Mob ID collision: ${internalId} already exists.`), { status: 409 });
      }
    }

    if (!Number.isInteger(health) || health <1) {
      throw new RangeError('Health must be greater then 0.');
    }
    if (!Number.isInteger(attack) || attack < 0) {
      throw new RangeError('Attack cannot be negative');
    }
    if (!Number.isInteger(level) || health <1) {
      throw new RangeError('Health must be greater then 0.');
    }
    const name = String(itemname ?? '').trim() || 'New Item';
    if (name.length > MAX_NAME_LENGTH) throw new RangeError(`itemname is limited to ${MAX_NAME_LENGTH} characters.`);
    if (crucibleId !== null && crucibleId !== undefined && !CRUCIBLE_ID_RE.test(String(crucibleId))) {
      throw new RangeError('crucibleId may only contain letters, digits, _ : . - (max 64 chars).');
    }

    const assignedId = internalId !== undefined ? internalId : genNewId();
    if (assignedId >= nextItemId) nextItemId = assignedId + 1;

    this.internalId = assignedId;
    this.itemname = name;
    this.maxcount = unique ? 1 : maxcount;
    this.unique = Boolean(unique);
    this.category = String(category || 'General');
    this.crucibleId = crucibleId ? String(crucibleId) : null;
    this.tags = normalizeTags(tags);
    this.destroyed = false;
    this.reason = null;

    ITEMS.set(
      this.internalId,
      Object.freeze({
        internalId: this.internalId,
        Name: this.itemname,
        StackSize: this.maxcount,
        Unique: this.unique,
        Category: this.category,
        CrucibleId: this.crucibleId,
        Tags: this.tags,
        Destroyed: false,
        Reason: null,
      }),
    );
  }

  /** Tombstones the item. Holders are cleaned up lazily (Player.getInventory) or via POST /items/cleanup. */
  destroy(reason) {
    if (this.destroyed) return;
    const rec = destroyItemById(this.internalId, reason);
    this.destroyed = true;
    this.reason = rec ? rec.Reason : (reason && String(reason).trim()) || 'No reason provided';
  }
}


/** @returns {Readonly<object>|undefined} frozen registry record */
function findItem(internalId) {
  return ITEMS.get(internalId);
}

/** Rebuilds an Item from a database row (db.loadItems()), including its tombstone state. */
function restoreItem(row) {
  const item = new Item({
    internalId: row.internal_id,
    itemname: row.name,
    maxcount: row.stack_size,
    unique: Boolean(row.is_unique),
    category: row.category,
    crucibleId: row.crucible_id ?? null,
    tags: row.tags ?? [],
  });
  if (row.destroyed) item.destroy(row.reason || 'Destroyed');
  return item;
}

module.exports = {
  Item,
  STATES,
  THRESHOLD,
  HIERARCHY,
  ITEMS,
  getAuthorityClass,
  findItem,
  genNewId,
  numFromLimits,
  enumerateDestroyedItems,
  destroyItemById,
  restoreItem,
  resetItems,
};
