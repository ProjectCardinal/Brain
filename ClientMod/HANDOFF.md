# Neuron 26.4 integration handoff

## Cartography

Back up the SQLite file, deploy Brain with migration 9, update Paper, then install matching Neuron. Preserve the database across deployments. The physical paper carries a receipt referencing that database. Avoid rolling back the database independently of world inventories. The [wire contract](../PROTOCOL_SPEC.md#field-atlas-v1) is additive.

1. In each bridge config set `maps` to a list of `{world: world, floor: 1, scope: floor}` entries. Use real Bukkit world names, one page per world. The shipped names are examples. Configure existing installations explicitly. Instances of the same floor and scope share geography. Unmapped worlds do not record visits. Locate falls back to the floor 1 overview there.
2. Brain reads the 100 official town, quest and labyrinth entrance layouts. Add server-authored danger areas, interiors and level-gated details to [map-sites.json](../Cardinal/map-sites.json), then restart Brain. [Test examples](floor-test/atlas-sites.json) show all scopes. No example encounter is enabled on live floors. Give each point a unique stable id per page, type, name (≤48), x and z. Optional detail (≤80) replaces the coordinate line. Optional level gates that line. Include at most 48 points counting built-ins. Bounds are half-open block rectangles. Overview maps use the manifest border. Interior defaults are 1024 blocks for labyrinths and 128 for arenas centered on zero. Set bounds before exploring. Moving bounds or reusing IDs invalidates surveyed positions and requires migrating saved surveys and editions.
3. Walk through a mapped world. Paper samples changed positions every three seconds. Opening a local page also samples the player. Each sample uncovers the surrounding nine tiles and records sites in the occupied tile. Open E → World → Maps. Browse with floor arrows and scope buttons. Hover a site for details. Grey means unexplored. Red houses mark towns, blue diamonds quests, white gates labyrinth entrances, yellow triangles dangerous areas and green flags strategy pins.
4. Make chart prints an immutable partial or complete snapshot of personal exploration. Give the paper to a player, who right-clicks it once. Their atlas retains existing progress and adds this chart on its own page, even if the recipient is elsewhere. Personal progress stays with the author. A full inventory leaves delivery pending until the atlas is opened with room. Ordinary item loss after delivery is possible. Don't use chart paper as a crafting ingredient.
5. Each original containing newly surveyed terrain or a new personal sighting grants one level, starting at 1 and capped at 100. Imported knowledge is visible but excluded from new originals. Prev and Next select previously issued or claimed editions. From 30 copy personal editions, from 50 copy any claimed edition. Copies keep authorship, cost no configured material and never grant XP. At 71 cycle Add pin to choose a tactical flag and click a personally surveyed tile. Repeat the same flag on that tile to remove it. Right-click exits placement. Up to 16 personal pins and 32 merged pins are retained per page. Revised pins alone can be printed without leveling.
6. At 100 hold Study for 30 continuous seconds on a known page. It charts terrain, towns, quests and labyrinth gates. Boss, enemy and spawn points require field sightings or a traded survey. Learned dangers stay visible.

Run `node --test Cardinal/test/cartography.test.js Cardinal/test/modernization.test.js` from Brain and build both Gradle projects. With the sibling Neuron jar built, launch `../Neuron/gradlew -p ClientMod/floor-test runClient -PatlasDemo`. This isolated Fabric world simulates a survey route and prior publications, uses live authenticated Brain responses, and exercises the publish and study controls. It does not simulate Bukkit inventory mechanics. On a dedicated server verify an actual drop, pickup, right-click, full inventory retry and cross-node transfer before rollout.

## Shipping a city or boss introduction

Deploy Brain, Paper and Neuron together. Back up SQLite before schema 8 adds `cinematic_views`. Earlier clients can reject longer shots or ignore mandatory playback. The new [default client profile](README.md#build-and-install) installs performance mods through the launcher. Server content remains stage data and approved resource packs.

Start with [citadel](../SAODungeonServer/encounter.js) or author a stage like this one. Replace the coordinates and world before use. The last key below ends at 90 seconds.

```json
{
  "world": "minecraft:overworld",
  "cinematic": {"id":"capital_west_v1","skip":"after_first","protect":true},
  "camera": [
    {"tick":0,"at":[386,24,278],"yaw":-39,"pitch":22,"line":"The Citadel"},
    {"tick":900,"at":[410,13,290],"yaw":0,"pitch":12},
    {"tick":1800,"at":[410,6,302],"yaw":0,"pitch":-16}
  ]
}
```

On the game thread use `bridge.present(player, definition)` or `bridge.presentTogether(party, definition)` with a Gson JsonObject. For automatic entry use the Paper stage.json setting. Use distinct versioned IDs across floors. Brain resolves [skip policy](../PROTOCOL_SPEC.md) per player. Paper records a first viewing after its timer expires on the same active revision. This tracks server time, not proof that a client rendered every frame. A direct HTTP game node must call `cinematic-end` itself.

Paper preloads existing chunks along the path and waits up to 100 ticks for them to be sent to all participants. Keep the route inside every viewer's full render distance. Split routes traversing more than 128 chunks. Distant LODs are scenery and cannot serve as full camera chunks. A preflight failure drops the camera while retaining the rest of the stage. Successful groups start on one world clock with a ten-tick lead. For protected mandatory shots the bridge blocks damage, movement, interaction, building and stage input from dispatch through the final tick. Replacement, world change, death or disconnect cancels protection. End an interrupted sequence by publishing the ordinary stage again. Use a game plugin to coordinate boss AI, rewards and combat timing.

The integrated Minecraft test covers one scheduled flyover. Before a public rollout, check two Paper clients with different viewing histories, low render distance, interruption and reconnect. Compare the start tick on both clients and verify damage resumes after cancellation.

Read [Wardrobe, equipment, installations and finishers](WARDROBE.md) for the presentation update, operating limits and deployment instructions.

Read [client boundaries](CLIENT_BOUNDARIES.md) for the current content workflow, server-defined skill icons, optional XP and trigger cues, and decisions still needed for streamed player animations. Configure appearance on Brain and put the corresponding textures in the server pack. Update both components together to see the new presentation. The existing bridge carries the optional fields without another channel.

The Kotlin/JVM client, Java mixins and tests live in [ProjectCardinal/Neuron](https://github.com/ProjectCardinal/Neuron/pull/1). Brain maintains this handoff, the [installation guide](README.md), the [menu audit](MENU_AUDIT.md) and the [protocol notes](../PROTOCOL_SPEC.md).

The Kotlin migration preserves the Fabric mod ID, link v2, inventory v1, both scene channels and the local directory and theme files. Stage, weapon mastery and live status use separate play channels. See [Floor 99](FLOOR_99.md) for the bridge, HUD, controls, demo and test limits. See the [client source guide](README.md#working-on-the-client) for the new file locations.

## Client presentation

Use a Minecraft post-effect in the server resource pack for essential dungeon color or visibility cues. Neuron applies the verified server's selected effects last in the world post-processing list, above an Iris-rendered scene. A personal pack may implement its own sky, fog and lighting. Those earlier world features do not have the same precedence guarantee. Keep important information in the HUD or a final effect. Test the profile with and without a personal pack and use the [Floor 99 test](FLOOR_99.md) for regression checks. Server distribution does not require Iris shaderpacks or a new network message.

The [cartridge gallery](neuron-cartridges.png) and [settings preview](proof/settings.png) use local artwork. The client reads the selected entry’s existing Minecraft status description and icon. The fallback cover follows list position and can change when another entry is removed. Cover art conveys no trust information. This UI revision requires no new packets, resource packs, server configuration or saved-directory migration.

## What runs where

| Component | Responsibility | Status |
| --- | --- | --- |
| Fabric | Menu, local directory, challenge, proof verification and pack policy | Implemented |
| Private Brain | Check the owning node, sign the challenge, evaluate one inventory per link, audit decisions | Enabled on signed production hosts |
| Dungeon scenes | Persist templates, issue per-link snapshots and edits | [Cardinal/scenes.js](../Cardinal/scenes.js) and [operator guide](../SAODungeonServer/SCENES.md) |
| Game node helpers | Collect mod frames, send legacy snapshots or queue scene v2 | [v1 encoder](../Cardinal/neuron.js) and [Node adapter](../Cardinal/client.js) |
| Paper bridge | Tie the channel to the authenticated Minecraft connection, claim and release sessions, offer packs | [Paper plugin](../SAODungeonServer/paper) built and HTTP adapter tested. Live Paper configuration still needs staging |
| Velocity | Forward configuration traffic on the same authenticated connection | Requires integration testing |

The link verifies continuity with a network the player approved. It grants no roles or gameplay permissions. A modified client can bypass its own menus. The server must still enforce every permission and never accept client-supplied identity. Keep Brain private. Never share a node secret, signing key or private service URL with Neuron.

## Operator setup

Use the [HTTP v2 contract](../PROTOCOL_SPEC.md#server-authentication-v2) for every server request, including the examples below. The examples show bodies only. Include the signed lease header on session-bound operations. For the new bridge, Character offers server-backed profile and status reads after a successful link. Client requests cannot supply a player ID or role.

1. Configure separate identities per the [migration guide](../MIGRATION_PLAN.md). Use `CARDINAL_NODE_SECRETS` on Brain and only the assigned `CARDINAL_NODE_SECRET` on each Paper backend. Disable `DEV` and `DEVENV`. Start Brain. Signed production hosts generate `cardinal.neuron.pem` next to the SQLite database on first use and reuse it across restarts. Default location is `data/cardinal.neuron.pem`. Unsigned and development hosts do not generate or serve identities. Set `NEURON_ENABLED=false` to disable the service.
2. Back up the identity privately with persistent server storage. Restrict access to the Brain service account, including Windows file permissions. A missing default file will generate a new identity. For a managed deployment, set `NEURON_KEY_FILE` to an existing Ed25519 private PEM. Startup rejects missing explicit files and corrupted keys. The optional `node scripts/neuron-key.js /private/path/cardinal.neuron.pem` command provisions a managed file. Never distribute the private file to clients, Paper nodes or proxies.
3. Give players the public address. They can compare the network ID in the first-use dialog with the beginning of the fingerprint in Brain's startup log. Each independent host has its own identity. No central registration is required.
4. Use one stable public proxy address and the same Brain service for every backend on a network. The forwarding proxy must authenticate the profile. A single direct server can use its own online-mode profile and the same bridge flow. Backend transfers use the [durable lease reservation](../PROTOCOL_SPEC.md#handover-semantics). Do not send an external Minecraft transfer packet.
5. Build and configure [CardinalBridge](FLOOR_99.md#run-a-paper-node). Verify configuration messages pass through Velocity before public deployment.

## One player, one character

The signed-in Minecraft UUID owns one persistent character on a Brain network. All weapon lines share the player's existing inventory, status and currency. The existing SQLite player_skills table stores independent level and XP records for iron_sword_basics, archery_basics and claymore_basics. Untouched lines display zero. Existing saves require no schema migration. The old role picker never saved separate characters.

The [Paper bridge](../SAODungeonServer/paper) listens for uncancelled positive damage against hostile mobs. A direct sword attack counts toward Sword. A sword or custom melee item with the persistent data string `projectcardinal:weapon` set to `claymore` counts toward Claymore. A bow or crossbow arrow counts toward Archery using its firing weapon, even if the shooter has switched items. Item display names have no effect. The bridge counts at most one hit per player every ten ticks across all weapons. It never accepts training claims from the client.

The starting balance is 10 XP per qualifying hit, 100 XP per level and a limit of 1000 levels per weapon. Adjust the constants and thresholds in [skills.js](../Cardinal/skills.js) together with the [wire contract](../PROTOCOL_SPEC.md#weapon-mastery-v2) if you change the scale. Non-unique nodes unlock automatically when the weapon level and prerequisites are satisfied. Dual Blades keeps its separate unique award rule. Implement each active ability in gameplay code and check the persisted skill before executing it.

## Connected skill maps and hidden uniques

The General map opens first. [General definitions](../Cardinal/general.js) describe six branches with ten nodes each. Every player receives one point and earns another every 15 combined weapon levels. The maximum lifetime budget is 60. Each node costs one point and each parent must be learned. Count existing weapon levels on first login. An owned node is a permanent player_skills row with ID `general_<track>_<slot>`, level 1 and XP 0. Keep slot IDs stable across releases. Points are derived from weapon levels minus purchased slots, so no migration or per-class save is needed.

| Attribute | Paper bonus per node |
| --- | --- |
| Strength | +0.25 attack damage |
| Agility | +1% movement speed |
| Vitality | +1 max health |
| Dexterity | +2% attack speed |
| Defence | +1 armour |
| Stability | +0.02 knockback resistance |

Deploy Brain, the Paper bridge and Neuron together for the [General purchase protocol](../PROTOCOL_SPEC.md#general-attributes). The bridge applies one transient modifier per attribute on the main thread and refreshes on respawn. Repeated frames replace the same modifier. Custom game nodes must enforce equivalent bonuses themselves. For custom HP, include Vitality in the server's max HP before sending status. Check actual attribute values on Paper before production deployment.

[Weapon definitions](../Cardinal/skills.js) still control the same player's Sword, Archery and Claymore progress. Neuron places every node to the right of its last parent. For instance, Light Blade requires Horizontal Arc and Footwork at Sword level 520. Discovered uniques sit apart with no prerequisite links. See the [fork and merge example](../PROTOCOL_SPEC.md#weapon-mastery-v2). The weapon effects described below are designs for game-node handlers. A visible skill never authorizes combat actions.

For a local test without Minecraft run `node --test Cardinal/test/skill-map.test.js Cardinal/test/stage.test.js` from Brain. This exercises actual signed HTTP requests and an in-memory SQLite database. The [Floor 99 walkthrough](FLOOR_99.md) exercises the rendered graphs.

### Operator spoilers

There is one holder per unique skill per Brain network. Each is a separate award. Except for Dual Blades, the first eligible player to land the qualifying hit wins and keeps it while offline, across transfers and restarts. Deleting that player frees the award for a future qualifying hit. There is no class choice or limit of one unique per character. Only earned uniques appear in that player's packet. Brain omits their mastery thresholds, prerequisites and discovery conditions even for the holder. The ordinary tree endpoint omits them. The rules are visible to readers of this repository.

| Weapon | Hidden skill and ID | Brain's discovery rule | Intended gameplay effect |
| --- | --- | --- | --- |
| Sword | Dual Blades · `dual_blades` | Existing fastest rolling median with at least five reaction samples by default. Reassigned when the winner changes. | Alternate two light swords in a continuous combo. |
| Sword | Last Light · `last_light` | Sword 800 and Crescent. Hit with at most 4 HP remaining. | A desperate strike briefly protects the wielder. |
| Sword | Needle Rain · `needle_rain` | Sword 900 and Wind Step, plus Archery 600. Land a sword hit. | Leave a fan of spectral blades along a dash. |
| Archery | Horizon Pin · `horizon_pin` | Archery 700 and Long Sight. Be at least 48 blocks from the arrow at impact. | Pin a distant target along the arrow path. |
| Archery | Orbit Quiver · `orbit_quiver` | Archery 820 and Volley, plus Sword 550. Land an arrow hit. | Catch hostile arrows and return them in a volley. |
| Archery | Eclipse Arrow · `eclipse_arrow` | Archery 1000 and Starfall. Land an arrow hit. | Concentrate the volley into a single shot that darkens the impact area. |
| Claymore | Sky Anvil · `sky_anvil` | Claymore 760 and Tremor. Land a claymore hit with at least four blocks of accumulated fall distance. | Stun enemies around the landing point. |
| Claymore | Mirror Keep · `mirror_keep` | Claymore 880 and Rampart, plus Archery 500. Land a claymore hit. | Reflect the first projectile crossing the guard line. |
| Claymore | World Anchor · `world_anchor` | Claymore 1000 and Mountain Fall. Land a claymore hit. | Plant the weapon to keep nearby allies from being moved. |

Paper derives the three special hit conditions from combat events. Brain checks mastery and prerequisites after awarding hit XP. The reaction winner depends on the existing signed reaction sample route. After that winner changes, call `refreshMastery(player)` on both affected online players or wait for their next training snapshot. Recheck ownership at execution time. This implementation assumes the network runs one authoritative Brain process with all players hydrated.

## In-world status

[Status v1](../PROTOCOL_SPEC.md#status-v1) is independent of Stage and weapon mastery. Use `CardinalBridge.vitals(player, definition)` to send an updated full status on join, level changes and health or party changes. The normal Minecraft health, level, world time, players, NPCs and hostile mobs work without a custom snapshot. Supply RPG stats, party membership, custom NPCs and criminal reputation from the relevant game plugin. The bridge does not guess criminal status from combat. Send the remaining stun duration as stunTicks only while a stun is active. Omit it or send zero on recovery. The lightning badge is visual and clears automatically when the duration runs out. Gameplay enforcement remains on the node.

## Wire contract

Use the [public protocol specification](../PROTOCOL_SPEC.md) for byte layouts, feature flags, identity checks, timeouts and scene formats. Brain only accepts signed private requests from game nodes. Use [the existing signed headers](../Cardinal/auth.js) over the exact request body. The [reference client](../Cardinal/client.js) handles the signing.

1. Fetch `await cardinal.neuronIdentity()` on the game node. This uses signed `GET /internal/neuron/identity` with an empty body. The HTTP result contains `protocol`, `version`, `features`, `publicKey` (Base64 SPKI), `fingerprint` and `statusVersion`. The helper also builds a binary `hello`. Set the Minecraft list-ping version name to `statusVersion` and preserve the game's numeric protocol. Refresh cached identity metadata on operator rotation.
2. Derive the UUID and username from the authenticated profile. Send those two fields to POST /internal/neuron/admit. Brain creates new profiles on main, consumes prepared transfers on arrival and returns a connection lease. Use prepare and release with this lease. Do not mix legacy join/quit routes with bridge sessions. Stop on ownership conflict.
3. Send `identity.hello` as the complete `projectcardinal:link` body during configuration. Allow time for first-use consent before expecting the challenge. Never request approval yourself on a floor change. On reconfiguration repeat the exchange with the same network identity and a fresh challenge.
4. Require a 33-byte challenge beginning with byte 2. Send it to `await cardinal.neuronLink(uuid, challenge)` and return the resulting 65-byte proof unchanged to the same player. The adapter uses signed `POST /internal/neuron/link` with a body like the following.

```json
{"data":{"uuid":"12345678-1234-1234-1234-123456789abc","nonce":"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f","protocol":2,"version":"26.4"}}
```

5. The HTTP response contains a Base64 signature. The adapter decodes it and prefixes byte 2. A `neuron.link_issued` event records issuance. Treat authorization separately. Handle 400 for invalid fields, 403 for bad authentication or node, 404 for unknown player, 409 for ownership mismatch and 503 when disabled. Fail closed on errors and discard late results. Never forward Brain diagnostics to the client.
6. Collect the report and enforce the policy below before ending configuration. Only then offer packs, preferably in play. Neuron automatically accepts valid offers on approved networks. Require successful pack status before sending scenes. Release sessions on failure or disconnect only if that connection still owns them.

## Mod inventory and scene messages

These channels describe the client in [Neuron PR #1](https://github.com/ProjectCardinal/Neuron/pull/1). The Paper bridge must implement both sides of its connection lifecycle. Brain returns a policy decision. The game node must enforce that decision and send scene packets.

**Configuration, client to server** — After proof, collect `projectcardinal:mods` frames per connection. Each starts with version byte 1, a zero-based unsigned 16-bit frame index and an unsigned 16-bit frame count, both big-endian. The remaining bytes are a UTF-8 JSON array of objects containing `id`, `name` and `version`. Expect up to 16 entries per frame and 2,048 total. Reject inconsistent, missing or duplicate frames and reset on reconfiguration. Treat this report as client-supplied information. Enforce gameplay rules on the server.

### Applying the mod policy

Fabric lists Neuron's bundled Kotlin runtime as `org_jetbrains_kotlin_kotlin-stdlib` (2.4.20 in this build). If you maintain an explicit list of allowed mods, include that entry when reviewing the new inventory. Fabric may select a compatible newer runtime when another mod provides one.

Set the optional `NEURON_BLOCKED_MODS` environment variable on Brain to comma-separated Fabric IDs, for example `example_mod,another_mod`. Restart Brain after changes. An empty list still requires the report to include `neuron`. Notify players before connecting that the server receives their installed mod IDs, names and versions.

The default 26.4 client bundles [No Chat Restrictions](README.md#bundled-client-mod) under Fabric ID `nochatrestrictions`. Blocking that ID rejects stock clients even when players disable its behavior in the config. Enforce your server's access and chat policies on the server. Opening Cartridges now skips the vanilla multiplayer notice. The first-use network approval and link protocol are unchanged.

Create one receiver per connection and configuration. Keep the authenticated UUID and original 33-byte challenge from the link exchange. The following Node example illustrates the calls the Paper bridge must make.

```js
const { modReceiver, scenePacket } = require('./Cardinal/neuron');
const receive = modReceiver();

async function onModFrame(frame) {
  const mods = receive(frame);
  if (mods === null) return; // Wait for the remaining frames.
  const decision = await cardinal.neuronMods(uuid, challenge, mods);
  if (!decision.allowed) throw new Error('Mod policy denied this connection');
  return decision;
}
```

The adapter sends a signed `POST /internal/neuron/mods` with `{ data: { uuid, nonce, mods } }`. The nonce is the lowercase hex challenge without its version byte. The same node must still own the session. Submit the complete inventory within 15 seconds of proof issuance, subject to the HTTP body limit of 1 MiB. Each matching submission consumes the pending report, even if invalid. A new link supersedes the old one. Transfer, quit and player deletion invalidate a pending report.

Hold configuration until an explicit `allowed: true` arrives. Reject timeouts, exceptions, malformed reports, denied results and stale responses. A successful HTTP response includes `allowed` and an array of `blocked` IDs. An empty blocked list can still mean the required Neuron ID is missing. Brain records the count, decision and blocked IDs in `neuron.mods_checked`. It does not persist the full inventory in that audit entry.

### Sending a scene

Use the [dungeon setup and integration guide](../SAODungeonServer/SCENES.md) for the sample pack, registration command, Java and Node adapters, action table and staging checks. The [public scene v2 specification](../PROTOCOL_SPEC.md#scene-v2) describes the independent binary implementation.

**Private Brain HTTP** — Both endpoints require normal signed calls from the main or dungeon node. Wrap the following bodies in the usual `data` envelope.

| Endpoint | Request body | Response |
|---|---|---|
| `POST /internal/neuron/scenes/register` | [Full dungeon definition](../SAODungeonServer/example-scene/floor_99.json) | `{id, entries}`. Upserts the template in SQLite schema 4. Requires an enabled network identity. |
| `POST /internal/neuron/scene` | `{uuid, nonce, command}` from the current approved v2 link | `{channel, frames}` with an ordered array of Base64 payloads. Decode each frame once before sending. |

Use the original link challenge's 32 nonce bytes as lowercase hex, excluding the version. The server verifies the owning node, UUID and current nonce. An accepted v2 mod inventory opens a fresh stream. The latest link, new claim, transfer consumption, quit or deletion invalidates old state. Live edits are session-local. Brain restart requires linking again. A bad command returns 400, an unknown template returns 404 and a stale stream returns 409.

**Delivery** — Only send after the destination level and pack are ready. Serialize operations per player. Start with `SYNC_SCENE`, then issue deltas. A sync may span 128 frames and 4,096 entries. The client activates the replacement only after the last page. A failed delivery requires a new sync and replay of current encounter effects. The adapter's completion indicates that the node dispatched the packets. It does not confirm client rendering. Clear on a same-world exit and discard the connection's queue on transfer. Keep the private HTTP route, credentials and player nonce off the play channel.

### Legacy scene v1

**Play, server to client** — Send `projectcardinal:scene` after the pack applies. Each message replaces the previous snapshot. Use an empty snapshot to clear it. The packet limit is 8,192 bytes and 32 entries. All integers and floats are big-endian.

| Field | Encoding |
| --- | --- |
| Header | Version byte 1 and one unsigned byte for entry count |
| Entry prefix | Type byte, dimension and asset, then signed 32-bit delay and duration in client ticks |
| Strings | One unsigned byte length followed by ASCII. Use a namespaced dimension and a short lowercase asset ID with letters, digits, underscores or hyphens. |
| Type 1, zone | Minimum and maximum XYZ corners, each three 64-bit doubles. Minimum inclusive and maximum exclusive. First active matching zone wins. |
| Type 2, model | XYZ as three 64-bit doubles, then 32-bit float scale from 0.125 to 32. Displays within 128 blocks. |

Delay starts at the first client tick after receipt. Delay can be zero and duration must be positive. Both are capped at 1,728,000 ticks. Send a new snapshot after a level change. The client clears visuals on disconnect or reconfiguration.

For example, use a type 1 zone around floor 99 with asset `hellish` and a type 2 model at `700 42 300` with asset `aincrad`. Supply `assets/projectcardinal/post_effect/hellish.json` and `assets/projectcardinal/items/aincrad.json` with their dependencies in the applied pack. These are illustrative names. The [working example](../SAODungeonServer/example-scene) uses `dusk`, `red`, `ice` and `xyz`. Scene packets select pack assets by ID and carry no shader source.

The following example uses a sample dimension ID. Substitute the actual level key. Send the returned buffer as the custom payload body on the game connection. Use `scenePacket([])` to clear the scene early.

```js
const dimension = 'projectcardinal:floor_99';
const bytes = scenePacket([
  { type: 'zone', dimension, asset: 'hellish', min: [680, 0, 280], max: [720, 128, 320],
    delayTicks: 20, durationTicks: 1200 },
  { type: 'model', dimension, asset: 'aincrad', position: [700, 42, 300],
    scale: 2, durationTicks: 1200 }
]);
```

## Acceptance checks before rollout

- Run `npm ci` and `npm test` from the root, then [build and test the mod](README.md). Test the [v2 dungeon example](../SAODungeonServer/SCENES.md#staging-checklist) with the deployed bridge.
- Check a fresh profile, reduced motion, keyboard skip, Settings and back, direct Cartridges entry, empty directory, a valid entry, first-use cancellation, identity changes, forgotten trust and Quick Play.
- On a staging proxy verify that a missing, late, wrong-key or replayed proof prevents play. Check automatic pack application, hash mismatch, an early pack offer, inventory frame ordering, zone boundaries and model cleanup.
- Confirm an audited main link, durable reservation commit and a fresh dungeon proof, then quit and reconnect. Verify one approval across all phases and no stale session lock. A different identity must be blocked.
