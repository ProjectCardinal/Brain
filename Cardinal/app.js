'use strict';

/**
 * Cardinal/app.js
 * The Express bridge, built by a factory so it can be tested without touching the real database or a real port.
 *
 * SECURITY BOUNDARY: bind to 127.0.0.1 only. Only SAOMainServer / SAODungeonServer hold the shared secret.
 * Cardinal NEVER talks to game clients; every payload below comes from a game server and is still validated.
 *
 * Request bodies may be flat ({"itemId": 1}) or wrapped ({"data": {"itemId": 1}}); see payload().
 */

const crypto = require('node:crypto');
const express = require('express');
const {
  Item,
  ITEMS,
  findItem,
  restoreItem,
  resetItems,
  enumerateDestroyedItems,
  destroyItemById,
} = require('./game');
const { Player } = require('./player');
const { PlayerRegistry, MAX_PLAYERS, NODES } = require('./server');
const { getFloorSizeBlocks } = require('./anchors');
const { generalSnapshot, spendGeneral } = require('./general');
const { SKILL_TREE, trainWeapon, discover, masterySnapshot } = require('./skills');
const httpAuth = require('./node-auth');
const { createVerifier } = require('./auth');
const { validateMods } = require('./neuron');
const policy = require('./floor-policy');
const { stageStream, vitalsPacket } = require('./stage');
const { CHANNEL, validateScene, sceneStream } = require('./scenes');
const { networkIdentity } = require('./neuron-identity');
const { log } = require('./util');
let arrivals;
try { arrivals=require('./arrivals'); }
catch { log('Arrival labels disabled. Check arrivals.json and anchor data.','WARN'); }

