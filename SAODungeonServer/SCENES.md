# Dungeon ambience and holograms

Scene v2 lets the game node set a default effect, override it in rooms and place client-only models. Brain persists templates in SQLite. The game node chooses the template, instance and players and controls encounter changes. Neuron checks positions locally each tick. A player crossing a zone boundary requires no network round trip.

The [Paper handoff](../ClientMod/HANDOFF.md) covers session ownership, verification, pack delivery and transfers. The [public protocol](../PROTOCOL_SPEC.md#scene-v2) gives the binary format. The [Java adapter](bridge/DungeonScenes.java) plugs into a server plugin that already implements the signed Brain HTTP client and an authenticated play connection. Use the [bundled Paper bridge](paper) and [Floor 99 guide](../ClientMod/FLOOR_99.md) for an implementation with pack checks and Stage v1 support.

## Try the sample

From the Brain repository root, use Node 22.5+ and a JDK with `jar` on PATH. The first command only validates the template. The second also builds a new Minecraft 26.4 resource pack and prints its SHA-1.

```sh
node scripts/neuron-scene.js SAODungeonServer/example-scene/floor_99.json
node scripts/neuron-scene.js SAODungeonServer/example-scene/floor_99.json --pack floor-99.zip
```

Publish the ZIP at an HTTPS URL accessible to players. The adjacent ZIP.json manifest contains the ID, byte size, SHA-1, SHA-256 and per-file hashes. Use the ID and SHA-1 for that exact build. The packer refuses to overwrite an existing file. Keep the definition outside the ZIP. It is server data.

To register or replace the template on your running private Brain, configure `CARDINAL_URL` and the admin-only `CARDINAL_NODE_SECRET` in the operator shell. Use a host with Neuron enabled in signed production mode. Back up the database before the first upgrade to schema 4.

```sh
node scripts/neuron-scene.js SAODungeonServer/example-scene/floor_99.json --register
```

This saves the definition under `floor_99`. Registration alone sends nothing to players. New synchronizations use the latest registered version. For an immediate change on an active run, send each participant an edit or a new sync. A full sync restarts timers and restores the saved definition.

## Author a dungeon

Start from [floor_99.json](example-scene/floor_99.json). Use a stable dungeon ID, distinct from the unique instance ID for one run. Use short lowercase IDs with digits, hyphens and underscores. All coordinates are absolute in the active dimension. For clones at different offsets, supply the correct world coordinates for that instance.

| Field | Effect |
|---|---|
| `ambience.global` | Default post effect, or omit for vanilla lighting and color |
| `ambience.transitionTicks` | Time to transition to the default, 0–200 ticks |
| `ambience.zones[]` | Each entry has `id`, `shader`, `from`, `to`, optional `priority` and `transitionTicks` |
| `holograms[]` | Each has `id`, `model`, `position`, optional `scale` and `rotation` in XYZ degrees |
| `delayTicks`, `durationTicks` | Optional on zones and holograms. Defaults are immediate and persistent. Times are counted from sync or replacement, including time spent outside the zone. |

A global-only dungeon can use `{"id":"crimson","ambience":{"global":"red"}}`. A zones-only dungeon omits `global`. Higher priority wins in overlaps. Equal priority uses the alphabetically first ID. There is one selected Neuron effect at a time. A transition fades through a dimmed frame and swaps effects midway. Use 40 ticks for about two seconds at 20 ticks per second.

The packer merges both directories below into `assets/projectcardinal/`. Give each file a unique path and lowercase name. The example uses built-in Minecraft post programs and texture references. The model is an original block-style beacon. Supply any custom program files and model dependencies your own effects need.

```text
example-scene/
  floor_99.json
  Shaders/
    post_effect/{dusk,red,ice}.json
  Resources/
    items/xyz.json
    models/item/xyz.json
```

Neuron uses Minecraft post-effect JSON and item model definitions. A raw `.model` file or an Iris shader pack cannot be selected as an effect. Include every possible encounter variant in the pack before referencing it. For new assets, apply the updated pack first and resync after success.

## Hook into Paper

1. Register the outgoing channel `projectcardinal:scene_v2` at plugin startup. Confirm the connected client supports it. Keep all Brain secrets on the node.
2. Claim the authenticated player or consume the transfer token. Complete link v2 and require an allowed inventory decision. Keep the original 33-byte challenge with this connection.
3. Offer the pack. Wait for the correct pack's successful load and the destination level to become active. Use the real dimension key reported to the client. This can differ from the Paper world folder name.
4. Create one `DungeonScenes` per player link. Keep it in the connection context. Queue `enter` on level readiness. Queue changes for each participant from server-side encounter events. Replay current boss-phase overrides after sync for late joiners.
5. Queue `leave` before exiting in the same level. Close and discard the sender on disconnect, transfer or reconfiguration. Drop late completions. After a new link, create a fresh sender. A world replacement needs another sync even when the link survives.

The following example assumes your plugin provides the scheduler, signed JSON HTTP transport and a connection-identity check. Copy [DungeonScenes.java](bridge/DungeonScenes.java) into the server plugin under `org.projectcardinal.bridge`. The HTTP transport must return a failed stage on non-2xx responses. Preserve explicit JSON null for clearing a global effect.

```java
var scenes = new DungeonScenes(player.getUniqueId(), challenge,
    (route, body) -> signedHttp.post(route, body, DungeonScenes.Response.class),
    task -> plugin.getServer().getScheduler().runTask(plugin, task),
    (channel, payload) -> {
        if (!player.isOnline() || !session.isCurrent(player)
                || !player.getListeningPluginChannels().contains(channel)) return false;
        player.sendPluginMessage(plugin, channel, payload);
        return true;
    });

// When the level and pack are ready
scenes.enter("floor_99", runId, dimensionKey).whenComplete(session::onSceneDelivery);

// During the boss phase
scenes.ambience(runId, "boss_room", "ice", 40).whenComplete(session::onSceneDelivery);

// On same-level exit
scenes.leave(runId).whenComplete(session::onSceneDelivery);
```

Keep the game thread nonblocking. The adapter queues HTTP requests and schedules plugin messages in order. `onSceneDelivery` is your completion callback, which should record failures and schedule a new sync if the same link is still active. A stale link requires a fresh handshake. A failed delivery leaves the sender requiring a sync.

## Node integration and actions

The [reference client](../Cardinal/client.js) implements signed HTTP and ordered delivery for JavaScript nodes. The callback must send raw bytes on that specific player's connection and reject stale sessions.

```js
const send = cardinal.sceneSender(uuid, challenge, sendPluginMessage);
const instanceId = 'run_1';
await send({ action: 'SYNC_SCENE', dungeonId: 'floor_99', instanceId, dimension: 'minecraft:overworld' });
await send({ action: 'UPDATE_AMBIENCE', instanceId, zone: 'boss_room', shader: 'ice', transitionTicks: 40 });
await send({ action: 'UPDATE_HOLOGRAM', instanceId, entry: {
  id: 'beacon', model: 'xyz', position: [402, 6, 300], scale: 3, rotation: [0, 90, 0]
} });
await send({ action: 'CLEAR_SCENE', instanceId });
send.close(); // On transfer, reconfiguration or disconnect
```

Each command includes the current `instanceId`. Scene changes are per player. Send changes to the whole party for shared ambience. A live edit never changes another run or the persistent template.

| Action | Additional fields |
|---|---|
| `SYNC_SCENE` | `dungeonId`, `dimension` |
| `SET_GLOBAL_AMBIENCE` | `shader` or explicit null, optional `transitionTicks` |
| `UPDATE_AMBIENCE` | `zone`, `shader`, optional `transitionTicks`. Keeps the existing area, priority and timer. |
| `ADD_ZONE`, `UPDATE_ZONE` | Complete zone in `entry`. Update restarts the entry's timer. |
| `SPAWN_HOLOGRAM`, `UPDATE_HOLOGRAM` | Complete hologram in `entry`. Update restarts its timer. |
| `REMOVE_ZONE`, `REMOVE_HOLOGRAM` | `id` of a registered object of that type |
| `CLEAR_SCENE` | None. Send a new sync before further edits. |

## Staging checklist

- Enter the sample level near `400 5 300`. Confirm the bright `xyz` beacon and red tint. Walk to `410 5 300` for the higher-priority ice zone. At `420 5 300` only dusk should remain.
- Return to `400 5 300`. Send the ice update. The beacon should stay put and the transition should finish in 40 ticks. Repeat with Distortion Effects at zero for an immediate change.
- Move more than 128 blocks from the beacon and return. The client should remove and recreate its local display. No server entity is spawned.
- Test overlapping zones, missing assets, a late party member, concurrent instances, a failed pack, a dropped page followed by resync, death, exit and backend transfer. Check that no effect or model leaks to a different level.
- Use the [acceptance checks](../ClientMod/HANDOFF.md#acceptance-checks-before-rollout) for link, mod and pack handling. No reward, access check, collision or game rule may depend on the visuals.
