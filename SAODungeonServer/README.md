# SAODungeonServer & Velocity Proxy Guide

## Profile transfer

Use [HTTP v2](../PROTOCOL_SPEC.md) with a separate signer for each game process. Serve players behind authenticated modern Velocity forwarding or on a standalone online-mode server.

1. Verify the connected profile and reserve the destination via CardinalBridge.transfer. Brain persists the single-owner reservation before the proxy request. The target is main or dungeon.
2. Velocity routes the authenticated profile. Brain commits the matching admission with a fresh lease, then Paper runs the v2 proof and mod policy again. A stale release cannot remove the active owner.
3. If the switch fails before detach, cancel or let the reservation expire. Detached reservations expire offline. After an unclean node failure allow the lease to time out. Do not retry reward commands under a new key.

## Visuals on entry, during the run and on exit

Follow the [scene v2 setup](SCENES.md) to register a template and build its pack. After token consumption, repeat link verification and mod approval. When the destination level and pack are ready, send each participant a full sync bound to that run. Apply live ambience and model edits on encounter events. Clear before same-world exit and close the sender on transfer. Use the [Java adapter](bridge/DungeonScenes.java) in the Paper integration.

## Paying out a finished run
SAODungeonServer calls **once per run**, *before* sending players home:

```http
POST /internal/dungeon/complete
{ "idempotencyKey": "<instanceId>",      // 8-128 chars, unique per run, reused on retries
  "floor": 12, "dungeonId": "kobold_sanctum", "success": true,
  "bossId": "floor_boss",                // optional; "floor_boss" unlocks the next floor on its first clear
  "lastAttackUuid": "<uuid>",            // optional, must be a participant
  "participants": [ { "uuid": "...", "col": 300, "items": [ { "itemId": 7, "count": 1 } ] } ] }
```

- Retrying with the same `idempotencyKey` returns `{duplicate:true}` and pays nothing (safe after a network blip or restart).
- Cardinal caps `col` per player (`CARDINAL_MAX_DUNGEON_COL`, default 50 000), checks every item exists, and rejects the **whole** run if any participant is not owned by the dungeon node.
- Return through CardinalBridge.transfer with main as destination after the reward transaction succeeds.

## Velocity
See `velocity.toml.example`. NEVER list Cardinal (`127.0.0.1:4928`) as a Velocity server.