const TRANSFER_TTL_MS = 15_000;
// Check the fully revealed catalog before any client spends a point or earns XP.
{
  const full = {skills:new Map(SKILL_TREE.map(s=>[s.id,{level:1000,xp:0}]))};
  const trees = masterySnapshot(full);
  const general = generalSnapshot(full,trees);
  for (const t of general.tracks) t.owned = t.nodes.map((_,i)=>i+1);
  const worst = {v:2,sequence:Number.MAX_SAFE_INTEGER,trees,general:{...general,accepted:false},panel:1};
  if (Buffer.byteLength(JSON.stringify(worst)) + 64 > 16384)
    throw Error('Mastery catalog too large for a 16 KiB snapshot. Shorten presentation fields.');
}
const RESERVED_VARS = new Set(['dualBladesHolderUuid']);
const VAR_KEY_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const MAX_VAR_JSON_BYTES = 16 * 1024;
const PLAYER_CREATE_FIELDS = ['uuid', 'username', 'displayname', 'currency', 'state', 'floor'];
const ITEM_CREATE_FIELDS = ['internalId', 'itemname', 'maxcount', 'unique', 'category', 'crucibleId', 'tags'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/** Unwraps the {"data": {...}} envelope used by the plugins; falls back to the flat body. */
function payload(req) {
  const b = req.body;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return {};
  if (b.data && typeof b.data === 'object' && !Array.isArray(b.data)) return b.data;
  return b;
}

function intInRange(value, min, max, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} must be an integer between ${min} and ${max}.`);
  return n;
}

function createCardinal({
  db,
  registry = new PlayerRegistry(MAX_PLAYERS),
  secret = '',
  neuronKey = null,
  nodeSecrets = null,
  approvalSecret = '',
  clock = Date.now,
  neuronBlockedMods = (process.env.NEURON_BLOCKED_MODS || '').split(','),
  dev = false,
  studioEnabled = false,
  environment = process.env.NODE_ENV,
  debugAuth = false,
  dualBladesMinSamples = 5,
  backupKeep = 14,
  maxDungeonCol = 50_000,
} = {}) {
  if (!db) throw new TypeError('createCardinal requires a database (see openDatabase()).');
  const keys = nodeSecrets == null ? null : httpAuth.nodeKeys(nodeSecrets);
  const studioAvailable = Boolean(keys && neuronKey && !dev && environment === 'development' && studioEnabled === true);
  if (keys && (dev || secret)) throw new Error('Do not mix node keys with shared or development modes');
  if (approvalSecret && ((keys && [...keys.values()].includes(approvalSecret)) || approvalSecret === secret))
    throw new Error('Use an independent approval credential');
  const blockedMods = new Set(neuronBlockedMods.map(id => id.trim()).filter(Boolean));
  const pendingReports = new Map();
  const scenes = new Map();
  const sessions = db.ownership;
  function forget(uuid) {
    scenes.delete(uuid);
    pendingReports.delete(uuid);
  }
  function expireSessions() {
    for (const uuid of sessions.sweep(clock())) {
      const player = registry.getByUuid(uuid);
      if (player) player.ownerNode = 'offline';
      forget(uuid);
    }
  }
  function hasLease(uuid) { return Boolean(sessions.current(uuid,clock())); }
  if (neuronKey && (neuronKey.type !== 'private' || neuronKey.asymmetricKeyType !== 'ed25519')) {
    throw new TypeError('NEURON_KEY_FILE must contain an Ed25519 private key.');
  }

  // ------------------------------------------------------------------ boot-time hydration
  function seedDefaultItems() {
    const elucidator = new Item({
      itemname: 'Elucidator',
      maxcount: 1,
      unique: true,
      category: '1H Sword',
      crucibleId: 'sao_elucidator',
      tags: ['sword', 'one-handed'],
    });
    const potion = new Item({
      itemname: 'Healing Potion',
      maxcount: 64,
      category: 'Consumable',
      crucibleId: 'sao_healing_potion',
      tags: ['potion'],
    });
    db.upsertItem(elucidator);
    db.upsertItem(potion);
  }

  /** Rebuilds items, players and server variables from the database (items registry is process-global). */
  function hydrate() {
    resetItems();
    const savedItems = db.loadItems();
    if (savedItems.length === 0) seedDefaultItems();
    else savedItems.forEach(restoreItem);

    for (const row of db.loadPlayers()) {
      new Player({
        id: row.id,
        restoring: true,
        uuid: row.uuid,
        username: row.username,
        displayname: row.displayname,
        currency: row.currency,
        state: row.state,
        authority: row.authority,
        floor: row.floor,
        skills: new Map(row.skills.map((s) => [s.skill_id, { level: s.level, xp: s.xp }])),
        inventory: new Map(row.inventory.map((i) => [i.item_id, i.quantity])),
        proficiency: new Map(row.proficiency.map(pr => [pr.weapon_type, pr.value])),
        equipment: row.equipment,
        capabilities: new Set(row.capabilities),
        panelRevision: row.panelRevision,
        reactionSamples: row.reactionSamples,
        ownerNode: row.owner_node || 'main',
        registry,
      });
    }

    for (const [k, v] of Object.entries(db.loadServerVars())) registry.setServerVar(k, v);
  }

  function saveAll() {
    return db.savePlayers(registry.listPlayers());
  }

  function saveActive() {
    expireSessions();
    return db.savePlayers(registry.listActivePlayers());
  }

  // ------------------------------------------------------------------ dual blades (unique skill)
  /** Awards the unique 'dual_blades' skill to the single player with the fastest median reaction time. */
  function reconcileDualBladesHolder() {
    let bestPlayer = null;
    let bestMedian = Infinity;
    for (const p of registry.listPlayers()) {
      if ((p.reactionSamples || []).length < dualBladesMinSamples) continue;
      const median = p.getMedianReactionMs();
      if (median !== null && median < bestMedian) {
        bestMedian = median;
        bestPlayer = p;
      }
    }

    const previousUuid = registry.getServerVar('dualBladesHolderUuid') || null;
    const nextUuid = bestPlayer ? bestPlayer.uuid : null;

    const changed = [];
    for (const p of registry.listPlayers()) {
      const shouldHold = bestPlayer !== null && p.uuid === bestPlayer.uuid;
      const hadSkill = p.skills.has('dual_blades');
      if (shouldHold && !hadSkill) {
        p.skills.set('dual_blades', { level: 1, xp: 0 });
        changed.push(p);
      } else if (!shouldHold && hadSkill) {
        p.skills.delete('dual_blades');
        changed.push(p);
      }
    }
    if (changed.length) db.savePlayers(changed);

    if (nextUuid !== previousUuid) {
      registry.setServerVar('dualBladesHolderUuid', nextUuid);
      db.setServerVar('dualBladesHolderUuid', nextUuid);
      db.logAudit({ action: 'dual_blades.holder_changed', detail: { from: previousUuid, to: nextUuid } });
    }

    return {
      holderUuid: nextUuid,
      holderUsername: bestPlayer ? bestPlayer.username : null,
      medianReactionMs: bestPlayer ? bestMedian : null,
      minSamplesRequired: dualBladesMinSamples,
    };
  }

  // ------------------------------------------------------------------ express plumbing
  const app = express();
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '1mb',
      inflate: false,
      verify: (req, _res, buf) => {
        req.rawBody = keys ? buf : buf.toString('utf8');
      },
    }),
  );

  const watchOffset = require('./operations').clockWatch(log);
  const verify = keys ? httpAuth.verifier(keys, db, clock) : createVerifier({
    secret,
    dev,
    onReject: debugAuth ? (reason) => log(`Auth rejected: ${reason}`, 'warn') : null,
  });
  app.use((req, res, next) => {
    if (keys && (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) && !req.rawBody)
      return res.status(415).json({error:'Require an uncompressed JSON body'});
    if (!verify(req, req.rawBody || '') ||
        (keys && !httpAuth.allowed(req.get('x-cardinal-node'), req.method, req.path))) {
      return res.status(403).json({ error: 'Forbidden: invalid server signature.' });
    }
    if (keys) watchOffset(req.get('x-cardinal-node'),Number(req.get('x-cardinal-timestamp')),clock());
    expireSessions();
    return next();
  });

  const source = (req) => String(req.get('x-cardinal-node') || 'unknown').slice(0, 32);

  function requirePlayer(uuid) {
    const player = registry.getByUuid(uuid);
    if (!player) throw new HttpError(404, 'Player not found');
    return player;
  }

  function requireLiveItem(rawId) {
    const id = Number(rawId);
    const rec = Number.isInteger(id) ? findItem(id) : undefined;
    if (!rec) throw new HttpError(404, 'Item not found');
    if (rec.Destroyed) throw new HttpError(410, 'Item has been destroyed');
    return rec;
  }

  // ------------------------------------------------------------------ health & ops
  require('./services').install(app, {db, registry, requirePlayer, payload, source, approvalSecret, keys, clock, scenes});
  const realm=require('./realm').install(app,{db,registry,requirePlayer,payload,source,approvalSecret,keys,clock,scenes});

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      framework: 'express',
      logging: log.status(),
      studioAvailable,
      storage: 'node:sqlite',
      schemaVersion: db.schemaVersion,
      dbPath: db.dbPath,
      players: registry.getRegisteredCount(),
      activePlayers: registry.listActivePlayers().length,
      items: ITEMS.size,
      floor1Size: getFloorSizeBlocks(1),
      floor100Size: getFloorSizeBlocks(100),
    });
  });

  // ------------------------------------------------------------------ permanent historical profiling
  // These routes inherit Cardinal's existing server-signature middleware above.
  app.post('/internal/telemetry/events', (req, res, next) => {
    try {
      const body = payload(req);
      const events = Array.isArray(body.events) ? body.events : [body.event || body];
      res.status(202).json(db.advancedProfiling.recordEvents(events, source(req)));
    } catch (err) {
      next(err);
    }
  });

  app.get('/internal/profiling/snapshots', (req, res, next) => {
    try {
      const limit = req.query.limit === undefined ? 24 : intInRange(req.query.limit, 1, 500, 'limit');
      const before = req.query.before === undefined ? null : intInRange(req.query.before, 0, Number.MAX_SAFE_INTEGER, 'before');
      res.json(db.profiling.listSnapshots({ limit, before }));
    } catch (err) {
      next(err);
    }
  });

  app.get('/internal/profiling/snapshots/:snapshotId', (req, res) => {
    const snapshot = db.profiling.getSnapshot(req.params.snapshotId);
    if (!snapshot) return res.status(404).json({ error: 'Profiling snapshot not found.' });
    return res.json(snapshot);
  });

  app.get('/internal/profiling/events', (req, res, next) => {
    try {
      const from = req.query.from === undefined ? 0 : intInRange(req.query.from, 0, Number.MAX_SAFE_INTEGER, 'from');
      const to = req.query.to === undefined ? Number.MAX_SAFE_INTEGER : intInRange(req.query.to, 1, Number.MAX_SAFE_INTEGER, 'to');
      const limit = req.query.limit === undefined ? 250 : intInRange(req.query.limit, 1, 1000, 'limit');
      if (to <= from) throw new HttpError(400, 'to must be greater than from.');
      res.json(db.profiling.listEvents({ from, to, limit }));
    } catch (err) {
      next(err);
    }
  });

  app.get('/internal/profiling/threat-profile', (req, res, next) => {
    try {
      const from = req.query.from === undefined ? 0 : intInRange(req.query.from, 0, Number.MAX_SAFE_INTEGER, 'from');
      const to = req.query.to === undefined ? Number.MAX_SAFE_INTEGER : intInRange(req.query.to, 1, Number.MAX_SAFE_INTEGER, 'to');
      const minDistinctPlayers = req.query.minDistinctPlayers === undefined
        ? 3 : intInRange(req.query.minDistinctPlayers, 1, 100_000, 'minDistinctPlayers');
      if (to <= from) throw new HttpError(400, 'to must be greater than from.');
      const struggle = new Map(db.advancedProfiling.getStruggleProfiles({ from, to, minDistinctPlayers }).map((entry) => [entry.mobId, entry]));
      const threats = db.profiling.getThreatProfile({ from, to, minDistinctPlayers });
      res.json(threats.map((entry) => {
        const evidence = struggle.get(entry.mobId);
        return { ...entry, isHurdle: evidence?.isHurdle ?? false,
          hurdleBuffCandidateEligible: evidence?.hurdleBuffCandidateEligible ?? false,
          levelMatchedSampleSize: evidence?.levelMatchedSampleSize ?? 0,
          levelMatchedFailureRate: evidence?.levelMatchedFailureRate ?? null };
      }));
    } catch (err) {
      next(err);
    }
  });


  app.get('/internal/profiling/struggle',(req,res,next)=>{try{const from=req.query.from===undefined?0:intInRange(req.query.from,0,Number.MAX_SAFE_INTEGER,'from');const to=req.query.to===undefined?Number.MAX_SAFE_INTEGER:intInRange(req.query.to,1,Number.MAX_SAFE_INTEGER,'to');const minDistinctPlayers=req.query.minDistinctPlayers===undefined?3:intInRange(req.query.minDistinctPlayers,1,100000,'minDistinctPlayers');res.json(db.advancedProfiling.getStruggleProfiles({from,to,minDistinctPlayers}));}catch(err){next(err);}});
  app.get('/internal/profiling/series/:dimension/:id',(req,res,next)=>{try{const from=req.query.from===undefined?0:intInRange(req.query.from,0,Number.MAX_SAFE_INTEGER,'from');const to=req.query.to===undefined?Number.MAX_SAFE_INTEGER:intInRange(req.query.to,1,Number.MAX_SAFE_INTEGER,'to');const intervalMs=req.query.intervalMs===undefined?86400000:intInRange(req.query.intervalMs,60000,31*86400000,'intervalMs');res.json(db.advancedProfiling.getTimeSeries({dimension:req.params.dimension,id:req.params.id,from,to,intervalMs}));}catch(err){next(err);}});
  app.post('/internal/profiling/hurdles',(req,res,next)=>{try{res.status(201).json(db.advancedProfiling.setHurdle(payload(req),source(req),req.get('x-cardinal-approval')));}catch(err){next(err);}});
  app.get('/internal/profiling/hurdles',(_req,res)=>res.json(db.advancedProfiling.listHurdles()));
  app.post('/internal/profiling/proposals',(req,res,next)=>{try{res.status(201).json(db.advancedProfiling.createAdjustmentProposal(payload(req),source(req)));}catch(err){next(err);}});
  app.post('/internal/profiling/proposals/:proposalId/approve',(req,res,next)=>{try{res.json(db.advancedProfiling.approveAdjustmentProposal(req.params.proposalId,source(req),req.get('x-cardinal-approval')));}catch(err){next(err);}});
  app.post('/internal/profiling/proposals/:proposalId/apply',(req,res,next)=>{try{res.json(db.advancedProfiling.applyApprovedProposal(req.params.proposalId,source(req)));}catch(err){next(err);}});
  app.post('/internal/profiling/adaptive-balancing/kill-switch',(req,res,next)=>{try{res.json(db.advancedProfiling.setAdaptiveBalancingEnabled(payload(req).enabled===true,source(req),req.get('x-cardinal-approval')));}catch(err){next(err);}});
  app.post('/internal/profiling/floor100/seal',(req,res,next)=>{try{const b=payload(req);res.status(201).json(db.advancedProfiling.sealFloor100Skills({topN:b.topN===undefined?10:intInRange(b.topN,1,100,'topN'),sealedAt:b.sealedAt===undefined?Date.now():intInRange(b.sealedAt,0,Number.MAX_SAFE_INTEGER,'sealedAt'),actorNode:source(req)}));}catch(err){next(err);}});
  app.get('/internal/profiling/floor100/seal',(_req,res)=>res.json(db.advancedProfiling.getFloor100Seal()));

  app.post('/internal/mobs/definitions', (req, res, next) => {
    try {
      res.status(201).json(db.profiling.upsertMobDefinition(payload(req)));
    } catch (err) {
      next(err);
    }
  });

  app.get('/internal/mobs/definitions/:mobId', (req, res) => {
    const mob = db.profiling.getMobDefinition(req.params.mobId);
    if (!mob) return res.status(404).json({ error: 'Mob definition not found.' });
    return res.json(mob);
  });

  app.post('/internal/mobs/skills', (req, res, next) => {
    try {
      res.status(201).json(db.profiling.upsertMobSkill(payload(req)));
    } catch (err) {
      next(err);
    }
  });

  app.get('/internal/mobs/skills', (req, res, next) => {
    try {
      const mobId = req.query.mobId === undefined ? null : String(req.query.mobId);
      let eligible = null;
      if (req.query.eligibleForFloor100 !== undefined) {
        const raw = String(req.query.eligibleForFloor100).toLowerCase();
        if (raw !== 'true' && raw !== 'false') throw new HttpError(400, 'eligibleForFloor100 must be true or false.');
        eligible = raw === 'true';
      }
      res.json(db.profiling.listMobSkills({ mobId, eligibleForFloor100: eligible }));
    } catch (err) {
      next(err);
    }
  });

  app.post('/internal/backup', (_req, res, next) => {
    try {
      saveAll();
      const result = db.backup(undefined, backupKeep);
      log(`A new snapshot was taken (${result.kept} kept).`);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ items
  app.get('/items', (_req, res) => {
    res.json(Array.from(ITEMS.values()));
  });

  app.post('/items', (req, res, next) => {
    try {
      const item = new Item(pick(payload(req), ITEM_CREATE_FIELDS));
      db.upsertItem(item);
      db.logAudit({ action: 'item.create', detail: { internalId: item.internalId, name: item.itemname }, source: source(req) });
      log(`New item was created with id:${item.internalId}`);
      res.status(201).json({
        internalId: item.internalId,
        name: item.itemname,
        stackSize: item.maxcount,
        unique: item.unique,
        category: item.category,
        crucibleId: item.crucibleId,
        tags: item.tags,
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/items/:id', (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const rec = Number.isInteger(id) ? findItem(id) : undefined;
      if (!rec) throw new HttpError(404, 'Item not found');
      if (db.realm.deposited(id)) throw new HttpError(409,'Settle outstanding item deposits first.');
      const reason = String(payload(req).reason || req.query?.reason || 'Deleted via Cardinal API');
      const next_ = destroyItemById(id, reason);
      db.upsertItem(next_);
      db.logAudit({ action: 'item.destroy', detail: { internalId: id, reason }, source: source(req) });
      log(`Item ${id} destroyed.`);
      res.json({ ok: true, internalId: id, destroyed: true, reason: next_.Reason });
    } catch (err) {
      next(err);
    }
  });

  /** Permanently removes destroyed items AND strips them from every inventory (memory + database). */
  app.post('/items/cleanup', (req, res, next) => {
    try {
      const removed = enumerateDestroyedItems();
      if (removed.length) {
        for (const p of registry.listPlayers()) removed.forEach((id) => p.inventory.delete(id));
        db.transaction(() => {
          db.eradicateItems(removed);
          db.logAudit({ action: 'item.cleanup', detail: { removed }, source: source(req) });
        });
        log(`Destroyed items purged: ${removed.length}`, 'alert');
      }
      res.json({ ok: true, removed });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ players & lifecycle
  app.get('/players', (_req, res) => {
    res.json(registry.listPlayers().map((p) => p.toJSON()));
  });

  app.post('/players', (req, res, next) => {
    try {
      const player = new Player({ ...pick(payload(req), PLAYER_CREATE_FIELDS), registry });
      try {
        db.savePlayer(player, player.ownerNode);
      } catch (err) {
        registry.removeByUuid(player.uuid); // never keep a player the database refused
        throw err;
      }
      db.logAudit({ playerUuid: player.uuid, action: 'player.create', detail: { username: player.username }, source: source(req) });
      log('Player registered.');
      res.status(201).json(player.toJSON());
    } catch (err) {
      next(err);
    }
  });

  app.get('/players/:uuid', (req, res, next) => {
    try {
      res.json(requirePlayer(req.params.uuid).toJSON());
    } catch (err) {
      next(err);
    }
  });

  app.patch('/players/:uuid', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      const body = payload(req);

      // Validate everything first, then apply, so a bad field can never leave a half-applied patch.
      const next_ = {};
      if (body.state !== undefined) next_.state = body.state;
      if (body.displayname !== undefined) next_.displayname = String(body.displayname).trim() || player.username;
      if (body.floor !== undefined) next_.floor = intInRange(body.floor, 1, 100, 'floor');
      if (body.currency !== undefined) {
        next_.currency = intInRange(body.currency, 0, Number.MAX_SAFE_INTEGER, 'currency');
      }
      if (body.currencyDelta !== undefined) {
        const delta = Number(body.currencyDelta);
        if (!Number.isFinite(delta)) throw new HttpError(400, 'currencyDelta must be numeric.');
        const base = next_.currency ?? player.currency;
        const target = base + Math.trunc(delta);
        if (target < 0) throw new HttpError(400, 'Insufficient Col currency.');
        next_.currency = target;
      }

      if (next_.state !== undefined) player.setState(next_.state);
      if (next_.displayname !== undefined) player.displayname = next_.displayname;
      if (next_.floor !== undefined) player.floor = next_.floor;
      if (next_.currency !== undefined) {
        db.logAudit({
          playerUuid: player.uuid,
          action: 'currency.set',
          detail: { from: player.currency, to: next_.currency },
          source: source(req),
        });
        player.currency = next_.currency;
      }

      db.savePlayer(player);
      res.json(player.toJSON());
    } catch (err) {
      next(err);
    }
  });

  /** Claims the player's session for a node. Refused while another node holds it (anti-dupe session lock). */
  app.post('/players/:uuid/join', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      if (hasLease(player.uuid)) throw new HttpError(409, 'Active bridge session.');
      const node = String(payload(req).node || 'main');
      if (!NODES.includes(node) || node === 'offline') throw new HttpError(400, `node must be one of: main, dungeon.`);
      if (player.ownerNode !== 'offline' && player.ownerNode !== node) {
        throw new HttpError(409, `Player is active on node "${player.ownerNode}". Use a transfer token to move them.`);
      }
      player.ownerNode = node;
      scenes.delete(player.uuid);
      pendingReports.delete(player.uuid);
      db.savePlayer(player, node);
      res.json(player.toJSON());
    } catch (err) {
      next(err);
    }
  });

  const identity = neuronKey && (secret || keys) && !dev ? networkIdentity(neuronKey) : null;
  app.get('/internal/neuron/identity', (req, res) => {
    if (!identity) return res.status(503).json({ error: 'Neuron signing is disabled.' });
    if (!['main', 'dungeon'].includes(source(req))) return res.status(403).json({ error: 'Invalid game node.' });
    res.json(identity);
  });

  // Only a signed Paper request for an already claimed player may attest a link.
  // This records compatibility, never a permission grant or evidence of client integrity.
  // The proxy carries only the authenticated player. Brain retains the one-use transfer ticket.
  app.post('/internal/neuron/admit', (req,res,next) => {
    try {
      const {uuid,username} = payload(req), node = source(req);
      if (!identity || !['main','dungeon'].includes(node)) throw new HttpError(403,'Invalid bridge.');
      if (typeof uuid !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(uuid) ||
          typeof username !== 'string' || !/^[a-zA-Z0-9_]{1,16}$/.test(username)) throw new HttpError(400,'Invalid profile.');
      let player=registry.getByUuid(uuid);
      const fresh=!player;
      if (fresh) {
        if (node !== 'main') throw new HttpError(409,'Enter through main.');
        player=new Player({uuid,username,registry});
      }
      let result;
      try {
        if (!keys && !fresh && !hasLease(uuid) && !['main','offline'].includes(player.ownerNode))
          throw new HttpError(409,'Player already active.');
        result=sessions.admit(player,node,clock(),db.savePlayer);
      } catch (err) {
        if (fresh) registry.removeByUuid(uuid);
        throw err;
      }
      player.ownerNode=node;
      if(keys) {
        result.quietArrival=!!db.realm.get('quiet',uuid);
        if(node==='main') result.sanctuary=db.realm.get('extraction',uuid);
      }
      forget(uuid);
      res.json(result);
    } catch(err) { next(err); }
  });

  for (const type of ['release','prepare','heartbeat','cancel']) {
    app.post('/internal/neuron/'+type,(req,res,next)=>{
      try {
        const {uuid,lease,target}=payload(req);
        const node=source(req);
        const player=requirePlayer(uuid);
        if (player.ownerNode!==node ||
            (['prepare','heartbeat'].includes(type) && scenes.get(uuid)?.node!==node))
          throw new HttpError(409,'Link required.');
        const result=sessions.transition(type,player,node,lease,target,clock(),db.savePlayer);
        if(type==='heartbeat' && payload(req).banners===1) {
          const session=scenes.get(uuid);
          if(session?.announcements?.length) result.announcements=session.announcements.splice(0);
        }
        if (type==='release') {
          player.ownerNode='offline';
          forget(uuid);
        }
        res.json(result);
      } catch(err) { next(err); }
    });
  }

  app.post('/internal/neuron/link', (req, res, next) => {
    try {
      if (!identity) return res.status(503).json({ error: 'Neuron signing is disabled.' });
      const node = source(req);
      if (node !== 'main' && node !== 'dungeon') throw new HttpError(403, 'Invalid game node.');
      const data = payload(req);
      const { uuid, nonce, version, protocol } = data;
      if (keys) sessions.check(uuid,node,req.get('x-cardinal-lease'),clock());
      if (Object.keys(data).length !== 4 || version !== '26.4' || !(keys ? [2] : [1, 2]).includes(protocol) ||
          typeof uuid !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(uuid) ||
          typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce)) {
        throw new HttpError(400, 'Invalid Neuron challenge.');
      }
      if (requirePlayer(uuid).ownerNode !== node) throw new HttpError(409, 'Inactive session for node.');
      const prefix = protocol === 2 ? 'projectcardinal:link/v2/26.4/07' : 'projectcardinal:link/v1/26.4';
      const message = Buffer.from(`${prefix}/${uuid}/${nonce}`, 'ascii');
      const signature = crypto.sign(null, message, neuronKey).toString('base64');
      const now = clock();
      if (keys && !db.claimNonce('link',crypto.createHash('sha256').update(nonce).digest('hex'),now+120000,now)) throw new HttpError(409,'Repeated challenge.');
      for (const [id, pending] of pendingReports) if (pending.until <= now) pendingReports.delete(id);
      scenes.delete(uuid);
      pendingReports.set(uuid, { node, nonce, protocol, until: now + 15000 });
      db.logAudit({ playerUuid: uuid, action: 'neuron.link_issued', source: node, detail: { protocol, version } });
      res.json({ signature });
    } catch (err) {
      next(err);
    }
  });

  app.post('/internal/neuron/mods', (req, res, next) => {
    try {
      if (!identity) return res.status(503).json({ error: 'Neuron signing is disabled.' });
      const node = source(req);
      const { uuid, nonce, mods, floorPolicy } = payload(req);
      if(floorPolicy!==undefined && floorPolicy!==1) throw new HttpError(400,'Unsupported floor policy version.');
      if (keys) sessions.check(uuid,node,req.get('x-cardinal-lease'),clock());
      const pending = pendingReports.get(uuid);
      if (!pending || pending.node !== node || pending.nonce !== nonce || pending.until <= clock() ||
          requirePlayer(uuid).ownerNode !== node) throw new HttpError(409, 'No matching Neuron link.');
      pendingReports.delete(uuid);
      if (!validateMods(mods)) throw new HttpError(400, 'Invalid Neuron inventory.');
      const ids = new Set(mods.map(m => m.id));
      const blocked = [...ids].filter(id => blockedMods.has(id));
      const allowed = ids.has('neuron') && !blocked.length;
      db.logAudit({ playerUuid: uuid, source: node, action: 'neuron.mods_checked',
        detail: { count: mods.length, allowed, blocked } });
      if (allowed && pending.protocol === 2) scenes.set(uuid, { node, nonce, encode: sceneStream(),
        access: floorPolicy===1 ? policy.waiting : undefined,
        stage: stageStream(id=>db.hasWatched(uuid,id),id=>db.markWatched(uuid,id)) });
      res.json({ allowed, blocked });
    } catch (err) {
      next(err);
    }
  });

  app.post('/internal/neuron/scenes/register', (req, res, next) => {
    try {
      if (!identity || (keys ? source(req)!=='admin' : !['main','dungeon'].includes(source(req))))
        throw new HttpError(403, 'Invalid scene publisher.');
      const definition = payload(req);
      const entries = validateScene(definition).size;
      db.saveScene(definition);
      db.logAudit({ action: 'neuron.scene_registered', source: source(req), detail: { id: definition.id, entries } });
      res.json({ id: definition.id, entries });
    } catch (err) { next(err); }
  });

  app.post('/internal/neuron/scene', (req, res, next) => {
    try {
      const { uuid, nonce, command } = payload(req);
      if (keys) sessions.check(uuid,source(req),req.get('x-cardinal-lease'),clock());
      const session = scenes.get(uuid);
      if (!session || session.node !== source(req) || session.nonce !== nonce ||
          requirePlayer(uuid).ownerNode !== session.node) throw new HttpError(409, 'No approved scene session.');
      let definition;
      if (command?.action === 'SYNC_SCENE') {
        if (typeof command.dungeonId !== 'string') throw new HttpError(400, 'Missing dungeon ID.');
        definition = db.loadScene(command.dungeonId);
        if (!definition) throw new HttpError(404, 'Dungeon scene is not registered.');
      }
      const frames = session.encode(command, definition);
      res.json({ channel: CHANNEL, frames: frames.map(buffer => buffer.toString('base64')) });
    } catch (err) { next(err); }
  });

  // The node resolves the connected UUID and retains the nonce. Clients submit only revision and ID.
  for (const operation of ['stage','cinematic-end','action','mastery','vitals','cartography','studio','floor-policy']) {
    app.post('/internal/neuron/' + operation, (req,res,next) => {
      try {
        const {uuid,nonce,definition,request} = payload(req);
        if (operation === 'studio' && !studioAvailable)
          throw new HttpError(404,'Studio unavailable.');
        if (keys) sessions.check(uuid,source(req),req.get('x-cardinal-lease'),clock());
        const session = scenes.get(uuid);
        if (!session || session.node !== source(req) || session.nonce !== nonce ||
            requirePlayer(uuid).ownerNode !== session.node) throw new HttpError(409,'No approved stage session.');
        if (keys && (operation==='action' || payload(req).upgrade !== undefined)) {
          const now=clock();
          if (now < (session.nextInput || 0)) throw new HttpError(429,'Input budget exhausted.');
          session.nextInput=now+150;
        }
        if (operation === 'studio') {
          if (requirePlayer(uuid).authority !== require('./game').THRESHOLD)
            throw new HttpError(403,'System authority required.');
          const now=clock();
          if (now < (session.nextStudio || 0)) throw new HttpError(429,'Studio cooldown.');
          session.nextStudio=now+250;
          return res.json(require('./studio').execute(db,request,uuid,session.node));
        }
        if (operation === 'floor-policy') {
          if (!keys) throw new HttpError(403,'Signed node required.');
          const access=policy.resolve(payload(req),requirePlayer(uuid).floor);
          if(session.access?.floor!==access.floor) session.stage.invalidateActions();
          session.access=access;
          delete session.study;
          const {world,scope,banners}=payload(req);
          if(banners===1 && arrivals) return res.json({...access,guide:arrivals.guide(access.floor,world,scope)});
          return res.json(access);
        }
        const access=session.access??policy.rules(requirePlayer(uuid).floor);
        if (operation === 'cartography' && !payload(req).delivered) policy.checkMap(access,request?.op);
        if (operation === 'cartography') return res.json(db.cartography(uuid,payload(req),session,clock()));
        if (operation === 'mastery') {
          const player = requirePlayer(uuid);
          const {weapon,sequence,feat,upgrade} = payload(req);
          if (upgrade !== undefined && (weapon !== undefined || sequence !== undefined || feat !== undefined))
            throw new HttpError(400,'Cannot combine spending with a hit.');
          if (feat !== undefined && !((weapon==='sword' && feat==='critical_health') ||
              (weapon==='archery' && feat==='long_range') || (weapon==='claymore' && feat==='plunge')))
            throw new HttpError(400,'Invalid combat event.');
          if (weapon !== undefined || sequence !== undefined) {
            if (!Number.isSafeInteger(sequence) || sequence <= (session.lastHit ?? 0))
              throw new HttpError(409,'Stale training event.');
            const previous = player.skills;
            player.skills = new Map(previous);
            try {
              trainWeapon(player,weapon);
              discover(player,weapon,feat,registry);
              db.savePlayer(player);
            } catch (error) {
              player.skills = previous;
              throw error;
            }
            session.lastHit = sequence;
          }
          const trees=masterySnapshot(player);
          let general=generalSnapshot(player,trees);
          if (upgrade !== undefined) {
            // A stale, repeated or invalid purchase only returns a refreshed snapshot.
            let accepted=false;
            if (session.masteryRevision && upgrade?.sequence===session.masteryRevision) {
              const previous=player.skills;
              player.skills=new Map(previous);
              try {
                accepted=spendGeneral(player,general,upgrade);
                if (accepted) db.savePlayer(player);
                else player.skills=previous;
              } catch (err) {
                player.skills=previous;
                throw err;
              }
            }
            general={...generalSnapshot(player,trees),accepted};
          }
          session.masteryRevision=(session.masteryRevision ?? 0)+1;
          const message = {v:2,sequence:session.masteryRevision,trees,general,panel:keys ? 1 : 0};
          return res.json({channel:'projectcardinal:mastery',frame:Buffer.from(JSON.stringify(message)).toString('base64')});
        }
        if (operation === 'vitals') return res.json(vitalsPacket(access.social?definition:{...definition,party:[]}));
        if (operation === 'stage') {
          const stage=access.social ? definition : {...definition,party:[]};
          if(!access.social && Array.isArray(stage.panels)) stage.panels=stage.panels.filter(p=>p.template!=='party');
          return res.json(session.stage.sync(stage));
        }
        if (operation === 'cinematic-end') return res.json({recorded:session.stage.complete(payload(req).revision)});
        const result = session.stage.action(request);
        if (!result) throw new HttpError(409,'Unknown, stale or repeated action.');
        db.logAudit({playerUuid:uuid,source:session.node,action:'neuron.action',
          detail:{kind:result.kind,action:result.action}});
        res.json(result);
      } catch (err) {
        next(err instanceof TypeError ? new HttpError(400,'Invalid Neuron presentation.') : err);
      }
    });
  }

  app.post('/players/:uuid/quit', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      if (hasLease(player.uuid)) throw new HttpError(409, 'Release the active bridge lease.');
      player.ownerNode = 'offline';
      scenes.delete(player.uuid);
      pendingReports.delete(player.uuid);
      db.savePlayer(player, 'offline');
      res.json({ ok: true, flushed: true, uuid: player.uuid });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/players/:uuid', (req, res, next) => {
    try {
      const uuid = req.params.uuid;
      if (hasLease(uuid)) throw new HttpError(409,'Active bridge session.');
      const deletion=db.realm.get('deletion',uuid);
      if (deletion && clock()<deletion.after) throw new HttpError(409,'Deletion grace period active.');
      if (db.realm.get('escrow',uuid)) throw new HttpError(409,'Resolve outstanding deposits before deletion.');
      const dbRemoved = db.deletePlayerByUuid(uuid);
      const removed = registry.removeByUuid(uuid);
      if (!removed && !dbRemoved) throw new HttpError(404, 'Player not found');
      scenes.delete(uuid);
      pendingReports.delete(uuid);
      db.logAudit({ playerUuid: uuid, action: 'player.delete', source: source(req) });
      const dualBlades = reconcileDualBladesHolder();
      log('Player removed.', 'warn');
      res.json({ ok: true, deleted: true, uuid, dualBlades });
    } catch (err) {
      next(err);
    }
  });

  app.get('/players/:uuid/audit', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      res.json(db.listAudit({ playerUuid: player.uuid, limit: req.query.limit }));
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ inventory
  app.post('/players/:uuid/inventory/grant', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      const body = payload(req);
      requireLiveItem(body.itemId);
      const count = Number(body.count ?? 1);
      player.addItemById(Number(body.itemId), count);
      db.savePlayer(player);
      db.logAudit({
        playerUuid: player.uuid,
        action: 'inventory.grant',
        detail: { itemId: Number(body.itemId), count },
        source: source(req),
      });
      res.json(player.toJSON());
    } catch (err) {
      next(err);
    }
  });

  app.post('/players/:uuid/inventory/remove', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      const body = payload(req);
      const count = Number(body.count ?? 1);
      if (!player.removeItem(Number(body.itemId), count)) {
        throw new HttpError(409, 'Player does not have enough of that item.');
      }
      db.savePlayer(player);
      db.logAudit({
        playerUuid: player.uuid,
        action: 'inventory.remove',
        detail: { itemId: Number(body.itemId), count },
        source: source(req),
      });
      res.json(player.toJSON());
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ status, skills, reactions
  app.post('/players/:uuid/status/paralysis-struggle', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      const result = player.registerParalysisStruggle(payload(req).presses ?? 1);
      db.savePlayer(player);
      res.json({ state: player.state, ...result });
    } catch (err) {
      next(err);
    }
  });

  app.post('/players/:uuid/combat/reaction', (req, res, next) => {
    try {
      const player = requirePlayer(req.params.uuid);
      const medianMs = player.recordReaction(Number(payload(req).reactionMs));
      db.savePlayer(player);
      const dualBlades = reconcileDualBladesHolder();
      res.json({ uuid: player.uuid, samplesCount: player.reactionSamples.length, medianReactionMs: medianMs, dualBlades });
    } catch (err) {
      next(err);
    }
  });

  app.get('/skills/tree', (_req, res) => {
    res.json(SKILL_TREE.filter(skill => !skill.unique));
  });

  app.get('/skills/dual-blades-holder', (_req, res) => {
    res.json(reconcileDualBladesHolder());
  });

  // ------------------------------------------------------------------ server variables
  app.get('/server/vars', (_req, res) => {
    res.json(registry.getAllServerVars());
  });

  app.put('/server/vars/:key', (req, res, next) => {
    try {
      const key = req.params.key;
      if (!VAR_KEY_RE.test(key)) throw new HttpError(400, 'Invalid variable key (a-z, 0-9, _ . -, max 64 chars).');
      if (RESERVED_VARS.has(key)) throw new HttpError(403, `"${key}" is managed by Cardinal.`);
      const value = payload(req).value;
      const json = JSON.stringify(value);
      if (json === undefined) throw new HttpError(400, 'value is required.');
      if (Buffer.byteLength(json) > MAX_VAR_JSON_BYTES) throw new HttpError(413, 'value is too large (16 KB max).');
      db.setServerVar(key, value);
      registry.setServerVar(key, value);
      res.json({ key, value });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/server/vars/:key', (req, res, next) => {
    try {
      if (RESERVED_VARS.has(req.params.key)) throw new HttpError(403, `"${req.params.key}" is managed by Cardinal.`);
      registry.deleteServerVar(req.params.key);
      const removed = db.deleteServerVar(req.params.key);
      res.json({ ok: true, deleted: removed, key: req.params.key });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ transfers (Main <-> Dungeon)
  app.post('/internal/transfer-token', (req, res, next) => {
    try {
      const body = payload(req);
      const player = requirePlayer(String(body.uuid || ''));
      if (hasLease(player.uuid)) throw new HttpError(409, 'Use bridge transfer preparation.');
      const targetServer = String(body.targetServer || 'dungeon');
      if (!NODES.includes(targetServer) || targetServer === 'offline') throw new HttpError(400, 'targetServer must be main or dungeon.');

      // Flush first, so the destination node hydrates exactly what Cardinal holds.
      db.savePlayer(player);
      const token = crypto.randomBytes(24).toString('hex');
      db.createTransferToken(token, player.uuid, targetServer, TRANSFER_TTL_MS);
      log('Transfer prepared.');

      res.json({ token, targetServer, expiresInMs: TRANSFER_TTL_MS });
    } catch (err) {
      next(err);
    }
  });

  app.post('/internal/consume-transfer-token', (req, res, next) => {
    try {
      const token = String(payload(req).token || '');
      if (!token) throw new HttpError(400, 'token is required');
      const ticket = db.peekTransferToken(token);
      if (ticket && hasLease(ticket.playerUuid)) throw new HttpError(409,'Active bridge session.');
      const result = db.consumeTransferToken(token);
      if (!result.ok) throw new HttpError(410, `Transfer token invalid: ${result.reason}`);
      const player = registry.getByUuid(result.playerUuid);
      if (player) player.ownerNode = result.targetServer;
      pendingReports.delete(result.playerUuid);
      scenes.delete(result.playerUuid);
      db.logAudit({
        playerUuid: result.playerUuid,
        action: 'player.transfer',
        detail: { to: result.targetServer },
        source: source(req),
      });
      log('Transfer committed.');
      res.json({ ok: true, targetServer: result.targetServer, player: player ? player.toJSON() : null });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------ bosses & dungeon results
  function applyBossClear({ floor, bossId, lastAttackUuid, party }) {
    const { firstClear } = db.recordBossClear({ floor, bossId, lastAttackUuid, party });
    // Convention: bossId "floor_boss" is the labyrinth boss; the first clear opens the next floor.
    if (bossId === 'floor_boss' && firstClear) {
      const highest = Number(registry.getServerVar('highestUnlockedFloor')) || 1;
      if (floor >= highest) {
        const unlocked = Math.min(100, floor + 1);
        db.setServerVar('highestUnlockedFloor', unlocked);
        registry.setServerVar('highestUnlockedFloor', unlocked);
      }
    }
    return { firstClear };
  }

  function parseClear(body, label = 'boss clear') {
    const floor = intInRange(body.floor, 1, 100, 'floor');
    const bossId = String(body.bossId || '');
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(bossId)) throw new HttpError(400, `${label}: bossId is required (a-z, 0-9, _ . -).`);
    const party = Array.isArray(body.party) ? body.party.map(String).slice(0, 50) : [];
    const lastAttackUuid = body.lastAttackUuid ? String(body.lastAttackUuid) : null;
    return { floor, bossId, party, lastAttackUuid };
  }

  app.post('/bosses/clear', (req, res, next) => {
    try {
      const clear = parseClear(payload(req));
      const result = db.transaction(() => {
        const r = applyBossClear(clear);
        db.logAudit({ action: 'boss.clear', detail: { ...clear, firstClear: r.firstClear }, source: source(req) });
        return r;
      });
      res.json({ ok: true, ...result, highestUnlockedFloor: registry.getServerVar('highestUnlockedFloor') });
    } catch (err) {
      next(err);
    }
  });

  app.get('/bosses/clears', (req, res) => {
    const floor = req.query.floor === undefined ? null : Number(req.query.floor);
    res.json(db.listBossClears({ floor: Number.isInteger(floor) ? floor : null, limit: req.query.limit }));
  });

  /**
   * SAODungeonServer reports a finished run. Idempotent on `idempotencyKey`: a retry (network blip, dungeon
   * server restart) returns {duplicate:true} and never pays twice. Rewards are validated and capped here
   * because a dungeon node is trusted, not infallible. All-or-nothing: one bad participant rolls back everyone.
   */
  app.post('/internal/dungeon/complete', (req, res, next) => {
    const touched = [];
    try {
      const body = payload(req);
      const key = String(body.idempotencyKey || '');
      if (key.length < 8 || key.length > 128) throw new HttpError(400, 'idempotencyKey (8-128 chars) is required.');
      const floor = intInRange(body.floor, 1, 100, 'floor');
      const dungeonId = String(body.dungeonId || '');
      if (!/^[A-Za-z0-9_.-]{1,64}$/.test(dungeonId)) throw new HttpError(400, 'dungeonId is required (a-z, 0-9, _ . -).');
      const success = body.success === true;
      if (!Array.isArray(body.participants) || body.participants.length < 1 || body.participants.length > 20) {
        throw new HttpError(400, 'participants must hold 1-20 entries.');
      }

      const seen = new Set();
      const plan = body.participants.map((p) => {
        const uuid = String(p?.uuid || '');
        if (seen.has(uuid)) throw new HttpError(400, `Duplicate participant ${uuid}.`);
        seen.add(uuid);
        const player = requirePlayer(uuid);
        if (keys && (source(req)!=='dungeon' || scenes.get(uuid)?.node!=='dungeon' ||
            sessions.current(uuid,clock())?.node!=='dungeon')) throw new HttpError(409,'Linked dungeon player required.');
        if (player.ownerNode !== 'dungeon') {
          throw new HttpError(409, `Player ${uuid} is not owned by the dungeon node (owner: ${player.ownerNode}).`);
        }
        const col = intInRange(p.col ?? 0, 0, maxDungeonCol, `col for ${uuid}`);
        const items = (Array.isArray(p.items) ? p.items : []).slice(0, 20).map((it) => {
          requireLiveItem(it?.itemId);
          return { itemId: Number(it.itemId), count: intInRange(it.count ?? 1, 1, 64, 'item count') };
        });
        return { player, col, items };
      });

      const lastAttackUuid = body.lastAttackUuid ? String(body.lastAttackUuid) : null;
      if (lastAttackUuid && !seen.has(lastAttackUuid)) throw new HttpError(400, 'lastAttackUuid must be a participant.');
      const clear = body.bossId ? parseClear({ floor, bossId: body.bossId, party: [...seen], lastAttackUuid }) : null;

      // In-memory snapshot: if anything throws mid-way, memory is restored and the DB transaction rolls back.
      for (const x of plan) {
        touched.push({ player: x.player, currency: x.player.currency, inventory: new Map(x.player.inventory) });
      }

      const outcome = db.transaction(() => {
        if (!db.claimReward(`dungeon:${key}`, { floor, dungeonId, success })) return { duplicate: true };
        let boss = null;
        if (success) {
          for (const x of plan) {
            if (!Number.isSafeInteger(x.player.currency+x.col)) throw new HttpError(400,'Currency overflow');
            x.player.currency += x.col;
            for (const it of x.items) x.player.addItemById(it.itemId, it.count);
          }
          if (clear) boss = applyBossClear(clear);
        }
        db.savePlayers(plan.map((x) => x.player));
        db.logAudit({
          action: 'dungeon.complete',
          detail: {
            key,
            floor,
            dungeonId,
            success,
            participants: plan.map((x) => ({ uuid: x.player.uuid, col: success ? x.col : 0, items: success ? x.items : [] })),
          },
          source: source(req),
        });
        const draft=success&&clear&&keys?require('./realm/community').draft(db.realm,seen,dungeonId,clock()):null;
        return { duplicate: false, boss, draft };
      });

      res.json({
        ok: true,
        duplicate: outcome.duplicate,
        success,
        firstClear: outcome.boss?.firstClear ?? null,
        ...(outcome.draft?{draft:outcome.draft}:{}),
        players: outcome.duplicate ? [] : plan.map((x) => x.player.toJSON()),
      });
    } catch (err) {
      for (const t of touched) {
        t.player.currency = t.currency;
        t.player.inventory = t.inventory;
      }
      next(err);
    }
  });

  // ------------------------------------------------------------------ fallbacks
  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use((err, req, res, _next) => {
    const status = err.status ?? (err instanceof RangeError || err instanceof TypeError ? 400 : 500);
    if (res.headersSent || !Number.isInteger(status) || status < 400 || status >= 500) {
      const incident = crypto.randomUUID();
      // Static route template only. Never log UUID parameters, credentials or a query string.
      const route = typeof req.route?.path === 'string' ? req.route.path : 'middleware';
      log.failure(`Request failed ${incident} ${req.method} ${route}`, err);
      if (res.headersSent) return res.destroy();
      res.set('X-Cardinal-Incident', incident);
      return res.status(500).json({ error: 'Internal Cardinal error' });
    }
    return res.status(status).json({ error: err.type === 'entity.parse.failed' ? 'Malformed JSON' : err.message || 'Bad request' });
  });

  return { app, db, registry, hydrate, saveAll, saveActive, reconcileDualBladesHolder, realm };
}

module.exports = { createCardinal, HttpError, payload };
