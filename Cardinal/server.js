'use strict';

/**
 * Cardinal/server.js
 * Authoritative PlayerRegistry (in-memory index) and server variables.
 * Durable storage is db.js; this class is only the live index the HTTP layer reads.
 */

const MAX_PLAYERS = Number(process.env.CARDINAL_MAX_PLAYERS) || 100;

const NODES = Object.freeze(['main', 'dungeon', 'offline']);

function conflict(message) {
  return Object.assign(new Error(message), { status: 409 });
}

class PlayerRegistry {
  constructor(maxPlayers = MAX_PLAYERS) {
    if (!Number.isInteger(maxPlayers) || maxPlayers < 1) {
      throw new RangeError('maxPlayers must be a positive integer.');
    }
    this.size = this.maxPlayers = maxPlayers;
    this.playersById = new Map();
    this.playersByUuid = new Map();
    this.nextId = 0;
    this.serverVariables = new Map([
      ['highestUnlockedFloor', 1],
      ['maintenanceMode', false],
      ['activeWorldEvent', null],
    ]);
    
  }

  getRegisteredCount() {
    return this.playersById.size;
  }

  /**
   * Reserves an id for a new or restored player.
   * @param {string|null} uuid
   * @param {{forcedId?: number|null, restoring?: boolean}} [opts]
   *   forcedId + restoring: re-attach a player loaded from the database with its ORIGINAL id.
   *   Restoring bypasses the player cap (lowering CARDINAL_MAX_PLAYERS must not make Cardinal unbootable).
   */
  allocateId(uuid, { forcedId = null, restoring = false } = {}) {
    if (!restoring && this.playersById.size >= this.maxPlayers) {
      throw conflict(`Server player limit reached (${this.maxPlayers}).`);
    }
    if (uuid && this.playersByUuid.has(uuid)) {
      throw conflict(`Player UUID already registered: ${uuid}`);
    }
    if (forcedId !== null && forcedId !== undefined) {
      if (!Number.isInteger(forcedId) || forcedId < 0) throw new RangeError('forcedId must be a non-negative integer.');
      if (this.playersById.has(forcedId)) throw conflict(`Player id already in use: ${forcedId}`);
      if (forcedId >= this.nextId) this.nextId = forcedId + 1;
      return forcedId;
    }
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  registerPlayer(player) {
    this.playersById.set(player.id, player);
    if (player.uuid) this.playersByUuid.set(player.uuid, player.id);
    return player;
  }

  getById(id) {
    return this.playersById.get(id);
  }

  getByUuid(uuid) {
    const id = this.playersByUuid.get(uuid);
    return id !== undefined ? this.playersById.get(id) : undefined;
  }

  removeByUuid(uuid) {
    const id = this.playersByUuid.get(uuid);
    if (id === undefined) return false;
    this.playersByUuid.delete(uuid);
    this.playersById.delete(id);
    return true;
  }

  setServerVar(key, value) {
    if (!key || typeof key !== 'string') throw new TypeError('Variable key must be a non-empty string.');
    this.serverVariables.set(key, value);
  }

  deleteServerVar(key) {
    return this.serverVariables.delete(key);
  }

  getAllServerVars() {
    return Object.fromEntries(this.serverVariables.entries());
  }

  getServerVar(key) {
    return this.serverVariables.get(key);
  }

  listPlayers() {
    return Array.from(this.playersById.values());
  }

  /** Players whose session is currently held by a game node (not 'offline'). */
  listActivePlayers() {
    return this.listPlayers().filter((p) => p.ownerNode !== 'offline');
  }
}

const defaultRegistry = new PlayerRegistry(MAX_PLAYERS);

function addNewPlayer(uuid) {
  return defaultRegistry.allocateId(uuid);
}

module.exports = {
  MAX_PLAYERS,
  NODES,
  PlayerRegistry,
  defaultRegistry,
  addNewPlayer,
  getRegisteredCount: () => defaultRegistry.getRegisteredCount(),
};
