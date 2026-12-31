'use strict';

/**
 * Cardinal/systemPanel.js
 * Authorization-gated Neuron System Panel command registry, sanitized descriptor builder,
 * and server-relayed action executor.
 *
 * Security model:
 *   Neuron (Fabric client) -> Paper (SAOMainServer / SAODungeonServer) -> Cardinal (private loopback)
 *   - Visibility is NOT security: every action re-checks capability, context, session lock,
 *     descriptor revision/expiry, request idempotency/replay, cooldown, confirmation, and schema.
 *   - Unknown phrases or action IDs NEVER fall through to Bukkit commands, shells, SQL, or raw HTTP.
 *   - Descriptors and results NEVER include Cardinal URLs, ports, secrets, env vars, or private paths.
 */

const { ITEMS, findItem } = require('./game');
const { getFloorSizeBlocks } = require('./anchors');

const PROTOCOL_VERSION = 1;
const DESCRIPTOR_TTL_MS = 5 * 60_000;
const REQUEST_ID_RE = /^[A-Za-z0-9_.:-]{8,96}$/;
const UUID_RE = /^[A-Za-z0-9_.-]{1,128}$/;

const RELAY_CHANNELS = Object.freeze({
  STATUS: 'projectcardinal:status',
  STRUGGLE: 'projectcardinal:struggle',
  PANEL_OPEN: 'projectcardinal:system_panel_open',
  PANEL_UPDATE: 'projectcardinal:system_panel_update',
  PANEL_CLOSE: 'projectcardinal:system_panel_close',
  PANEL_REQUEST: 'projectcardinal:system_panel_request',
  ACTION_REQUEST: 'projectcardinal:system_action_request',
  ACTION_RESULT: 'projectcardinal:system_action_result',
});

const VALID_CONTEXTS = new Set(['main', 'dungeon', 'test_instance', 'approved_admin_node']);

const CAPABILITIES = Object.freeze([
  'system.panel.view',
  'player.profile.read:self',
  'player.status.read:self',
  'inventory.inspect:self',
  'party.locate',
  'player.inspect',
  'item.summon',
  'server.diagnostics.read',
]);
const CAPABILITY_SET = new Set(CAPABILITIES);

const DEFAULT_PLAYER_CAPABILITIES = Object.freeze([
  'system.panel.view',
  'player.profile.read:self',
  'player.status.read:self',
  'inventory.inspect:self',
  'party.locate',
]);

// High-impact grants like item.summon are NEVER implied by role alone; they require explicit grant.
const ADMIN_ROLE_CAPABILITIES = Object.freeze([
  'player.inspect',
  'server.diagnostics.read',
]);

