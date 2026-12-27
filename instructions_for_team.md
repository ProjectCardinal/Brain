# ProjectCardinal — Team Implementation & World Design Guide

**Repository:** https://github.com/ProjectCardinal/Brain  
**Target branch for this document:** \`historical-profiling\`  
**Document status:** Research and architecture guidance; proposals are not implementation approvals.  
**Last reviewed:** 2026-12-23  
**Project status:** Research & Architecture. Full-scale Minecraft world/content development is planned after March 2027; that date is a target, not an automatic phase change.

> ProjectCardinal is an independent fan project inspired by Sword Art Online. It is not affiliated with, endorsed by, or licensed by the Sword Art Online rights holders. Canon references below are for research and attribution; original additions must remain labelled as ProjectCardinal content.

---

## 1. How to read this document

This is a technical guide for the team. It is deliberately specific about the intended architecture, but it does not claim that proposed integrations already exist.

Status labels:

- **Verified in this branch:** present in the repository at the time this document was written.
- **Planned:** present in project plans or intended architecture, but not implemented.
- **Proposed:** a recommended design awaiting owner/team approval.
- **Experimental:** suitable for a limited test, not production.
- **Unverified:** exact version support, plugin behaviour, or compatibility has not been demonstrated.

Do not silently convert a proposal into a requirement or a planned feature into an implemented one. Before coding against a plugin, pin the exact Minecraft version, Paper build, Java runtime, plugin build, API artifact and dependencies. A plugin's marketing page is not a compatibility guarantee.

### Verified repository context

The current branch contains:

- Cardinal, a Node.js service using SQLite as the persistent-state authority.
- Main-server and dungeon-server architecture notes, with Velocity as the public network proxy.
- A 100-floor anchor registry at \`SAOMainServer/anchors-all-100-floors.json\`, plus the smaller active \`anchors.json\`.
- A floor-biome atlas and canon/source notes under \`references/\`.
- A planned Paper bridge for Cardinal HTTP communication and Mythic hooks.
- A documented plan to stamp schematic landmarks and blend surrounding terrain.
- Historical profiling code and documentation. The profiler is not a live game-balancing engine.

The following are **not verified as implemented** by the current Brain source: the Paper bridge plugin, MythicMobs runtime integration, MythicCrucible runtime integration, MythicDungeons runtime integration, automatic anchor schematic placement, terrain blending, and a completed 100-floor world-generation pipeline. The TODOs in \`PLAN_AND_TODOS.md\` explicitly leave these as work.

The root README contains an older test-count statement. Use the latest successful CI run, not that stale text, when reporting test status.

---

## 2. Intended server architecture and ownership

The four-part design separates public connectivity, world simulation, instanced content and persistent state.

| Component | Intended responsibility | Must not become |
|---|---|---|
| **Velocity** | Public player entry point and routing between Paper nodes | A persistent-state database or trusted gameplay authority |
| **SAOMainServer (Paper)** | Persistent floor worlds, NPCs, towns, exploration, quests, normal gameplay and event reporting | The owner of authoritative currency, inventory or progression |
| **SAODungeonServer (Paper)** | Temporary/private dungeon and boss instances, encounter simulation and completion reporting | A second independent player database |
| **Cardinal / Brain (Node.js + SQLite)** | Authoritative player state, inventory, currency, skills/progression, sessions, transfer tokens, durable audit and profiling data | A public endpoint or a Minecraft client API |
| **Neuron (Fabric client, optional)** | HUD/interface and server-authorized input/display | A direct Cardinal client or a source of trusted player state |

The architecture is already described in the root README and server READMEs. Treat the resource allocations and port numbers there as planning values until load testing validates them.

### Authority flow

1. A player connects through Velocity.
2. The connected Paper node owns the live Minecraft session and validates in-world actions.
3. When a persistent operation is required, the Paper bridge sends an authenticated request to private Cardinal.
4. Cardinal validates the source, player ownership/session, request shape, idempotency and applicable business rules; it commits persistent changes to SQLite.
5. Paper applies the approved result to the live game and reports validated events.
6. Dungeon completion is submitted once per run using a stable idempotency key. Cardinal must never award a reward twice because of a retry or reconnect.

**Never let a client decide its own currency, inventory, progression, role, permissions, dungeon rewards or transfer destination.** Neuron is presentation/input only. Cardinal should remain private and must never be listed as a Velocity backend.

### Dungeon visuals and Neuron

The [scene v2 guide](SAODungeonServer/SCENES.md) covers the implemented Brain registry, pack builder and game-node adapters. World authors supply one JSON template plus effect and model assets. Game-node developers bind each run to its actual dimension and send a sync after the destination pack loads. Encounter code sends targeted updates to each participant, including current phase overrides to late joiners. Always clear or close the stream on exit. Read the [integration handoff](ClientMod/HANDOFF.md#sending-a-scene) and [wire specification](ClientMod/protocol-spec.md#scene-v2) before integrating. Paper and Velocity still need live staging verification.

### Paper bridge boundary

The bridge belongs on the Paper side, not in the Fabric client and not inside the Node.js process. It is the adapter between Bukkit/Paper events and Cardinal's authenticated HTTP contract.

Responsibilities:

- Build a typed internal event/request model; do not forward arbitrary client JSON.
- Attach the configured source-node identity.
- Sign requests using the exact HMAC protocol implemented by the current Brain client.
- Use stable event IDs and idempotency keys for retryable operations.
- Make HTTP calls asynchronously; do not block the Minecraft main thread on network I/O.
- Marshal world/entity/inventory changes back onto the Paper main thread.
- Validate Cardinal responses before applying them.
- Apply bounded timeouts, retry only idempotent requests, use exponential backoff, and log correlation IDs without logging secrets.
- Fail closed for authority-sensitive operations when Cardinal is unavailable. Do not invent local balances or grant rewards offline.
- Expose plugin health and integration status honestly. An unavailable or unverified Mythic hook must report \`unverified\`, not \`true\`.

The Brain branch's signed request format includes the node identity in the HMAC input. External Paper nodes must use the matching signing format before they can authenticate successfully. Do not assume an old bridge client remains compatible. If nodes share one secret, node identity is still not equivalent to cryptographically unique per-node credentials; plan per-node secrets or another authenticated identity scheme before treating the header as a strong identity boundary.

---

## 3. Plugin plan — what each plugin is for

The project should use a small, intentional plugin set. Avoid installing plugins just because they are popular. Every plugin adds a version, dependency, update and security surface.

### Core server/platform components

| Component | Use | Recommendation / status |
|---|---|---|
| **Paper** | Main and dungeon server runtime; Bukkit-compatible plugin platform | Required platform choice. Pin a Minecraft/Paper build before selecting plugin versions. |
| **Velocity** | Proxy and server routing | Required network component in the intended design. Keep backend servers private/firewalled. |
| **Fabric + Neuron** | Optional custom client HUD/interface | Separate client project. It must not become authoritative. |
| **WorldEdit** | Schematic editing, clipboard operations and structure placement | Recommended for authoring and controlled placement. |
| **FastAsyncWorldEdit (FAWE)** | Large-scale WorldEdit-compatible editing workflows | Candidate for bulk schematic placement. Verify exact Paper/WorldEdit compatibility and safe use of async operations. |
| **WorldGuard** | Protect towns, quest landmarks, spawn areas and dungeon zones | Recommended protection layer. Regions should be generated from the same anchor data, not hand-entered independently. |
| **MythicMobs** | Custom mobs, mob skills, spawn rules, drops and encounter presentation | Core content tool for custom creatures and boss behaviours. Its Java API is the bridge integration point. |
| **MythicCrucible** | Custom items, furniture, custom blocks and item-driven skills | Add only when the team needs its specific item/furniture systems. Use its published API artifact for code integrations. |
| **MythicDungeons** | Scripted and instanced dungeons, triggers, functions, conditions and party flow | Candidate for SAODungeonServer. Prototype one representative instance before committing the entire dungeon pipeline. |
| **BetterModel** | Server-side Blockbench model rendering, animation, model assets and entity presentation | **Required project choice** for custom 3D entity models. Do not add ModelEngine. Pin a BetterModel release compatible with the selected Paper/Minecraft/Java matrix. |
| **Citizens** | NPC actors and town interactions | Candidate for persistent town NPCs; keep quest/progression authority in Cardinal or the Paper bridge. |
| **Skript** | Small admin/content automation | Useful for simple operational scripts, but avoid making it the long-term core integration layer. Put durable logic in a tested Java plugin. |
| **Quests** | Quest authoring, if the selected version fits the quest design | Candidate, not a required dependency. Avoid duplicating Cardinal progression state. |

### Recommended ownership by plugin

- MythicMobs owns the definition and execution of creature templates and skill scripts.
- BetterModel owns the custom visual model/animation layer for supported entities. It complements MythicMobs; it does not replace mob AI, skill logic, encounter authority or Cardinal state.
- MythicCrucible owns the definition and materialization of Crucible item/furniture content.
- MythicDungeons owns dungeon instance lifecycle and its own triggers/functions.
- The Paper bridge owns the boundary between those plugins and Cardinal.
- Cardinal owns durable player progression, currency, item records, unlocks, transfer ownership and reward idempotency.
- WorldEdit/FAWE places authored world structures; WorldGuard protects them.
- The world generator owns terrain shape and biome output. Schematic stamping must not fight the generator.

Do not let a Mythic mob YAML file become a second source of truth for player progression. A mob can announce a reward event; Cardinal decides whether the player is entitled to receive the persistent reward.

### Plugins to avoid adding without a concrete need

Do not add multiple overlapping quest, item, world-generation, economy or dungeon frameworks. Before adding a dependency, write down: the missing capability, why the current stack cannot provide it, the exact version to test, its license/cost, update cadence, performance cost, failure mode and removal path.

---

## 4. MythicMobs, MythicAPI, Crucible and Dungeons — integration plan

### 4.1 Understand the three layers

**MythicMobs configuration** is where content authors define mobs, skills, drops, targeters, conditions and spawn rules in YAML.

**MythicMobs Java API** is for a Paper plugin that needs to query/spawn Mythic mobs, inspect active mobs, listen to Mythic events, or register custom mechanics, conditions, targeters and triggers.

**The ProjectCardinal bridge plugin** is our integration layer. It should call Mythic APIs locally on the Paper server, validate the result and communicate with Cardinal through the authenticated HTTP bridge. Cardinal is a Node.js service; it does not load Bukkit classes or call Mythic Java methods directly.

### 4.2 Recommended implementation sequence

1. Create a dedicated Java Paper plugin/module for the bridge. Do not put Bukkit dependencies into the Node.js Brain project.
2. Declare the exact Paper API as a compile-only/provided dependency.
3. Add the MythicMobs API artifact from the Lumine Maven repository as compile-only/provided. The official API page currently documents \`io.lumine:Mythic-Dist\` and examples, but its example version is not a promise that the version fits our eventual server. Pin the exact artifact version matching the installed MythicMobs build.
4. Declare MythicMobs as a hard \`depend\` only if the bridge cannot start without it. If it is optional, use \`softdepend\`, check plugin availability and keep the feature disabled/unverified when absent.
5. On plugin enable, verify the dependency is enabled and initialise the Mythic adapter. Do not shade or bundle Mythic's plugin jar into our bridge.
6. Start with read-only checks: does a named mob definition exist? Can the plugin resolve a known ID? Can a test command spawn it in a controlled test world?
7. Add listeners for the events we actually need, such as mob spawn/death, and translate them into a small, versioned Cardinal event contract.
8. Add custom Mythic mechanics/conditions only when YAML alone cannot safely express the required behaviour.
9. Add automated tests for missing IDs, plugin reload, plugin disabled, invalid config, duplicate events, offline Cardinal and world unload.
10. Test the exact production plugin set on a disposable Paper instance before installing it on the real servers.

The official Mythic API guide documents \`MythicBukkit.inst().getMobManager().getMythicMob(...)\`, spawning via the resolved mob definition, and looking up active mobs by entity UUID. Treat the exact method signatures as versioned API; compile against the pinned artifact rather than copying an old snippet blindly.

### 4.3 What the API integration should look like

The bridge should expose its own narrow adapter, for example:

- \`findMobDefinition(mobId)\` — returns present, missing or unverified.
- \`spawnMob(mobId, location, levelContext)\` — validates world, region, location and requested definition before spawning.
- \`identifyActiveMob(entityUuid)\` — resolves whether an entity is a Mythic active mob and, if so, its stable mob ID.
- \`registerEncounterListeners()\` — subscribes to the required Mythic/Paper events.
- \`reportEncounter(event)\` — sends a validated event to Cardinal asynchronously.

These are **our proposed bridge method names**, not Mythic API methods.

Do not return \`true\` merely because MythicMobs is installed. A plugin-loaded check and a definition-exists check are different questions. The Brain branch's plugin checks intentionally return \`unverified\` until a real server-side registry check is integrated and tested.

### 4.4 Custom Mythic mechanics

MythicMobs supports custom mechanics, conditions and targeters through its annotation-based API. The documented pattern is:

- A mechanic is annotated with \`@MythicMechanic\`, extends \`SkillMechanic\`, and implements the appropriate dispatch interface.
- A condition is annotated with \`@MythicCondition\`, extends \`SkillCondition\`, and implements the matching entity/location/skill-metadata condition interface.
- A targeter is annotated with \`@MythicTargeter\` and implements the relevant selector interface.
- A \`CustomComponentRegistry\` scans the package containing the components.
- Custom triggers are represented by a \`SkillTrigger\`, registered at plugin enable, then dispatched through Mythic's event bus.

Build custom components in the bridge plugin only when there is a real need. Keep them small and parameter-validated. A mechanic should not accept arbitrary class names, raw SQL, unrestricted commands, file paths or arbitrary HTTP URLs from YAML.

Good Cardinal-specific examples might include a narrowly-scoped mechanic to request a server-validated quest-state check, or a condition that checks a safe Paper-side encounter flag. The mechanic must not trust a client-supplied player UUID or decide persistent rewards itself.

### 4.5 MythicCrucible API

Crucible is not just a YAML item library; it has a published integration API. The current official documentation says to depend on **\`MythicCrucible-API\` only**, not \`MythicCrucible-Dist\` or other distribution artifacts.

The documented Maven repository is Lumine's repository, with Paper's repository also needed for the Paper API. The docs currently show an API version of \`5.13.1-SNAPSHOT\` and describe some methods that require Crucible 5.13.1 or newer. This is a documentation example, not a version pin for Cardinal. Before adoption, match the Crucible server plugin, API artifact, Paper API and Minecraft version exactly.

Integration rules:

- Add MythicMobs and MythicCrucible to \`depend\` if the bridge requires both at startup.
- Obtain the API through \`MythicCrucibleProvider.get()\` after Crucible has enabled.
- Use the public \`io.lumine.mythiccrucible.api.*\` interfaces, not Crucible implementation classes.
- Use the Crucible API for lookups, furniture checks/placement/removal and item access.
- World/block/entity operations must run on the Paper main thread.
- Validate region permissions and placement constraints before placing furniture. The docs explicitly warn that some player-aware placement helpers do not themselves perform region/protection checks.
- Do not create a Crucible item and then treat its display name as a persistent item identity. Use a stable Crucible ID and map it to Cardinal's stable item record.
- If the item is persistent player inventory, Cardinal remains the authority. Crucible materializes the in-game representation.

### 4.6 MythicDungeons API and lifecycle

MythicDungeons provides classic, continuous, persistent and procedural dungeon types. It also provides triggers, functions, conditions, events, party support and an API for instance queries.

For a first integration:

1. Build one small dungeon with one entry point, one objective, one completion and one failure path.
2. Use the documented \`MythicDungeonsService\` service interface where possible. The documented service FQN is \`net.playavalon.mythicdungeons.api.MythicDungeonsService\`.
3. Query whether a player is in an instance and resolve the instance. In one-world mode, do not identify an instance by world name alone; use the instance's bounds-aware location check.
4. Listen to dungeon start/end and player entry/leave events to maintain a local lifecycle model.
5. On completion, submit one idempotent completion request to Cardinal using the unique instance/run ID.
6. Cardinal validates participants and node ownership, applies rewards once and records the audit. Only then should the bridge finish the player transfer.
7. On a network timeout, retry with the same idempotency key; never generate a new key for the same completed run.

Important API caveat: MythicDungeons' slim API and full plugin jar are not interchangeable. The official docs say custom dungeon elements are compiled against the full plugin jar because some editor/menu types are outside the published API. Custom elements are documented as a Mythic Dungeons 1.3.0+ feature. Do not compile against an assumed API surface. Use the service interface for ordinary integration; use the full plugin jar only for a deliberately version-locked custom-element module.

### 4.7 BetterModel — required model and animation layer

Project decision: **use [BetterModel](https://modrinth.com/plugin/bettermodel), not ModelEngine.** Remove ModelEngine from future plugin matrices, deployment manifests, documentation and content workflows. Do not install both as competing model engines.

BetterModel describes itself as a server-based Blockbench model renderer/animation engine. Its published feature set includes Blockbench cubes, meshes, null objects and locators; animations, Molang expressions and IK rigging; custom hitboxes; resource-pack generation; entity syncing; and an extensible API. Its Modrinth listing advertises Paper support and MythicMobs integration. The source repository is MIT-licensed. These are upstream product claims; validate the specific features used by Cardinal on the exact pinned release and target server before treating them as verified in our environment.

**Responsibilities:**

- Blockbench is the authoring source for creature, NPC and visual prop models.
- BetterModel loads and presents supported models and animations at runtime.
- MythicMobs remains responsible for mob definitions, skills, target selection and encounter behaviour.
- The Paper bridge coordinates the supported MythicMobs/BetterModel integration only where an actual API or documented compatibility path exists.
- Cardinal remains authoritative for persistent player state, progression and rewards; it does not render models.

**Integration approach:**

1. Pin the BetterModel server plugin release alongside Paper, Minecraft and Java versions. Do not choose a release based only on the newest tag; the Modrinth version page lists compatibility per release.
2. Install BetterModel on a disposable Paper test server and follow the upstream installation/resource-pack instructions. Confirm that clients receive and load the generated pack correctly.
3. Author one representative Blockbench model and animation set. Test model visibility, animation playback, entity tracking, hitbox behaviour, reload and reconnect before authoring a large asset library.
4. Test the documented MythicMobs integration with one controlled mob. Verify spawn, despawn, death, target changes, animation transitions and multiplayer tracking. Do not assume ModelEngine mechanics or configuration are drop-in compatible with BetterModel.
5. If the bridge needs direct API access, use the official BetterModel Bukkit API for the exact release. The upstream README currently documents the release dependency as `io.github.toxicity188:bettermodel-bukkit-api:VERSION` with `compileOnly`/provided scope. Follow the current README for repository and dependency instructions; do not copy a stale version string or bundle the runtime plugin into the bridge.
6. Keep BetterModel calls on the appropriate server thread/scheduler as required by its API. Avoid direct access to implementation internals.
7. Keep model IDs and asset versions in a content manifest. Validate missing model IDs, missing textures, invalid animations and resource-pack hash changes during startup/content validation.
8. Test performance with realistic entity counts and player tracking distances. Measure packet/network cost, CPU, memory and animation update load before enabling complex rigs globally.

**Compatibility/version warning:** BetterModel has major-version changes. The upstream Modrinth release notes show version 2.0.0 introduced breaking API/module changes, and 3.0.0 introduced further breaking changes and a Java 25 requirement for that release line. The current listing also has newer 3.x releases with their own Minecraft compatibility. These facts make version pinning essential; they do not establish which release Cardinal should use. Select only after the Minecraft/Paper/Java target is decided and a clean integration test passes.

References:
- Modrinth project and release compatibility: https://modrinth.com/plugin/bettermodel
- Upstream source, API dependency instructions and license: https://github.com/toxicity188/BetterModel

### 4.8 Do not build one giant plugin

Keep packages/modules separated:

- \`bridge-core\`: Cardinal HTTP client, HMAC, retries, config, health and event contracts.
- \`bridge-mythicmobs\`: mob registry, Mythic events, custom mechanics/conditions.
- \`bridge-crucible\`: Crucible API and item/furniture adapter.
- \`bridge-dungeons\`: MythicDungeons service, lifecycle and completion adapter.
- \`bridge-worldgen\`: anchor registry, schematic stamping, protection and terrain coordination.

If optional plugin modules are absent, the core bridge should still start. A module should report \`unverified\` or \`disabled\`, not pretend it works.

---

## 5. Deterministic world generation: fixed landmarks, generated landscape

### 5.1 The actual problem

The project wants every floor to have important towns, quest monuments and labyrinth entrances at known coordinates, while the land between those locations can be procedurally generated. A fully hand-built world is expensive to author and maintain. A completely random world makes quest locations and navigation unreliable.

**Owner-confirmed design constraint (2026-12-23): every important location must retain the exact same X/Y/Z coordinates on every generation/rebuild of that particular floor.** The surrounding terrain may vary when a different floor seed is deliberately selected, but the canonical anchor coordinates must not be randomly reselected. This applies across server instances and rebuilds, not merely within one generated world.

The recommended model is **Cardinal-owned fixed anchor manifest + Iris as the leading world-generation candidate + controlled terrain blending**. This is a proposed architecture pending version/platform and integration validation, not a claim that Iris is installed or integrated.

The current repository already has the anchor data model. The root anchor file describes floor sizes, landmark IDs, types, names, coordinates, dimensions and schematic paths. The server README describes one-time schematic stamping and a terrain blend. The implementation pipeline remains pending.

### 5.2 Single source of truth

Use \`SAOMainServer/anchors-all-100-floors.json\` as the master source for all 100 floors. The smaller \`anchors.json\` may be a runtime subset or compatibility file, but it must be generated/validated from the master data rather than independently hand-edited.

Every anchor should have:

- Stable ID, e.g. \`f33-town-0\`.
- Floor number and anchor type.
- Display name and canon/provenance status.
- Exact world X/Y/Z.
- Width and length in chunks (or a clearly-defined block footprint).
- Schematic path and schematic version/hash.
- Terrain policy: flat pad, natural-height conform, cliff/bridge, water edge, underground entrance, etc.
- Blend width and protection margin.
- Protection region ID.
- Whether it is a spawn, quest, town, labyrinth, boss gate or decorative point.
- A validation status for overlap, world border, missing schematic and unsafe Y range.

The anchor ID must never depend on display name. Renaming a town must not move it or break quest references.

**Coordinate invariance is mandatory:** the manifest is the authority for important location coordinates. A generator seed, pack update, regeneration, server restart or change in chunk-generation order must never move an anchor. If a canonical coordinate genuinely needs to change, treat it as an explicit, reviewed world-layout migration with a new manifest revision—not as a side effect of random generation.

Separate placements into:
- **Canonical fixed anchors:** towns, main hubs, labyrinths, quest-critical monuments, floor gates and other important locations. Their coordinates are explicit manifest values and remain fixed for that floor.
- **Seeded regional placements:** optional minor settlements or non-critical points may be selected deterministically inside approved regions from a floor seed plus stable placement ID. They must not displace or overlap canonical anchors.
- **Ambient procedural features:** rocks, trees, small ruins and natural formations may be generated by the worldgen engine and may vary with the seed, subject to reserved anchor footprints and protection constraints.

Do not use Iris random-spread/density placement as the authority for canonical towns or quest-critical locations. Those distribution modes are suitable only for non-canonical procedural content.

### 5.3 Generation pipeline

Recommended order for a floor:

1. **Load and validate anchor manifest.** Reject duplicate IDs, invalid floor numbers, missing schematic files, impossible coordinates, overlapping protected footprints and anchors outside the floor border.
2. **Choose the floor seed and generator pack version.** Record both in the world metadata. If all servers must generate identical wilderness, use the same seed and exact generator/config version. If each server uses a different seed, anchor coordinates remain identical but the wilderness will differ.
3. **Generate terrain with anchor awareness.** The generator knows the anchor footprints before producing chunks. It reserves the footprint and blend ring so it does not place cliffs, rivers or caves through the middle of a town pad.
4. **Generate the terrain and biome field.** Use the floor's biome profile, height map, water policy and cave settings.
5. **Prepare the anchor pad.** Establish the intended structure base Y and the surrounding terrain transition. Do not paste a town into an arbitrary hill and hope a later script fixes it.
6. **Stamp the schematic once.** Use WorldEdit/FAWE clipboard APIs or a tested placement adapter. Place at the exact anchor transform. Keep an idempotent stamp record with world, anchor ID, schematic hash, transform, completion time and generator version.
7. **Apply terrain blending.** Blend only the reserved ring outside the protected structure footprint. Do not deform the authored structure itself.
8. **Create WorldGuard regions.** Derive region bounds from the same manifest. Protect towns and quest structures from griefing; set explicit exceptions for doors, NPC interactions, quest blocks and intended construction.
9. **Validate and record completion.** Verify key blocks, region bounds, anchor coordinates and schematic hash. Mark the anchor stamped only after the operation is fully complete.
10. **Generate surrounding chunks on demand.** Do not pre-generate every block of a 50,000 × 50,000 floor without a measured storage/time budget. Pre-generate the immediate anchor neighbourhood and common travel corridors first.

### 5.4 How to blend the terrain smoothly

A sharp schematic edge looks like a floating platform or a rectangular cliff. The terrain must approach the authored structure naturally.

Use two zones:

- **Protected footprint:** the exact structure bounds plus a small safety margin. The generator must not alter this area after stamping.
- **Blend ring:** a configurable transition outside the protected footprint. The current notes conflict between a 16-block and 32-block blend. Treat **32 blocks as the proposed default blend width** (two chunks), and keep the width configurable per anchor. A 16-block ring may be sufficient for a small monument but should be tested visually.

A practical height blend:

- Let \`Hterrain\` be the procedural surface height.
- Let \`Hedge\` be the intended height at the anchor boundary.
- Let \`d\` be the distance from the protected footprint edge.
- Let \`W\` be the blend width.
- Clamp \`t = d / W\` to 0..1.
- Use a smoothstep curve \`s(t) = t × t × (3 − 2t)\`.
- Set \`Hfinal = Hedge × (1 − s) + Hterrain × s\`.

This avoids a linear slope with a visible kink at the endpoints. Add low-frequency noise to the transition so it does not look like a perfect circular berm, but keep the structure edge and entrance path readable.

The height blend alone is not enough. Also handle:

- Surface material transitions (grass, stone, sand, snow, path blocks).
- Water level and river-bank continuity.
- Cave openings and underground rooms near the anchor.
- Trees and large vegetation that would overlap the structure.
- Roads, bridges and paths that connect the town to the generated landscape.
- Biome transitions so a town does not have snow on one side and desert on the other unless that is intentional.
- Slope limits and accessible routes for players.
- Lighting and spawn safety around entrances.

For irregular anchor footprints, calculate distance to the nearest footprint edge rather than using a simple circle. For a rectangular town, the blend ring should follow the rectangle and its corners.

### 5.5 Best technical ownership for worldgen

**Leading candidate: Iris**, with Cardinal retaining ownership of floor identity, canonical coordinates, placement records and any world-layout migrations. This is a proposed technical direction, not an installed dependency or a completed integration. Do not mark Iris as production-approved until the exact Minecraft/Paper/Java/Iris combination, license/terms, API surface and schematic workflow have been verified on a disposable server.

Why Iris is currently the leading candidate:
- Its official documentation describes a full world-generation engine with editable JSON packs, terrain/biome generation, caves, structures, objects, image maps and an in-game Studio.
- Its image-map system is a promising way to author broad landforms and masks. Test the exact height-map and mask semantics against the chosen release before relying on them for anchor blending.
- Its structure/object and jigsaw systems can generate non-canonical environmental content. They should not replace Cardinal's explicit coordinate manifest for canonical landmarks.
- Iris replaces the world's chunk generator; do not expect it to automatically compose with another independent generator. One generator owns each world's chunk generation.

**Fixed landmark rule with Iris:** Cardinal loads the floor's anchor manifest before world generation. For every canonical anchor, Cardinal reserves the exact footprint and blend ring, then invokes a tested fixed-coordinate placement path (or the approved schematic/placement adapter) using the manifest's X/Y/Z and transform. Do not ask Iris to randomly choose the coordinates of towns, quest hubs, labyrinth entrances or other canonical locations. The generator may vary the wilderness around those reserved areas, but must respect the reservations. If the selected Iris release cannot expose the required pre-generation reservation and fixed placement hooks reliably, keep the placement/blending work in a Cardinal-owned Paper adapter or reconsider the engine; do not weaken the coordinate invariant.

**Alternative:** Terra remains a viable research fallback if its supported target version and API fit the eventual platform better. Its distributor/locator/structure model and addon API may be useful, but fixed-coordinate schematic import and terrain blending still need release-specific proof. A custom Paper `ChunkGenerator` / `BiomeProvider` offers control at a substantially higher maintenance cost. WorldPainter may be useful for offline landform authoring, but is not the runtime generator by itself.

Do not run two independent terrain generators over the same chunks. Select one owner for terrain generation. WorldEdit/FAWE should stamp authored structures after or as part of the generator-aware pipeline; it should not be a second terrain engine.

### 5.6 Schematic placement and protection

WorldEdit's clipboard API supports loading schematics and pasting a clipboard into a world. Use the official API examples rather than shelling out to console commands for every placement.

Placement rules:

- Paste only after the target world and relevant chunks are ready.
- Keep a per-anchor lock so two startup tasks cannot paste the same structure simultaneously.
- Use a persistent stamp ledger. A server restart midway through placement must not create duplicate or half-pasted structures.
- Validate the schematic hash. If the schematic changes, treat it as a new version and require an explicit migration/rebuild decision.
- Do not overwrite player-built blocks when repairing a world unless the repair policy explicitly says so.
- Keep a backup/snapshot before bulk structure updates.
- Place entities/NPCs separately from the block schematic where possible; entity placement has different lifecycle and duplication risks.
- Protect regions after the structure has been validated, not before the placement system has a chance to finish.

WorldGuard regions can be created through its region API. Query the correct region manager for the world and define cuboid/polygon bounds from the anchor manifest. Avoid maintaining a separate manually-edited set of region coordinates.

### 5.7 Worldgen acceptance tests

A floor is not ready because it looks good on one developer's machine. Test:

- Two clean servers with the same seed and same generator versions produce matching terrain in sampled chunks.
- Anchor IDs and coordinates match the manifest exactly.
- Every required schematic exists and has the expected hash.
- Restarting during stamping does not duplicate or corrupt a structure.
- A failed paste can resume or be safely repaired.
- Terrain transitions have no abrupt walls, floating pads, exposed voids or blocked entrances.
- Biomes, water and cave systems do not cut through protected structures.
- WorldGuard bounds match the actual structure and do not protect huge accidental areas.
- World border and floor taper are correct.
- A player can travel from the town to at least one quest landmark using a sensible route.
- Generation remains within the agreed TPS, memory, disk and startup budgets.

---

## 6. Floor 99 — The Ruined Town of Beginnings (proposed original content)

### 6.1 Canon boundary

The **Town of Beginnings is a Floor 1 location**, not a verified Floor 99 canon location. The project's own floor atlas identifies Floor 1 as the Town of Beginnings' home and marks under-described floors as original where appropriate. There is no evidence in the repository's canon references that a ruined copy of the Town of Beginnings exists on Floor 99.

Therefore, the following is a **ProjectCardinal original story proposal**: Floor 99 contains a ruined, uncanny reconstruction or echo of the Town of Beginnings. It is a deliberate spin-off/penultimate-floor concept, not an anime, light-novel or licensed-game canon claim.

Working title options: **The Last Beginning**, **The City That Remembers**, or **The Ruins of Beginnings**. Use one after the owner approves it.

### 6.2 Core premise

The player has spent the journey climbing Aincrad. Near the end, the world returns them to a distorted version of the place where the journey began. The familiar plaza is broken, shops are shuttered, streets are partly buried, and landmarks are recognisable but incomplete. The floor is not simply a ruined city set: it is a reflection of the player's progress and of the cost of reaching the final floors.

The emotional contrast is the point:

- Floor 1 represents arrival, uncertainty and the beginning of the journey.
- Floor 99 represents accumulated history, abandoned plans and the distance travelled.
- Floor 100 is the final threshold. Floor 99 should make that threshold feel earned rather than merely another boss door.

Keep the experience atmospheric rather than gratuitously grim. Use environmental storytelling: damaged signboards, empty stalls, overgrown courtyards, repaired-and-rebroken gates, silent teleport plaza effects, old quest markers and NPC records that reveal how the city changed.

### 6.3 Suggested district layout

Use the Floor 1 anchor as a reference, not as a reason to copy every block exactly. The Floor 99 version should be recognisable from its silhouette and landmarks but visibly altered.

1. **The Silent Plaza:** The central plaza is cracked and partly overgrown. The teleport gate is inactive or flickers with a restrained visual effect. This is the arrival point and the main navigation hub.
2. **The Empty Market:** Merchant stalls remain but have no ordinary stock. Their ledgers and signs provide fragments of the city's history.
3. **The Broken Palace Approach:** A damaged ceremonial approach to the old administrative/landmark district. It should communicate that this is a reconstruction, not claim an exact canon building layout.
4. **The Archive of Names:** A quiet interior containing fictional records of guilds, parties, quests and milestones. Only use player-visible, approved in-game records; do not expose private account data or real-world information.
5. **The Overgrown Residential Quarter:** Familiar street shapes, collapsed roofs, blocked alleys and small optional exploration spaces.
6. **The Old Gate Road:** A route that points toward the Floor 100 threshold. Its visual language should become cleaner and more deliberate as players approach the final encounter.
7. **The Memory Courtyard:** A safe pause area before the final sequence. It can host optional dialogue, a journal entry or a party reflection scene.

The floor should not be entirely empty. Use a few carefully placed non-hostile NPC echoes, environmental interactions, ambient sound and optional discovery points. Avoid filling every street with combat encounters; the quiet is part of the design.

### 6.4 Story progression

A possible structure:

- **Arrival:** The player recognises the plaza but cannot immediately understand why it is here.
- **Reconstruction:** Exploring districts reveals fragments of the original starting experience and the way the city has changed.
- **Personal record:** The Archive of Names presents a curated, fictionalised summary of the player's *in-game* journey: completed milestones, discovered places and selected quest outcomes. It must never reveal private information or data the player did not knowingly provide to the game.
- **The test:** The player discovers that the floor's guardian has been observing gameplay patterns. The guardian does not know a player's real personality or private life; it knows only limited, server-recorded behaviour within the game.
- **The threshold:** The guardian encounter resolves the Floor 99 arc and opens the route to the Floor 100 finale.

### 6.5 The guardian that studies the player's weaknesses

Working title: **The Remembrancer**, **The Last Witness**, or **The Mirror of the First Day**.

The guardian's theme is adaptation, not omniscience. It studies a player's repeated in-game habits and tests whether the player can adapt. It should not be an unbeatable counter to the player's preferred playstyle.

Potential gameplay signals, subject to a separate approved telemetry design:

- Repeatedly taking the same route through an encounter.
- Ignoring clearly signposted environmental objectives.
- Becoming separated from party members.
- Repeating the same failed interaction without changing approach.
- Overlooking optional support mechanics or safe opportunities to regroup.
- Relying on one narrow class of skill or interaction when the encounter visibly asks for variety.

Do not use real-world personal data, chat sentiment, inferred personality, private messages or external accounts. Do not claim the boss knows a player's actual fears or psychological vulnerabilities. It knows only patterns observed in the game and should communicate that limitation in the story.

**Important current limitation:** Brain's profiler is a historical analytics system. It is not currently a complete player-behaviour model or live boss-AI service. Before using profiling to personalize this encounter, the team must propose and approve a minimal event schema, retention policy, player-facing explanation, sample thresholds and a deterministic fallback. Existing profiler facts must not be reinterpreted as signals they do not contain.

### 6.6 Fairness rules for adaptive encounter design

- Use only gameplay events that the server has validated.
- Require enough observations before treating a pattern as stable. A single mistake is not a weakness profile.
- Prefer aggregated, bounded classifications such as \`repeats_route\` or \`misses_objective_prompt\`, not a raw transcript of everything a player does.
- Give every counter a readable telegraph and a reasonable response.
- Do not hard-lock a player out of their chosen build or make one strategy unusable.
- Use a small number of adaptations per phase; avoid constant invisible changes.
- Never increase difficulty without a defined cap and playtest evidence.
- Keep a deterministic default pattern when data is absent, insufficient, disabled or unavailable.
- Do not reveal one player's profile to another player.
- Allow the encounter to be completed by solo players and parties, with party-aware mechanics that do not punish a single member for another player's data.
- Record which encounter profile version was selected so test results are reproducible.

A good design is one that makes the player think, "It noticed the habit I kept repeating, so I need to change how I approach this phase." It should not make them think, "The game secretly changed the rules and gave me no fair chance."

### 6.7 Implementation split

- MythicMobs: guardian entity, phase presentation, skill triggers, telegraphs, summon/illusion presentation and bounded attack patterns.
- MythicDungeons (if the encounter is instanced): arena lifecycle, entry/exit, objective triggers, party state and reset behaviour.
- Paper bridge: gather the approved gameplay signals, resolve the encounter profile and pass a bounded profile ID to the Mythic encounter.
- Cardinal: persist only the approved profile/event data and any progression/unlock state. Cardinal does not directly call Mythic APIs.
- SAOMainServer: Floor 99 overworld, ruined town and route to the instance.
- SAODungeonServer: isolated boss instance if the performance and reset model justify it.

Do not make Mythic YAML perform direct database writes. Do not let the client choose the profile. The server selects the profile after validating the player and encounter.

---

## 7. Floor 100 and the endgame boundary

The current Brain profiler documentation describes a deterministic Floor 100 skill-selection/sealing concept: eligible observed skills from non-hurdle contexts, immutable skill versions, and an explicit seal time. This is a profiling/selection design, not a complete final-floor encounter or live combat implementation.

Keep these concepts separate:

- **Floor 99 story:** the proposed ruined beginning and adaptive guardian.
- **Floor 100 content:** the final floor environment and finale, still requiring its own design.
- **Floor 100 skill seal:** a deterministic content-selection artifact; it does not automatically create or balance a boss.
- **Live gameplay:** requires a separate validated consumer. Do not claim analytics normalization or proposal approval changes live combat.

A final-floor content manifest should pin the exact mob/skill versions used, the generation seed, schematic hashes, encounter configuration, and the date/time the content set was sealed. Rebuilding the finale should create a new version rather than silently changing an already tested build.

---

## 8. Cardinal profiling and gameplay telemetry boundaries

The Brain branch contains permanent historical profiling and advanced analytics. It records validated server-originated events and reports aggregates/time series. It does not automatically adjust live gameplay.

Key existing design facts:

- The source Paper node is responsible for validating gameplay facts before reporting them.
- Events should have stable IDs so retries are deduplicated.
- Brain classifies hurdle mobs using its own registry; sources cannot authoritatively mark a mob as a hurdle.
- Struggle reporting includes sample size and confidence information.
- Adjustment proposals require evidence and separate approval.
- A kill switch gates the proposal/application path.
- The current apply path does not change live game values because no live gameplay adjustment consumer is integrated.
- The level-adjustment equation in the profiler is analytics/proposal normalization, not a live combat formula.
- Plugin existence checks are intentionally \`unverified\` until real integrations are added.

For any new telemetry:

1. State the gameplay question it answers.
2. Define the exact server event and its validation source.
3. Collect the minimum fields required.
4. Use stable IDs, timestamps and source-node identity.
5. Define sample thresholds and confidence reporting.
6. Decide retention, access, backup and deletion policy before collection.
7. Add a deterministic test clock and tests for retries, late events and server restarts.
8. Never treat correlation as proof of causation.
9. Do not use telemetry to make an encounter impossible or silently punish a player.
10. Do not collect chat/private-message content or real-world personal data for boss adaptation.

---

## 9. Content authoring workflow

A repeatable pipeline will save more time than writing hundreds of disconnected YAML files.

### Mob/skill authoring

1. Assign a stable ID and floor/context.
2. Record whether the content is canon-derived, licensed-game-inspired or original.
3. Create a versioned MythicMobs YAML definition.
4. Validate referenced skills, mechanics, targeters, items and models.
5. Test spawn conditions and despawn behaviour in a disposable world.
6. Test multiplayer target selection and party edge cases.
7. Test reload behaviour and missing dependencies.
8. Register the definition/version in the project's content manifest.
9. Add an integration test that confirms the bridge can resolve the ID on the pinned server.
10. Do not claim a mob exists in production because its YAML file exists in a developer folder.

### Crucible item/furniture authoring

1. Give every item a stable internal ID.
2. Decide whether it is a persistent Cardinal item, a cosmetic-only object or a world furniture definition.
3. Keep the Crucible ID mapping in one manifest.
4. Validate resource-pack/model dependencies.
5. Test inventory movement, stack limits, crafting, drop/pickup and restart persistence.
6. Test furniture placement against WorldGuard and other protection plugins.
7. Keep the persistent inventory record in Cardinal; the server plugin materializes the Crucible representation.

### Dungeon authoring

1. Decide the dungeon type: classic, continuous, persistent or procedural.
2. Define entry requirements and party behaviour.
3. Define start, objective, success, failure, timeout, leave and restart flows.
4. Define what is reset between runs.
5. Give every run a unique instance ID and idempotency key.
6. Test disconnect/reconnect and server crash cases.
7. Test reward delivery exactly once.
8. Test return transfer to SAOMainServer.
9. Record the exact plugin versions and dungeon configuration hash.

### World/quest authoring

- Place towns and quest monuments through the anchor manifest.
- Store quest IDs separately from display names.
- Keep all quest prerequisites and persistent completion state in the authoritative layer.
- Keep NPC dialogue/content files versioned.
- Protect towns and important structures from accidental edits.
- Use the same IDs in the anchor manifest, quest manifest, WorldGuard region and telemetry events.

---

## 10. Security, reliability and operations checklist

- Cardinal listens only on its intended private interface; never expose port 4928 publicly.
- Velocity is the public entry point; Paper backends accept traffic only from the proxy/approved network.
- Use strong secrets from environment variables or a secret manager. Never commit keys or put them in YAML/resource packs.
- Keep approval secrets separate from node authentication secrets.
- Rotate any credential that may have been exposed in historical scratch code.
- Use HTTPS or a private authenticated network between nodes and Cardinal where deployment supports it.
- Validate source-node identity, HMAC, timestamp freshness, replay protection, payload size and schema.
- Apply least privilege to plugin permissions and service accounts.
- Use idempotency keys for dungeon rewards, transfers and all retryable state-changing operations.
- Use transactions for multi-row persistent changes.
- Back up SQLite and test restoration, not merely backup creation.
- Monitor WAL growth, disk space, database size, event volume, TPS, memory, chunk generation and queue depth.
- Log correlation IDs and safe error codes; never log secrets or full authentication headers.
- Make shutdown and restart behaviour explicit for active dungeon instances and pending rewards.
- Keep an audit trail for administrative changes and reward grants.
- Do not give Neuron or any other client an unrestricted command executor.

The repository currently has an open security design item around how privileged authority is assigned. Do not expose privileged Neuron/System Panel actions until that issue is resolved in current source and tested.

---

## 11. Version and compatibility policy

Before selecting a release, create a compatibility matrix with these columns:

| Field | Required evidence |
|---|---|
| Minecraft version | Exact target release |
| Java version | Exact runtime supported by Paper and all plugins |
| Paper build | Exact build number |
| Plugin name | Exact distribution/product |
| Plugin version | Exact release/build, not "latest" |
| API artifact | Exact Maven coordinates and version |
| Dependencies | Required plugins/libraries and versions |
| Platform support | Paper build and Minecraft release explicitly supported |
| API surface | Official docs/Javadocs/source for methods used |
| License/cost | Whether redistribution or commercial use is permitted |
| Test status | Compile, boot, integration and load test results |
| Maintenance | Release date, changelog, known issues and support status |

Do not copy a Mythic API dependency version from a wiki example and assume it is correct for the server. The MythicMobs API page and Crucible API page can document different versions. MythicDungeons' service API and custom-element API also have different dependency requirements. Confirm all of them together in a disposable test server.

---

## 12. Suggested implementation milestones

These are proposed milestones, not an automatic change to the project phase.

### Milestone A — lock the platform matrix
- Choose the Minecraft/Paper/Java target.
- Choose exact MythicMobs, Crucible, Dungeons, BetterModel, WorldEdit/FAWE and WorldGuard builds.
- Verify license, dependency and API details.
- Produce a clean test server image and reproducible startup instructions.

**Acceptance:** the complete plugin set boots without errors; exact versions are recorded; no unsupported API assumption remains.

### Milestone B — bridge skeleton
- Create Java Paper bridge module.
- Implement config, health check, HMAC client and typed event models.
- Verify node identity and signing against current Brain.
- Add async HTTP and main-thread handoff rules.

**Acceptance:** a test Paper node can authenticate to Brain; invalid signatures, stale requests and duplicate event IDs are rejected; no secret appears in logs.

### Milestone C — MythicMobs read-only integration
- Resolve known mob IDs.
- Check active mobs and listen to selected lifecycle events.
- Send a small validated encounter event to Brain.
- Keep unknown/missing plugin states explicit.

**Acceptance:** known ID resolves, unknown ID is reported missing, absent plugin is unverified/disabled, duplicate event delivery does not duplicate stored events.

### Milestone D — Crucible and dungeon integration
- Resolve a Crucible item by stable ID.
- Validate furniture placement with region protection.
- Run a small MythicDungeons instance.
- Deliver one idempotent completion/reward flow.

**Acceptance:** items persist across restart, furniture obeys protection, dungeon rewards are paid once and player ownership transfers safely.

### Milestone E — deterministic worldgen vertical slice
- Select one floor and 2–3 anchors.
- Generate terrain around them.
- Stamp schematics once.
- Blend the edge and create protection regions.
- Restart midway through a stamp and prove recovery.

**Acceptance:** two clean servers with the same seed/config match at anchor and sample terrain locations; no visible abrupt seams; stamps are idempotent.

### Milestone F — Floor 99 narrative prototype
- Approve the original-content premise and canon labels.
- Build one ruined district and the plaza.
- Write a short quest/story sequence.
- Prototype a deterministic guardian encounter without player profiling.

**Acceptance:** the area is navigable, readable, atmospheric and completable; no private data is used.

### Milestone G — bounded personalization experiment
- Propose the minimal gameplay event schema and retention policy.
- Add sample thresholds and a deterministic fallback.
- Test with synthetic profiles.
- Only then connect an approved profile ID to the guardian.

**Acceptance:** the encounter is fair with no profile data, with sparse data and with a full profile; adaptations are telegraphed and capped.

---

## 13. Open-source projects and plugin references

This list is a research starting point, not an endorsement or a guarantee of compatibility. Some MythicCraft products are proprietary/paid products; they are included because they are directly relevant to the intended content stack. **Do not call every linked project open source.** Check the current license and redistribution terms before copying, modifying or shipping anything.

### ProjectCardinal / project-specific references

- Brain repository: https://github.com/ProjectCardinal/Brain
- ProjectCardinal organisation: https://github.com/ProjectCardinal
- Subpar (requested content-authoring agent/tool reference): https://github.com/Enivzoy/subpar
  - SubPar's README describes it as an agent/developer-facing engineering handbook (its SKILL.md is the main instruction source), not a standalone autonomous generator. It can be supplied as guidance to Claude or another coding agent when authoring MythicMobs, MythicCrucible and MythicDungeons content. Its README advertises a Minecraft 26.3+ target, which may not match Cardinal's eventual server matrix. Do not import its assumptions blindly. Treat generated files as drafts; a human must validate syntax, API names, referenced IDs, plugin versions, permissions, balance and runtime behaviour before use.
  - Do not give an agent server credentials, production secrets or unrestricted repository write access. Generate content in a review branch and test it in a disposable server.

### MythicCraft official products and documentation

- MythicCraft official site: https://mythiccraft.io/
- MythicMobs wiki: https://wiki.mythiccraft.io/mythicmobs
- MythicMobs Java API: https://wiki.mythiccraft.io/mythicmobs/API
- MythicMobs JavaDocs: https://www.mythiccraft.io/javadocs/mythic/
- MythicMobs API examples repository (linked from the official API page): follow the official page for the current repository URL.
- MythicCrucible wiki: https://wiki.mythiccraft.io/mythiccrucible
- MythicCrucible API: https://wiki.mythiccraft.io/mythiccrucible/API
- MythicDungeons wiki: https://wiki.mythiccraft.io/mythicdungeons
- MythicDungeons API methods: https://wiki.mythiccraft.io/mythicdungeons/Methods
- MythicDungeons events: https://wiki.mythiccraft.io/mythicdungeons/Events
- MythicDungeons custom elements: https://wiki.mythiccraft.io/mythicdungeons/Custom-Elements
- MythicDungeons triggers: https://wiki.mythiccraft.io/mythicdungeons/Triggers
- BetterModel (required; replaces ModelEngine): https://modrinth.com/plugin/bettermodel
- BetterModel upstream source, API and MIT license: https://github.com/toxicity188/BetterModel
- MythicAchievements: https://mythiccraft.io/ (official product listing/documentation entry point)
- MythicEnchantments: https://mythiccraft.io/ (official product listing/documentation entry point)
- MythicArmors: https://mythiccraft.io/ (official product listing/documentation entry point)
- MythicCosmetics: https://mythiccraft.io/ (official product listing/documentation entry point)
- MythicHUD: https://mythiccraft.io/ (official product listing/documentation entry point)

### Server platform and open-source infrastructure

- PaperMC: https://github.com/PaperMC/Paper
- Paper developer documentation: https://docs.papermc.io/paper/
- Paper plugin lifecycle: https://docs.papermc.io/paper/dev/how-do-plugins-work/
- Paper project setup: https://docs.papermc.io/paper/dev/project-setup/
- Velocity: https://github.com/PaperMC/Velocity
- Velocity documentation: https://docs.papermc.io/velocity/
- Fabric: https://github.com/FabricMC
- Fabric documentation: https://docs.fabricmc.net/
- Minecraft development examples: https://github.com/PaperMC

### World editing, protection and world generation

- WorldEdit: https://github.com/EngineHub/WorldEdit
- WorldEdit documentation: https://worldedit.enginehub.org/en/latest/
- WorldEdit clipboard API examples: https://worldedit.enginehub.org/en/latest/api/examples/clipboard/
- FastAsyncWorldEdit: https://github.com/IntellectualSites/FastAsyncWorldEdit
- WorldGuard: https://github.com/EngineHub/WorldGuard
- WorldGuard developer documentation: https://worldguard.enginehub.org/en/latest/developer/regions/
- WorldGuard region quick start: https://worldguard.enginehub.org/en/latest/regions/quick-start/
- Terra world-generation platform (alternative/fallback research): https://github.com/PolyhedralDev/Terra
- Terra official documentation: https://terra.polydev.org/
- Iris world-generation engine (leading candidate; integration not yet verified): https://github.com/VolmitSoftware/Iris
- Iris official documentation: https://docs.volmitsoftware.com/iris
- Iris release page / version history: https://github.com/VolmitSoftware/Iris/releases
- Iris issue tracker (check known issues for the exact target build): https://github.com/VolmitSoftware/Iris/issues
- WorldPainter (offline world authoring): https://www.worldpainter.net/

### Other useful plugin ecosystems to evaluate only when needed

- Citizens NPC plugin: https://github.com/CitizensDev/Citizens
- Skript: https://github.com/SkriptLang/Skript
- Denizen: https://github.com/DenizenScript/Denizen
- PlaceholderAPI: https://github.com/PlaceholderAPI/PlaceholderAPI
- ProtocolLib: https://github.com/dmulloy2/ProtocolLib
- LuckPerms: https://github.com/LuckPerms/LuckPerms
- Chunky pre-generation plugin: https://github.com/pop4959/Chunky
- Adventure text/component API: https://github.com/KyoriPowered/adventure

Check each project's current maintenance, supported server version and license before adoption. A public GitHub repository does not automatically mean every asset, dependency or bundled component is freely redistributable.

### SAO / Aincrad research and provenance

- Official Sword Art Online US site: https://www.swordart-onlineusa.com/
- KADOKAWA publisher catalogue: https://www.kadokawa.co.jp/
- Yen Press Sword Art Online catalogue: https://yenpress.com/series/sword-art-online
- ProjectCardinal floor atlas: \`references/floor_biomes.md\`
- ProjectCardinal canon notes: \`references/wiki_levels.md\`
- ProjectCardinal source index: \`references/sources.csv\`
- ProjectCardinal visual provenance notes: \`references/visual_sources.md\`
- Community-built Aincrad Minecraft map (inspiration only; not canon): https://www.planetminecraft.com/project/sword-art-online-map-project-aincrad-100-floors/
- Licensed game branch reference, Hollow Fragment: https://store.steampowered.com/app/638650/Sword_Art_Online_Re_Hollow_Fragment/

Canon rule: the original series does not provide a complete author-canon atlas for all 100 floors. A named floor/location does not prove every proposed biome, town, quest or structure on that floor. Mark each detail \`CANON_DETAIL\`, \`CANON_MENTION\`, \`LICENSED_GAME_BRANCH\` or \`ORIGINAL\` in project documentation.

---

## 14. Final team rules

1. Verify before claiming. A YAML file is not proof of a live mob; a plugin in a folder is not proof of a working integration.
2. Keep Cardinal authoritative for persistent state.
3. Keep Paper authoritative for validated in-world events.
4. Keep clients non-authoritative.
5. Use Mythic APIs through a version-pinned Paper bridge.
6. Use one source of truth for anchor coordinates.
7. Make schematic placement idempotent and recoverable.
8. Make terrain blending generator-aware; do not patch visible cliffs after the fact as the primary solution.
9. Keep canon and original Cardinal lore clearly separated.
10. Treat Floor 99's ruined Town of Beginnings as an original proposal until approved.
11. Make the adaptive guardian fair, bounded and based only on approved in-game signals.
12. Keep profiling separate from live balance changes.
13. Test exact plugin versions together before production.
14. Never commit secrets, credentials, downloaded paid plugin jars or copyrighted assets without permission.
15. Do not claim a milestone is complete until its acceptance tests pass.

**The goal is a coherent, maintainable Aincrad experience—not the largest possible plugin stack. Build a small verified vertical slice, prove it, then expand floor by floor.**
