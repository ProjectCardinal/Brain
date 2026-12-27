# SAODungeonServer & Velocity Proxy Guide

## Purpose
Offload small instanced boss fights and **MythicDungeons** rooms onto a separate lightweight PaperMC process (**4 GB RAM / 2 cores**) so the main 50k×50k overworld server stays at 20 TPS. hypixel skyblock could never

## Safe Transfer Flow (Prevents Inventory Duping)
1. Player enters a Labyrinth Gate / dungeon portal on **SAOMainServer**.
2. SAOMainServer calls `POST /internal/transfer-token` `{uuid, targetServer:"dungeon"}`. Cardinal **flushes the player to SQLite first**, then returns a 15-second single-use token.
3. Velocity sends the player to **SAODungeonServer**.
4. SAODungeonServer calls `POST /internal/consume-transfer-token` `{token}`: the player's `ownerNode` becomes `dungeon` and the response carries their full state to hydrate from.
5. While `ownerNode = dungeon`, `join` on any other node is refused with 409 (session lock).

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
- Then transfer players back: `POST /internal/transfer-token` with `targetServer:"main"`.

## Velocity
See `velocity.toml.example`. NEVER list Cardinal (`127.0.0.1:4928`) as a Velocity server.
