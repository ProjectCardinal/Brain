# Studio and native replay delivery

The [feature ledger](ideas/delivery.csv) tracks all 200 retained selections by their original IDs. The follow-up implements the 164 previously untouched selections and expands the four partial entries. The ledger classifies 173 by application code, 13 by offline tools and 14 by offline analysis. These labels describe where the implementation lives. They do not certify every behavior in a live deployment.

## Follow-up playtest

- Start with the [Realm contract](Cardinal/realm/README.md). Back up the database before migration 11. Deploy Brain before the companion Paper bridge. Use fresh staging credentials, strict leases and the existing signed v2 transport.
- Pilot gameplay adapters in a private world. Server-side operations are exposed to trusted game code. They do not each receive a separate Neuron menu. Dungeon allocation and stake settlement belong to the relevant game logic. Opt into duel worlds explicitly.
- Review [journal integration](JOURNAL_HANDOFF.md), [authoring and diagnostics](tools/PLAYTEST.md), [operator tools](tools/README.md) and the Neuron checkout's WORKBENCH.md, JOURNAL.md and FIELD_CONTROLS.md.
- The test client uses a local world and signed ephemeral Brain. Repeat with your actual controller, shader stack and Paper server before deploying. A simulated restore uses a fixture JVM. The operator must supply an appropriate server distribution and a consistent backup for a real drill.

The original authoring and replay changes are tracked below.

## Changes and limits

| Request | Earlier behavior | What changed and why | Files |
| --- | --- | --- | --- |
| Native playback | Browser canvas drew simplified figures on a grid. | Neuron uses Minecraft player, item and block render states at recorded relative scale. F8 opens local expanded tracks. The HTML viewer remains available for offline inspection and statistics. | Neuron ReplayScreen.kt, ReplayProjection.kt, ReplayTrack.kt and REPLAY.md. Brain replay/src/main.rs and replay/verify.py |
| Historical fidelity | The capture has no world snapshot, original skins, armor, exact pose curves or complete effects. | Native replay uses the loaded terrain, default appearances and reconstructed actions. Exact historical reconstruction would require a new capture schema with environment and appearance snapshots. Existing recordings cannot supply those fields. | Brain ReplayTape.kt and ReviewWindow.kt describe the source. Neuron ReplayProjection.kt handles the projection. |
| Recording messages | Staff policy printed a generic join message. A flag already replied only to its operator. Voluntary sessions posted start and end messages. | Removed all three automatic messages. Staff flags require no action from a subject. A direct command still gets a reply. The separate voluntary party workflow retains its existing allow command. | Paper ReviewRecorder.kt, ReplayRecorder.kt and config.yml |
| Highest authority | Existing System authority was 999. Legacy DEV mode disabled HTTP authentication. | The new signed route checks development mode, explicit enablement, lease, approved session, owner and current authority at each action. Studio is disabled by default. The grant helper checks the private server health response first. | Brain STUDIO.md, scripts/studio-authority.js, index.js, Cardinal/app.js, node-auth.js, db.js and studio.js. Paper Studio.kt, LinkSession.kt and CardinalBridge.java |
| Content tools | No Neuron catalog editor. | Six editable types with optimistic revision checks and a saved boss dependency. Physical development samples are supported for three equipment types. Accessory bonuses are metadata. Skills, mobs and dungeons are definitions only. Connecting arbitrary drafts directly to live gameplay would need execution, placement and release rules. | Neuron Studio.kt, StudioScreen.kt, StudioCatalog.kt, SystemPanel.kt and STUDIO.md. Brain tools/README.md |
| Recovery and logging | Console only. An optional failed job could disrupt other work. | Bounded rotating JSON logs, health counters, incident references, job isolation, and controlled shutdown. Unexpected process-level faults still exit nonzero because a failed invariant can make later writes unsafe. Use supervision. | Brain Cardinal/LOGGING.md, logger.js, operations.js, util.js, app.js, intro.js, index.js and scripts/init-config.js |
| Selection scope | The CSV contained one excluded selection, B255. The original catalog contained a related category. | B255 was removed from the selection and the category replaced with replay proposals. Retained IDs and wording were verified against the input. The catalog is still a proposal bank. The ledger identifies the runtime, source files and scope of each selection. | Brain ideas/shortlist.csv, delivery.csv, features.tsv, catalog.html.in, build.py and index.html |
| Performance | Full scans, synchronous or unbounded work in a live tick are risky. | Replay uses one-time pose preparation, indexed event lookup, asynchronous local file loading, and draw limits. The review writer remains bounded. Log I/O batches have a fixed queue budget. Studio limits active requests, bytes and catalog size. No production TPS, load or universal optimization claim is made. | Neuron ReplayTrack.kt, ReplayProjection.kt and ReplayScreen.kt. Brain Cardinal/logger.js, studio.js and Paper CardinalBridge.java |

## Release checks

Run the Node suite including `tools/save-factory.test.js`, the Python suites in tools, the locked Rust tests and Clippy, then the Paper and Neuron Gradle builds. Use the [Studio instructions](STUDIO.md) on a fresh private instance. Test authorization changes, a full inventory, disconnect during a grant, unavailable disk, and live load before deployment.

The integrated Minecraft harness in ClientMod/floor-test uses a disposable world and a signed memory-only Brain. It substitutes Fabric test networking for Paper. A passing harness does not test the Paper production server lifecycle. The previous replay and catalog commits followed the last upstream merge and are included here because the new work depends on them.
