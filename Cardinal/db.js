'use strict';

/**
 * Cardinal/db.js
 * Persistent SQLite storage using Node's built-in node:sqlite (Node 22.5+).
 *
 * Design rules:
 *  - Every multi-statement write runs inside ONE transaction (a crash can never leave half a player).
 *  - Schema changes are versioned migrations (PRAGMA user_version). Old databases upgrade in place.
 *  - Single-use things (transfer tokens, reward claims) are enforced by the database, not by memory.
 *
 * Tables:
 *   items, players, inventory, player_skills, server_variables, transfer_tokens   (v1)
 *   audit_log, boss_clears, reward_claims + items.crucible_id / items.tags_json   (v2)
 *   historical profiling and mob definitions                                    (v3)
 *   neuron_scenes                                                              (v4)
 */

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHistoricalProfiler } = require('./profiling');
const { createAdvancedProfiling } = require('./profiling-advanced');

const DEFAULT_DB_PATH = process.env.CARDINAL_DB_PATH || path.join(process.cwd(), 'data', 'cardinal.sqlite');

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
}

function addColumnIfMissing(db, table, column, ddl) {
  if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

const MIGRATIONS = [
  {
    version: 1,
    name: 'baseline schema',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS items (
          internal_id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          stack_size INTEGER NOT NULL CHECK (stack_size BETWEEN 1 AND 64),
          is_unique INTEGER NOT NULL DEFAULT 0,
          category TEXT NOT NULL DEFAULT 'General',
          destroyed INTEGER NOT NULL DEFAULT 0,
          reason TEXT,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS players (
          id INTEGER PRIMARY KEY,
          uuid TEXT NOT NULL UNIQUE,
          username TEXT NOT NULL,
          displayname TEXT NOT NULL,
          currency INTEGER NOT NULL DEFAULT 0,
          state TEXT NOT NULL DEFAULT 'ALIVE',
          authority INTEGER NOT NULL DEFAULT 0,
          floor INTEGER NOT NULL DEFAULT 1,
          owner_node TEXT NOT NULL DEFAULT 'main',
          reaction_samples_json TEXT NOT NULL DEFAULT '[]',
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS inventory (
          player_id INTEGER NOT NULL,
          item_id INTEGER NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          PRIMARY KEY (player_id, item_id),
          FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
          FOREIGN KEY (item_id) REFERENCES items(internal_id)
        );

        CREATE TABLE IF NOT EXISTS player_skills (
          player_id INTEGER NOT NULL,
          skill_id TEXT NOT NULL,
          level INTEGER NOT NULL DEFAULT 0,
          xp INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (player_id, skill_id),
          FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS server_variables (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transfer_tokens (
          token TEXT PRIMARY KEY,
          player_uuid TEXT NOT NULL,
          target_server TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          consumed INTEGER NOT NULL DEFAULT 0
        );
      `);
      // Databases created by very early builds lack this column.
      addColumnIfMissing(db, 'players', 'reaction_samples_json', "TEXT NOT NULL DEFAULT '[]'");
    },
  },
  {
    version: 2,
    name: 'crucible ids, tags, audit log, boss clears, reward claims',
    up(db) {
      addColumnIfMissing(db, 'items', 'crucible_id', 'TEXT');
      addColumnIfMissing(db, 'items', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
      db.exec(`
        CREATE TABLE IF NOT EXISTS audit_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          player_uuid TEXT,
          action TEXT NOT NULL,
          detail_json TEXT NOT NULL DEFAULT '{}',
          source_node TEXT NOT NULL DEFAULT 'cardinal'
        );
        CREATE INDEX IF NOT EXISTS idx_audit_player ON audit_log (player_uuid, id DESC);

        CREATE TABLE IF NOT EXISTS boss_clears (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          floor INTEGER NOT NULL CHECK (floor BETWEEN 1 AND 100),
          boss_id TEXT NOT NULL,
          cleared_at INTEGER NOT NULL,
          last_attack_uuid TEXT,
          party_json TEXT NOT NULL DEFAULT '[]',
          first_clear INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_boss_floor ON boss_clears (floor, boss_id, id);

        CREATE TABLE IF NOT EXISTS reward_claims (
          claim_key TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL,
          summary_json TEXT NOT NULL DEFAULT '{}'
        );
      `);
    },
  },
  {
    version: 3,
    name: 'permanent historical profiling, mob definitions, and mob skill definitions',
    up(db) {
      createHistoricalProfiler(db);
    },
  },
  {
    version: 4,
    name: 'Neuron dungeon visual definitions',
    up(db) {
      db.exec('CREATE TABLE IF NOT EXISTS neuron_scenes (id TEXT PRIMARY KEY, definition TEXT NOT NULL)');
    },
  },
  {
    version: 5,
    name: 'Durable replay receipts for signed requests',
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS signed_requests (
        node TEXT NOT NULL, nonce TEXT NOT NULL, expiry INTEGER NOT NULL,
        PRIMARY KEY(node, nonce)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS request_expiry ON signed_requests(expiry);`);
    },
  },
  { version: 6, name: 'Recoverable bridge leases', up: require('./ownership').install },
  {
    version: 7,
    name: 'proficiency, equipment, capabilities, panel revisions, and relay request replay cache',
    up(db) {
      addColumnIfMissing(db, 'players', 'panel_revision', 'INTEGER NOT NULL DEFAULT 1');
      db.exec(`
        CREATE TABLE IF NOT EXISTS player_proficiency (
          player_id INTEGER NOT NULL,
          weapon_type TEXT NOT NULL,
          value INTEGER NOT NULL DEFAULT 0 CHECK (value BETWEEN 0 AND 1000),
          PRIMARY KEY (player_id, weapon_type),
          FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS player_equipment (
          player_id INTEGER NOT NULL,
          slot TEXT NOT NULL CHECK (slot IN ('mainHand', 'offHand', 'armor')),
          item_id INTEGER NOT NULL,
          PRIMARY KEY (player_id, slot),
          FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
          FOREIGN KEY (item_id) REFERENCES items(internal_id)
        );

        CREATE TABLE IF NOT EXISTS player_capabilities (
          player_uuid TEXT NOT NULL,
          capability TEXT NOT NULL,
          granted_by TEXT NOT NULL DEFAULT 'cardinal',
          granted_at INTEGER NOT NULL,
          PRIMARY KEY (player_uuid, capability)
        );

        CREATE TABLE IF NOT EXISTS system_panel_requests (
          request_id TEXT PRIMARY KEY,
          player_uuid TEXT NOT NULL,
          action_id TEXT NOT NULL,
          result_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_panel_req_time ON system_panel_requests (created_at);
      `);
    },
  },
  { version:8, name:'Completed cinematic introductions', up(db) {
    db.exec(`CREATE TABLE cinematic_views (
      uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
      cinematic TEXT NOT NULL, PRIMARY KEY(uuid,cinematic)
    ) WITHOUT ROWID`);
  }},
  { version:9, name:'Field surveys and transferable chart editions', up(db) {
    db.exec(`
      CREATE TABLE cartographers (
        uuid TEXT PRIMARY KEY REFERENCES players(uuid) ON DELETE CASCADE,
        level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100)
      );
      CREATE TABLE surveys (
        uuid TEXT REFERENCES cartographers(uuid) ON DELETE CASCADE,
        floor INTEGER, scope TEXT, data TEXT NOT NULL, PRIMARY KEY(uuid,floor,scope)
      ) WITHOUT ROWID;
      CREATE TABLE editions (
        id INTEGER PRIMARY KEY, author TEXT NOT NULL, floor INTEGER, scope TEXT, data TEXT NOT NULL
      );
      CREATE TABLE map_items (
        token TEXT PRIMARY KEY, edition INTEGER NOT NULL REFERENCES editions(id),
        issuer TEXT NOT NULL, pending INTEGER NOT NULL DEFAULT 1, claimed TEXT
      );
      CREATE UNIQUE INDEX one_delivery ON map_items(issuer) WHERE pending=1;
      CREATE INDEX map_receipts ON map_items(claimed,edition);
      CREATE INDEX map_authors ON editions(author,floor,scope);
    `);
  }},
  { version: 10, name: 'Development studio definitions', up: require('./studio').install },
  { version: 11, name: 'Realm services and custody history', up: require('./realm/store').install },
];

const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
if (MIGRATIONS.some((step,index)=>step.version!==index+1)) throw new Error('Nonconsecutive database migrations');

function openDatabase(dbPath = DEFAULT_DB_PATH, {mapSites}={}) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  // ---- transactions (re-entrant: inner calls join the outer transaction) ----
  let txDepth = 0;
  function tx(fn) {
    if (txDepth > 0) return fn();
    db.exec('BEGIN IMMEDIATE');
    txDepth = 1;
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* connection already rolled back */
      }
      throw err;
    } finally {
      txDepth = 0;
    }
  }

  // ---- migrations ----
  const currentVersion = db.prepare('PRAGMA user_version').get().user_version;
  if (currentVersion > SCHEMA_VERSION) {
    db.close();
    throw new Error('Database is newer than this build');
  }
  for (const m of MIGRATIONS) {
    if (m.version <= currentVersion) continue;
    tx(() => {
      m.up(db);
      db.exec(`PRAGMA user_version = ${Number(m.version)}`);
    });
  }

  // Share Brain's existing SQLite connection and transaction boundary.
  const profiling = createHistoricalProfiler(db, tx);
  const advancedProfiling = createAdvancedProfiling(db, profiling);

  // ---- prepared statements ----
  const upsertItemStmt = db.prepare(`
    INSERT INTO items (internal_id, name, stack_size, is_unique, category, destroyed, reason, crucible_id, tags_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(internal_id) DO UPDATE SET
      name = excluded.name,
      stack_size = excluded.stack_size,
      is_unique = excluded.is_unique,
      category = excluded.category,
      destroyed = excluded.destroyed,
      reason = excluded.reason,
      crucible_id = excluded.crucible_id,
      tags_json = excluded.tags_json,
      updated_at = excluded.updated_at
  `);
  const itemExistsStmt = db.prepare('SELECT 1 AS ok FROM items WHERE internal_id = ?');
  const deleteInventoryForItemStmt = db.prepare('DELETE FROM inventory WHERE item_id = ?');
  const deleteItemStmt = db.prepare('DELETE FROM items WHERE internal_id = ?');
  const selectItemsStmt = db.prepare('SELECT * FROM items ORDER BY internal_id ASC');

  const upsertPlayerStmt = db.prepare(`
    INSERT INTO players (id, uuid, username, displayname, currency, state, authority, floor, owner_node, panel_revision, reaction_samples_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      uuid = excluded.uuid,
      username = excluded.username,
      displayname = excluded.displayname,
      currency = excluded.currency,
      state = excluded.state,
      authority = excluded.authority,
      floor = excluded.floor,
      owner_node = excluded.owner_node,
      panel_revision = excluded.panel_revision,
      reaction_samples_json = excluded.reaction_samples_json,
      updated_at = excluded.updated_at
  `);
  const deletePlayerStmt = db.prepare('DELETE FROM players WHERE uuid = ?');
  const deleteInventoryStmt = db.prepare('DELETE FROM inventory WHERE player_id = ?');
  const insertInventoryStmt = db.prepare('INSERT INTO inventory (player_id, item_id, quantity) VALUES (?, ?, ?)');
  const deleteSkillsStmt = db.prepare('DELETE FROM player_skills WHERE player_id = ?');
  const insertSkillStmt = db.prepare('INSERT INTO player_skills (player_id, skill_id, level, xp) VALUES (?, ?, ?, ?)');
  const deleteProficiencyStmt = db.prepare('DELETE FROM player_proficiency WHERE player_id = ?');
  const insertProficiencyStmt = db.prepare('INSERT INTO player_proficiency (player_id, weapon_type, value) VALUES (?, ?, ?)');
  const deleteEquipmentStmt = db.prepare('DELETE FROM player_equipment WHERE player_id = ?');
  const insertEquipmentStmt = db.prepare('INSERT INTO player_equipment (player_id, slot, item_id) VALUES (?, ?, ?)');
  const deleteEquipmentForItemStmt = db.prepare('DELETE FROM player_equipment WHERE item_id = ?');
  const selectPlayersStmt = db.prepare('SELECT * FROM players ORDER BY id ASC');
  const selectInventoryStmt = db.prepare('SELECT item_id, quantity FROM inventory WHERE player_id = ?');
  const selectSkillsStmt = db.prepare('SELECT skill_id, level, xp FROM player_skills WHERE player_id = ?');
  const selectProficiencyStmt = db.prepare('SELECT weapon_type, value FROM player_proficiency WHERE player_id = ?');
  const selectEquipmentStmt = db.prepare('SELECT slot, item_id FROM player_equipment WHERE player_id = ?');

  const upsertCapabilityStmt = db.prepare(`
    INSERT INTO player_capabilities (player_uuid, capability, granted_by, granted_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(player_uuid, capability) DO UPDATE SET granted_by = excluded.granted_by, granted_at = excluded.granted_at
  `);
  const deleteCapabilityStmt = db.prepare('DELETE FROM player_capabilities WHERE player_uuid = ? AND capability = ?');
  const deleteCapabilitiesForPlayerStmt = db.prepare('DELETE FROM player_capabilities WHERE player_uuid = ?');
  const selectCapabilitiesStmt = db.prepare('SELECT capability FROM player_capabilities WHERE player_uuid = ? ORDER BY capability ASC');

  const insertPanelReqStmt = db.prepare(`
    INSERT INTO system_panel_requests (request_id, player_uuid, action_id, result_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const selectPanelReqStmt = db.prepare('SELECT * FROM system_panel_requests WHERE request_id = ?');
  const purgePanelReqsStmt = db.prepare('DELETE FROM system_panel_requests WHERE created_at < ?');

  const upsertVarStmt = db.prepare(`
    INSERT INTO server_variables (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `);
  const deleteVarStmt = db.prepare('DELETE FROM server_variables WHERE key = ?');
  const selectVarsStmt = db.prepare('SELECT key, value_json FROM server_variables');

  const insertTokenStmt = db.prepare(
    'INSERT INTO transfer_tokens (token, player_uuid, target_server, expires_at, consumed) VALUES (?, ?, ?, ?, 0)',
  );
  const getTokenStmt = db.prepare('SELECT * FROM transfer_tokens WHERE token = ?');
  const markTokenConsumedStmt = db.prepare(
    'UPDATE transfer_tokens SET consumed = 1 WHERE token = ? AND consumed = 0 AND expires_at >= ?',
  );
  const forceExpireTokenStmt = db.prepare('UPDATE transfer_tokens SET expires_at = ? WHERE token = ?');
  const updateOwnerNodeStmt = db.prepare('UPDATE players SET owner_node = ?, updated_at = ? WHERE uuid = ?');
  const purgeTokensStmt = db.prepare('DELETE FROM transfer_tokens WHERE expires_at < ?');

  const insertAuditStmt = db.prepare(
    'INSERT INTO audit_log (ts, player_uuid, action, detail_json, source_node) VALUES (?, ?, ?, ?, ?)',
  );
  const selectAuditStmt = db.prepare(
    'SELECT * FROM audit_log WHERE (? IS NULL OR player_uuid = ?) ORDER BY id DESC LIMIT ?',
  );
  const pruneAuditStmt = db.prepare(
    'DELETE FROM audit_log WHERE id <= (SELECT COALESCE(MAX(id), 0) FROM audit_log) - ?',
  );

  const hasBossClearStmt = db.prepare('SELECT 1 AS ok FROM boss_clears WHERE floor = ? AND boss_id = ? LIMIT 1');
  const insertBossClearStmt = db.prepare(
    'INSERT INTO boss_clears (floor, boss_id, cleared_at, last_attack_uuid, party_json, first_clear) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const selectBossClearsStmt = db.prepare(
    'SELECT * FROM boss_clears WHERE (? IS NULL OR floor = ?) ORDER BY id DESC LIMIT ?',
  );

  const claimRewardStmt = db.prepare(
    'INSERT OR IGNORE INTO reward_claims (claim_key, created_at, summary_json) VALUES (?, ?, ?)',
  );

  const realm=require('./realm/store').store(db);
  function writePlayer(player, ownerNode) {
    upsertPlayerStmt.run(
      player.id,
      player.uuid,
      player.username,
      player.displayname,
      player.currency,
      player.state,
      player.authority,
      player.floor,
      ownerNode,
      player.panelRevision ?? 1,
      JSON.stringify(player.reactionSamples || []),
      Date.now(),
    );

    deleteInventoryStmt.run(player.id);
    const droppedItemIds = [];
    for (const [itemId, qty] of player.inventory) {
      if (!(qty > 0)) continue;
      // An item that no longer exists in the database cannot be referenced (foreign key); report it instead of crashing.
      if (!itemExistsStmt.get(itemId)) {
        droppedItemIds.push(itemId);
        continue;
      }
      insertInventoryStmt.run(player.id, itemId, qty);
    }

    realm.saveInventory(player);
    deleteSkillsStmt.run(player.id);
    for (const [skillId, skill] of player.skills) {
      insertSkillStmt.run(player.id, skillId, skill.level ?? 0, skill.xp ?? 0);
    }

    deleteProficiencyStmt.run(player.id);
    if (player.proficiency) {
      for (const [weaponType, value] of player.proficiency) {
        insertProficiencyStmt.run(player.id, weaponType, Math.max(0, Math.min(1000, Math.floor(value))));
      }
    }

    deleteEquipmentStmt.run(player.id);
    if (player.equipment) {
      for (const slot of ['mainHand', 'offHand', 'armor']) {
        const itemId = player.equipment[slot];
        if (!Number.isInteger(itemId) || !itemExistsStmt.get(itemId)) continue;
        insertEquipmentStmt.run(player.id, slot, itemId);
      }
    }
    return { droppedItemIds };
  }

  return {
    dbPath,
    schemaVersion: SCHEMA_VERSION,
    profiling,
    advancedProfiling,
    /** Runs fn inside a single transaction (joins an outer one if already inside). */
    transaction: tx,
    ownership: require('./ownership').ownership(db,tx),
    cartography: require('./cartography').store(db,tx,mapSites),
    studio: require('./studio').store(db),
    realm,
    claimNonce(node, nonce, expiry, now) {
      return tx(() => {
        db.prepare('DELETE FROM signed_requests WHERE expiry < ?').run(now);
        return db.prepare('INSERT OR IGNORE INTO signed_requests VALUES (?,?,?)')
          .run(node, nonce, expiry).changes === 1;
      });
    },

    // ---- items ----
    upsertItem(item) {
      upsertItemStmt.run(
        item.internalId,
        item.itemname ?? item.Name,
        item.maxcount ?? item.StackSize,
        item.unique || item.Unique ? 1 : 0,
        item.category ?? item.Category ?? 'General',
        item.destroyed || item.Destroyed ? 1 : 0,
        item.reason ?? item.Reason ?? null,
        item.crucibleId ?? item.CrucibleId ?? null,
        JSON.stringify(item.tags ?? item.Tags ?? []),
        Date.now(),
      );
    },
    /** Permanently removes items AND every inventory row that references them. */
    eradicateItems(itemIds) {
      tx(() => {
        for (const id of itemIds) {
          deleteEquipmentForItemStmt.run(id);
          deleteInventoryForItemStmt.run(id);
          deleteItemStmt.run(id);
        }
      });
    },
    eradicateItem(itemId) {
      this.eradicateItems([itemId]);
    },
    loadItems() {
      return selectItemsStmt.all().map((row) => ({ ...row, tags: JSON.parse(row.tags_json || '[]') }));
    },

    // ---- players ----
    savePlayer(player, ownerNode = player.ownerNode || 'main') {
      return tx(() => writePlayer(player, ownerNode));
    },
    /** Saves many players in ONE transaction (autosave, shutdown, dungeon rewards). */
    savePlayers(players) {
      return tx(() => {
        const dropped = [];
        for (const p of players) dropped.push(...writePlayer(p, p.ownerNode || 'main').droppedItemIds);
        return { droppedItemIds: [...new Set(dropped)] };
      });
    },
    deletePlayerByUuid(uuid) {
      return tx(() => {
        realm.clearMail(uuid);
        realm.forget(uuid);
        deleteCapabilitiesForPlayerStmt.run(uuid);
        return deletePlayerStmt.run(uuid).changes > 0;
      });
    },
    loadPlayers() {
      return selectPlayersStmt.all().map((row) => {
        const equipment = { mainHand: null, offHand: null, armor: null };
        for (const eq of selectEquipmentStmt.all(row.id)) equipment[eq.slot] = eq.item_id;
        return {
          ...row,
          panelRevision: row.panel_revision ?? 1,
          reactionSamples: JSON.parse(row.reaction_samples_json || '[]'),
          inventory: selectInventoryStmt.all(row.id),
          skills: selectSkillsStmt.all(row.id),
          proficiency: selectProficiencyStmt.all(row.id),
          equipment,
          capabilities: selectCapabilitiesStmt.all(row.uuid).map((c) => c.capability),
        };
      });
    },

    // ---- explicit capability grants (protected admin path) ----
    grantCapability(playerUuid, capability, grantedBy = 'cardinal') {
      upsertCapabilityStmt.run(playerUuid, capability, String(grantedBy).slice(0, 32), Date.now());
    },
    revokeCapability(playerUuid, capability) {
      return deleteCapabilityStmt.run(playerUuid, capability).changes > 0;
    },
    listCapabilities(playerUuid) {
      return selectCapabilitiesStmt.all(playerUuid).map((r) => r.capability);
    },

    // ---- System Panel action idempotency / replay cache ----
    getPanelRequest(requestId) {
      const row = selectPanelReqStmt.get(String(requestId));
      return row ? {
        requestId: row.request_id,
        playerUuid: row.player_uuid,
        actionId: row.action_id,
        result: JSON.parse(row.result_json),
        createdAt: row.created_at,
      } : null;
    },
    recordPanelRequest(requestId, playerUuid, actionId, result) {
      insertPanelReqStmt.run(String(requestId), String(playerUuid), String(actionId), JSON.stringify(result), Date.now());
    },
    purgeOldPanelRequests(graceMs = 86_400_000) {
      return purgePanelReqsStmt.run(Date.now() - graceMs).changes;
    },

    // ---- server variables ----
    setServerVar(key, value) {
      const json = JSON.stringify(value);
      if (json === undefined) throw new TypeError('Server variable value must be JSON-serialisable.');
      upsertVarStmt.run(key, json, Date.now());
    },
    deleteServerVar(key) {
      return deleteVarStmt.run(key).changes > 0;
    },
    loadServerVars() {
      const out = {};
      for (const row of selectVarsStmt.all()) out[row.key] = JSON.parse(row.value_json);
      return out;
    },

    // ---- single-use transfer tokens (Main <-> Dungeon) ----
    createTransferToken(token, playerUuid, targetServer, ttlMs = 15_000) {
      insertTokenStmt.run(token, playerUuid, targetServer, Date.now() + ttlMs);
    },
    consumeTransferToken(token) {
      return tx(() => {
        const now = Date.now();
        const existing = getTokenStmt.get(token);
        if (!existing) return { ok: false, reason: 'NOT_FOUND' };
        if (existing.consumed) return { ok: false, reason: 'ALREADY_CONSUMED' };
        if (existing.expires_at < now) return { ok: false, reason: 'EXPIRED' };
        if (markTokenConsumedStmt.run(token, now).changes !== 1) return { ok: false, reason: 'ALREADY_CONSUMED' };
        updateOwnerNodeStmt.run(existing.target_server, now, existing.player_uuid);
        return { ok: true, playerUuid: existing.player_uuid, targetServer: existing.target_server };
      });
    },
    /** Read-only look at a token row (null if unknown). */
    peekTransferToken(token) {
      const row = getTokenStmt.get(token);
      return row ? { playerUuid: row.player_uuid, consumed: Boolean(row.consumed), expiresAt: row.expires_at, targetServer: row.target_server } : null;
    },
    /** Force-expires a live, unconsumed token right now (e.g. a transfer was cancelled). */
    expireTransferToken(token) {
      return tx(() => {
        const now = Date.now();
        const existing = getTokenStmt.get(token);
        if (!existing) return { ok: false, reason: 'NOT_FOUND' };
        if (existing.consumed) return { ok: false, reason: 'ALREADY_CONSUMED' };
        if (existing.expires_at < now) return { ok: false, reason: 'EXPIRED' };
        forceExpireTokenStmt.run(now - 1, token); // strictly in the past: consume checks expires_at < now
        return { ok: true };
      });
    },
    /** Deletes tokens that expired more than `graceMs` ago (consumed or not). */
    purgeExpiredTokens(graceMs = 3_600_000) {
      return purgeTokensStmt.run(Date.now() - graceMs).changes;
    },

    // ---- audit log ----
    logAudit({ playerUuid = null, action, detail = {}, source = 'cardinal' }) {
      insertAuditStmt.run(Date.now(), playerUuid, String(action), JSON.stringify(detail ?? {}), String(source));
    },
    listAudit({ playerUuid = null, limit = 50 } = {}) {
      const lim = Math.max(1, Math.min(500, Math.floor(Number(limit)) || 50));
      return selectAuditStmt.all(playerUuid, playerUuid, lim).map((r) => ({
        id: r.id,
        ts: r.ts,
        playerUuid: r.player_uuid,
        action: r.action,
        detail: JSON.parse(r.detail_json),
        source: r.source_node,
      }));
    },
    /** Keeps only the newest `keepRows` audit rows. */
    pruneAudit(keepRows = 100_000) {
      return pruneAuditStmt.run(Math.max(1, Math.floor(keepRows))).changes;
    },

    hasWatched(uuid,id) {
      return !!db.prepare('SELECT 1 FROM cinematic_views WHERE uuid=? AND cinematic=?').get(uuid,id);
    },
    markWatched(uuid,id) {
      db.prepare('INSERT INTO cinematic_views VALUES (?,?) ON CONFLICT DO NOTHING').run(uuid,id);
    },
    saveScene(definition) {
      db.prepare('INSERT INTO neuron_scenes VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET definition=excluded.definition')
        .run(definition.id, JSON.stringify(definition));
    },
    loadScene(id) {
      const row = db.prepare('SELECT definition FROM neuron_scenes WHERE id = ?').get(id);
      return row ? JSON.parse(row.definition) : null;
    },

    // ---- boss clears ----
    recordBossClear({ floor, bossId, lastAttackUuid = null, party = [] }) {
      return tx(() => {
        const firstClear = !hasBossClearStmt.get(floor, bossId);
        insertBossClearStmt.run(floor, bossId, Date.now(), lastAttackUuid, JSON.stringify(party), firstClear ? 1 : 0);
        return { firstClear };
      });
    },
    listBossClears({ floor = null, limit = 100 } = {}) {
      const lim = Math.max(1, Math.min(500, Math.floor(Number(limit)) || 100));
      return selectBossClearsStmt.all(floor, floor, lim).map((r) => ({
        id: r.id,
        floor: r.floor,
        bossId: r.boss_id,
        clearedAt: r.cleared_at,
        lastAttackUuid: r.last_attack_uuid,
        party: JSON.parse(r.party_json),
        firstClear: Boolean(r.first_clear),
      }));
    },

    // ---- idempotent reward claims ----
    /** @returns {boolean} true the FIRST time a key is claimed; false for every retry. */
    claimReward(key, summary = {}) {
      return claimRewardStmt.run(String(key), Date.now(), JSON.stringify(summary)).changes === 1;
    },

    // ---- backups ----
    backup(
      backupDir = path.join(
        path.dirname(path.resolve(dbPath === ':memory:' ? DEFAULT_DB_PATH : dbPath)),
        'backups',
      ),
      maxKeep = 14,
    ) {
      if (dbPath === ':memory:') throw new Error('Cannot create file backup for an :memory: database.');
      fs.mkdirSync(backupDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const targetFile = path.join(backupDir, `cardinal-${stamp}.sqlite`);
      const escaped = targetFile.replace(/'/g, "''");
      // VACUUM INTO writes a clean, consistent snapshot even while WAL mode is active.
      db.exec(`VACUUM INTO '${escaped}'`);

      const entries = fs
        .readdirSync(backupDir)
        .filter((name) => name.startsWith('cardinal-') && name.endsWith('.sqlite'))
        .sort();

      const removed = [];
      while (entries.length > Math.max(1, maxKeep)) {
        const oldest = entries.shift();
        fs.unlinkSync(path.join(backupDir, oldest));
        removed.push(oldest);
      }
      return { file: targetFile, kept: entries.length, removed };
    },
    close() {
      db.close();
    },
  };
}

module.exports = { openDatabase, DEFAULT_DB_PATH, SCHEMA_VERSION, MIGRATIONS };