const SYSTEM_COMMANDS = Object.freeze([
  {
    id: 'player.profile.open',
    phrases: ['open profile', 'profile'],
    category: 'PLAYER',
    label: 'Open profile',
    description: 'Inspect your own character summary.',
    requiredCapabilities: ['player.profile.read:self'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 500,
    auditLevel: 'LOW',
    argumentSchema: {},
  },
  {
    id: 'player.status.read',
    phrases: ['status', 'my status'],
    category: 'PLAYER',
    label: 'Inspect own status',
    description: 'Check current status condition, floor, and Anti-Paralysis progress.',
    requiredCapabilities: ['player.status.read:self'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 500,
    auditLevel: 'LOW',
    argumentSchema: {},
  },
  {
    id: 'item.inspect',
    phrases: ['inspect item', 'open inventory'],
    category: 'INVENTORY',
    label: 'Inspect inventory item',
    description: 'View safe metadata for an item you own.',
    requiredCapabilities: ['inventory.inspect:self'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 500,
    auditLevel: 'LOW',
    argumentSchema: {
      itemId: { type: 'integer', min: 1, max: 1_000_000, required: true },
    },
  },
  {
    id: 'navigation.party.locate',
    phrases: ['locate party', 'party locate'],
    category: 'NAVIGATION',
    label: 'Locate party',
    description: 'Request current party regroup beacon coordinates.',
    requiredCapabilities: ['party.locate'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 2_000,
    auditLevel: 'LOW',
    argumentSchema: {},
  },
  {
    id: 'player.inspect',
    phrases: ['inspect player'],
    category: 'ADMINISTRATION',
    label: 'Inspect player',
    description: 'Read another player summary (authorized moderators/admins only).',
    requiredCapabilities: ['player.inspect'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 1_000,
    auditLevel: 'MEDIUM',
    argumentSchema: {
      targetUuid: { type: 'uuid', required: true },
    },
  },
  {
    id: 'item.summon',
    phrases: ['summon item', 'create test item'],
    category: 'ADMINISTRATION',
    label: 'Summon item',
    description: 'Grant an allow-listed Cardinal item template (explicit grant + approved context).',
    requiredCapabilities: ['item.summon'],
    allowedContexts: ['test_instance', 'approved_admin_node'],
    requiresConfirmation: true,
    cooldownMs: 3_000,
    auditLevel: 'HIGH',
    argumentSchema: {
      itemId: { type: 'integer', min: 1, max: 1_000_000, required: true },
      count: { type: 'integer', min: 1, max: 64, required: false },
      targetUuid: { type: 'uuid', required: false },
    },
  },
  {
    id: 'server.diagnostics.read',
    phrases: ['inspect server', 'server status'],
    category: 'DIAGNOSTICS',
    label: 'Server diagnostics',
    description: 'Sanitized player/floor/item counts (never exposes secrets or network paths).',
    requiredCapabilities: ['server.diagnostics.read'],
    allowedContexts: ['main', 'dungeon', 'test_instance', 'approved_admin_node'],
    requiresConfirmation: false,
    cooldownMs: 2_000,
    auditLevel: 'LOW',
    argumentSchema: {},
  },
]);

const COMMAND_BY_ID = new Map(SYSTEM_COMMANDS.map((c) => [c.id, c]));

/** Resolves effective capabilities for a player (role defaults + explicit Cardinal grants). */
function getEffectiveCapabilities(player) {
  const caps = new Set(DEFAULT_PLAYER_CAPABILITIES);
  if (player.authorityClass === 'Admin' || player.authorityClass === 'System') {
    for (const c of ADMIN_ROLE_CAPABILITIES) caps.add(c);
  }
  if (player.capabilities) {
    for (const c of player.capabilities) {
      if (CAPABILITY_SET.has(c)) caps.add(c);
    }
  }
  return caps;
}

function hasAllCapabilities(effectiveCaps, required) {
  return required.every((cap) => effectiveCaps.has(cap));
}

function normalizeContext(rawContext, sourceNode) {
  const ctx = rawContext ? String(rawContext) : (sourceNode === 'dungeon' ? 'dungeon' : 'main');
  if (!VALID_CONTEXTS.has(ctx)) {
    throw Object.assign(new Error(`Invalid context "${ctx}".`), { status: 400 });
  }
  return ctx;
}

function validateArguments(rawArgs, schema) {
  if (rawArgs === undefined || rawArgs === null) rawArgs = {};
  if (typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
    throw Object.assign(new Error('args must be a JSON object.'), { status: 400 });
  }
  const allowedKeys = new Set(Object.keys(schema));
  for (const key of Object.keys(rawArgs)) {
    if (!allowedKeys.has(key)) {
      throw Object.assign(new Error(`Unexpected argument "${key}".`), { status: 400 });
    }
  }
  const out = {};
  for (const [key, rule] of Object.entries(schema)) {
    const val = rawArgs[key];
    if (val === undefined || val === null) {
      if (rule.required) throw Object.assign(new Error(`Missing required argument "${key}".`), { status: 400 });
      continue;
    }
    if (rule.type === 'integer') {
      if (typeof val !== 'number' || !Number.isInteger(val) || val < rule.min || val > rule.max) {
        throw Object.assign(new Error(`Argument "${key}" must be an integer between ${rule.min} and ${rule.max}.`), { status: 400 });
      }
      out[key] = val;
    } else if (rule.type === 'uuid') {
      if (typeof val !== 'string' || !UUID_RE.test(val)) {
        throw Object.assign(new Error(`Argument "${key}" must be a valid player identifier.`), { status: 400 });
      }
      out[key] = val;
    } else {
      throw Object.assign(new Error(`Unsupported schema rule for "${key}".`), { status: 500 });
    }
  }
  return out;
}

/** Builds a sanitized, session-bound panel descriptor suitable for forwarding to Neuron. */
function buildPanelDescriptor(player, { context = 'main', sourceNode = 'main', now = Date.now() } = {}) {
  const ctx = normalizeContext(context, sourceNode);
  const effectiveCaps = getEffectiveCapabilities(player);
  if (!effectiveCaps.has('system.panel.view')) {
    return {
      protocolVersion: PROTOCOL_VERSION,
      open: false,
      revision: player.panelRevision,
      expiresAt: now + DESCRIPTOR_TTL_MS,
      displayIdentity: player.displayname,
      context: ctx,
      categories: [],
    };
  }

  const byCategory = new Map();
  for (const cmd of SYSTEM_COMMANDS) {
    if (!hasAllCapabilities(effectiveCaps, cmd.requiredCapabilities)) continue;
    if (!cmd.allowedContexts.includes(ctx)) continue;
    if (!byCategory.has(cmd.category)) byCategory.set(cmd.category, []);
    byCategory.get(cmd.category).push({
      id: cmd.id,
      phrases: cmd.phrases,
      label: cmd.label,
      description: cmd.description,
      requiresConfirmation: cmd.requiresConfirmation,
      cooldownMs: cmd.cooldownMs,
      argumentSchema: cmd.argumentSchema,
    });
  }

  const categories = [...byCategory.entries()].map(([name, actions]) => ({ name, actions }));
  return {
    protocolVersion: PROTOCOL_VERSION,
    open: true,
    revision: player.panelRevision,
    expiresAt: now + DESCRIPTOR_TTL_MS,
    displayIdentity: player.displayname,
    context: ctx,
    categories,
  };
}

/** Per-process cooldown tracker keyed by `${playerUuid}:${actionId}`. */
function createCooldownTracker() {
  const nextAllowed = new Map();
  return {
    check(playerUuid, actionId, cooldownMs, now = Date.now()) {
      const key = `${playerUuid}\0${actionId}`;
      const allowedAt = nextAllowed.get(key) || 0;
      if (now < allowedAt) return { ok: false, retryAfterMs: allowedAt - now };
      nextAllowed.set(key, now + cooldownMs);
      return { ok: true, retryAfterMs: 0 };
    },
    reset() {
      nextAllowed.clear();
    },
  };
}

/**
 * Executes a single relayed System Panel action for an already-authenticated player.
 * Caller (app.js) MUST derive `player` from the route/server-validated session, never client payload claims.
 */
function executePanelAction({
  player,
  body,
  sourceNode,
  db,
  registry,
  cooldowns,
  now = Date.now(),
}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('Action request body must be an object.'), { status: 400 });
  }

  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  if (!REQUEST_ID_RE.test(requestId)) {
    throw Object.assign(new Error('requestId (8-96 chars, [A-Za-z0-9_.:-]) is required.'), { status: 400 });
  }

  // Session lock: a stale or wrong server node may never act on behalf of a player held elsewhere.
  if (player.ownerNode !== sourceNode) {
    throw Object.assign(
      new Error(`Player is active on node "${player.ownerNode}", not "${sourceNode}".`),
      { status: 409 },
    );
  }

  // Idempotency / replay protection across retries and restarts.
  const previous = db.getPanelRequest(requestId);
  if (previous) {
    if (previous.playerUuid !== player.uuid || previous.actionId !== String(body.actionId || '')) {
      throw Object.assign(new Error('requestId was already used for a different request.'), { status: 409 });
    }
    return { ...previous.result, replayed: true };
  }

  const actionId = typeof body.actionId === 'string' ? body.actionId : '';
  const cmd = COMMAND_BY_ID.get(actionId);
  if (!cmd) {
    db.logAudit({
      playerUuid: player.uuid,
      action: 'system_panel.denied',
      detail: { requestId, actionId, reason: 'UNKNOWN_ACTION' },
      source: sourceNode,
    });
    throw Object.assign(new Error('Unknown system command.'), { status: 400 });
  }

  const context = normalizeContext(body.context, sourceNode);
  const revision = Number(body.descriptorRevision);
  if (!Number.isInteger(revision) || revision !== player.panelRevision) {
    db.logAudit({
      playerUuid: player.uuid,
      action: 'system_panel.denied',
      detail: { requestId, actionId, reason: 'STALE_REVISION', supplied: body.descriptorRevision, current: player.panelRevision },
      source: sourceNode,
    });
    throw Object.assign(new Error('System panel descriptor is stale; refresh required.'), { status: 409 });
  }

  if (body.descriptorExpiresAt !== undefined) {
    const exp = Number(body.descriptorExpiresAt);
    if (!Number.isFinite(exp) || exp < now) {
      throw Object.assign(new Error('System panel descriptor has expired; refresh required.'), { status: 409 });
    }
  }

  const effectiveCaps = getEffectiveCapabilities(player);
  if (!hasAllCapabilities(effectiveCaps, cmd.requiredCapabilities)) {
    db.logAudit({
      playerUuid: player.uuid,
      action: 'system_panel.denied',
      detail: { requestId, actionId, reason: 'MISSING_CAPABILITY' },
      source: sourceNode,
    });
    throw Object.assign(new Error(`Forbidden: missing capability for "${actionId}".`), { status: 403 });
  }

  if (!cmd.allowedContexts.includes(context)) {
    db.logAudit({
      playerUuid: player.uuid,
      action: 'system_panel.denied',
      detail: { requestId, actionId, reason: 'CONTEXT_NOT_ALLOWED', context },
      source: sourceNode,
    });
    throw Object.assign(new Error(`Action "${actionId}" is not permitted in context "${context}".`), { status: 403 });
  }

  if (cmd.requiresConfirmation && body.confirmed !== true) {
    throw Object.assign(new Error(`Action "${actionId}" requires explicit confirmation (confirmed: true).`), { status: 400 });
  }

  const args = validateArguments(body.args, cmd.argumentSchema);

  const cd = cooldowns.check(player.uuid, actionId, cmd.cooldownMs, now);
  if (!cd.ok) {
    throw Object.assign(new Error(`Action "${actionId}" is on cooldown (${cd.retryAfterMs} ms remaining).`), { status: 429 });
  }

  let data;
  let message;
  let worldEffect = null;

  db.transaction(() => {
    switch (actionId) {
      case 'player.profile.open':
        data = {
          displayname: player.displayname,
          floor: player.floor,
          currency: player.currency,
          usedSlots: player.getUsedSlots(),
          maxSlots: player.maxSlots,
          skillCount: player.skills.size,
        };
        message = `Profile loaded for ${player.displayname}.`;
        break;

      case 'player.status.read':
        data = {
          state: player.state,
          floor: player.floor,
          paralysisRemaining: player.state === 'PARALYZED'
            ? Math.max(0, player.paralysisRequired - player.paralysisPresses)
            : 0,
          antiParalysisLevel: player.skills.get('anti_paralysis')?.level ?? 0,
        };
        message = `Status: ${player.state} (Floor ${player.floor}).`;
        break;

      case 'item.inspect': {
        const owned = player.hasItem(args.itemId);
        if (!owned.has) {
          throw Object.assign(new Error('You do not own that item.'), { status: 403 });
        }
        const rec = findItem(args.itemId);
        if (!rec) throw Object.assign(new Error('Item not found.'), { status: 404 });
        data = {
          internalId: rec.internalId,
          name: rec.Name,
          category: rec.Category,
          quantity: owned.amount,
          unique: rec.Unique,
          tags: [...rec.Tags],
          destroyed: rec.Destroyed,
        };
        message = `Inspected ${rec.Name} (x${owned.amount}).`;
        break;
      }

      case 'navigation.party.locate':
        data = {
          floor: player.floor,
          serverNode: sourceNode,
          note: 'Party beacon request forwarded to the active server node.',
        };
        worldEffect = { type: 'PARTY_LOCATE_PING', requesterUuid: player.uuid };
        message = 'Party locate ping requested.';
        break;

      case 'player.inspect': {
        const target = registry.getByUuid(args.targetUuid);
        if (!target) throw Object.assign(new Error('Target player not found.'), { status: 404 });
        data = {
          uuid: target.uuid,
          displayname: target.displayname,
          floor: target.floor,
          state: target.state,
          currency: target.currency,
          usedSlots: target.getUsedSlots(),
          maxSlots: target.maxSlots,
          ownerNode: target.ownerNode,
        };
        message = `Inspected player ${target.displayname}.`;
        break;
      }

      case 'item.summon': {
        const rec = findItem(args.itemId);
        if (!rec || rec.Destroyed) {
          throw Object.assign(new Error('Item template not found or destroyed.'), { status: 404 });
        }
        const target = args.targetUuid ? registry.getByUuid(args.targetUuid) : player;
        if (!target) throw Object.assign(new Error('Target player not found.'), { status: 404 });
        const count = args.count ?? 1;
        target.addItemById(rec.internalId, count);
        db.savePlayer(target);
        target.clearDirty();
        data = {
          targetUuid: target.uuid,
          itemId: rec.internalId,
          itemName: rec.Name,
          crucibleId: rec.CrucibleId,
          count,
        };
        worldEffect = {
          type: 'MATERIALIZE_ITEM',
          targetUuid: target.uuid,
          internalId: rec.internalId,
          crucibleId: rec.CrucibleId,
          count,
        };
        message = `Summoned ${rec.Name} x${count} for ${target.displayname}.`;
        break;
      }

      case 'server.diagnostics.read':
        // Strictly sanitized allow-listed metrics: NEVER secrets, env, IP, ports, or filesystem paths.
        data = {
          registeredPlayers: registry.getRegisteredCount(),
          activePlayers: registry.listActivePlayers().length,
          registeredItems: ITEMS.size,
          highestUnlockedFloor: Number(registry.getServerVar('highestUnlockedFloor')) || 1,
          floor1SizeBlocks: getFloorSizeBlocks(1),
          floor100SizeBlocks: getFloorSizeBlocks(100),
        };
        message = 'Sanitized server diagnostics retrieved.';
        break;

      default:
        throw Object.assign(new Error('Action handler not implemented.'), { status: 500 });
    }

    const result = {
      protocolVersion: PROTOCOL_VERSION,
      requestId,
      actionId,
      status: 'ok',
      message,
      data,
      worldEffect,
      panelRevision: player.panelRevision,
      replayed: false,
    };
    db.recordPanelRequest(requestId, player.uuid, actionId, result);
    db.logAudit({
      playerUuid: player.uuid,
      action: `system_panel.${actionId}`,
      detail: { requestId, context, auditLevel: cmd.auditLevel, args },
      source: sourceNode,
    });
  });

  return db.getPanelRequest(requestId).result;
}

module.exports = {
  PROTOCOL_VERSION,
  DESCRIPTOR_TTL_MS,
  RELAY_CHANNELS,
  VALID_CONTEXTS,
  CAPABILITIES,
  CAPABILITY_SET,
  DEFAULT_PLAYER_CAPABILITIES,
  ADMIN_ROLE_CAPABILITIES,
  SYSTEM_COMMANDS,
  getEffectiveCapabilities,
  buildPanelDescriptor,
  createCooldownTracker,
  executePanelAction,
};
