# Modernization change and verification report

Local review branches named modernization/cardinal-v2 in both repositories. Brain starts from 688bef2 and Neuron from b62cc50. No merge, push, upstream change, production database access, secret rotation or deployment was performed. The earlier PR commits are inputs. These branch changes are not on those PRs.

## What changed

1. Audited all three snapshots before integration. See [architecture](ARCHITECTURE_AUDIT.md), [ledger](DISCOVERY.md), [feature matrix](FEATURE_MATRIX.md), [threat model](SECURITY_AUDIT.md), [design](UNIFIED_ARCHITECTURE.md), [protocol](PROTOCOL_SPEC.md), [migration](MIGRATION_PLAN.md) and [roadmap](IMPROVEMENT_ROADMAP.md). The ledger tracks per-commit paths, net diff and project fingerprints. Static analysis was automated across the whole tree with manual review of critical flows. This is not a claim of line-by-line manual review of every asset or historical revision.
2. Added strict node-scoped HTTP v2, persistent replay receipts, operator-only grant approval, local HTTPS-origin checks, safe configuration initialization and a real signed health check. Removed the regular creation authority field and token-fragment logging. Legacy mode has a deliberate opt-in gate. Rotate any distributed credentials independently.
3. Moved admission and handover into durable SQLite transitions with digest-only lease storage, explicit release, bounded reservations, recovery, cancellation, restart fencing and heartbeat. Dungeon completion requires authenticated dungeon ownership in strict mode and retains the transactional reward key. The private lease is separate from the public scene ID.
4. Adopted C's character and planning code selectively. Version 7 reconciles both version 3 lineages. Imported proficiency, equipment rules, protected capability rows, descriptor revisions and request receipts. Scope read-only panel actions to the linked session. The existing progression graph remains authoritative. No second active game client or relay is installed.
5. Shared a plain Kotlin source set in Neuron/protocol. Neuron has explicit link phases, shared framing and authenticated profile/status views. The Kotlin Paper layer owns the HMAC client, intents, ordered frame collector, link lifecycle, proxy encoder and anchor model. The existing Java Bukkit adapter and mixins remain. Superseded Java files were removed after successful Kotlin verification.
6. Added asynchronous Paper floorPlan, validated anchor data and a per-world stamp ledger. The supplied Runnable must reconcile any partial world changes before returning. A completed stamp records a matching plan and prevents accidental repeated work under one writer. There is no bundled schematic paste or WorldGuard adapter.

## Verification

Windows, Node 24.21, JDK 25.0.5 for target builds, wrapper Gradle 9.9.4. Used the existing installed Node dependencies for tests and clean source snapshots for A/C. C's Java projects were rebuilt separately with JDK 21. The archive's .env, saved database, installed modules, build caches and compiled binaries were excluded from the builds. No release credentials were used.

| Scope | Actual result | Notes |
|---|---|---|
| Main A | 46 passed, 1 failed | The level-matched hurdle test received HTTP-style status 403 from its approval guard. The PR already corrects the fixture. |
| PR B baseline | 68 Node tests passed | Paper 3 tests, Neuron 48 tests and Floor 99 compilation succeeded. |
| Independent C | 38 Node tests passed | Both 1.21.4 projects built with JDK 21. Initial JDK 25 worker launch failed for both. Fabric also lacked offline runtime libraries. Resolving the declared libraries and running under JDK 21 succeeded. No C Minecraft runtime claim. |
| Combined backend | 81 passed, 0 failed | Includes durable replay, body and target binding, approval, rate limits, challenge expiry, access policy, simultaneous prepare, restart, stale release, transactional fault rollback, panel replay, grants, map bounds and duplicate rewards. |
| Combined Paper | 5 JUnit tests passed | Local Node child and real HTTP signing, typed packet validation, proxy encoding, ordered inventory, lifecycle, panel data, stamp retry, closed backend port. No live Paper process. |
| Combined Neuron | 48 JUnit tests passed | Link, discovery, verification, inventory policy, scene boundaries, controller/UI and packaging. Both JVM builds include LinkWire. |
| Local integrated Minecraft | FLOORCHECK PASS | Fabric 26.4 with virtual SDL controller, ephemeral strict Brain, signed configuration, mod policy, HTTPS pack, red and ice regions, hologram, lock, effects, mastery, General upgrade, a stage action and party updates. The fixture replaces the Paper transport. New Character buttons were compiled and the backend reads exercised through Paper tests, without a live Paper UI click-through. |
| Migration | A 3 to 7, B 4 to 7, C 3 to 7 | Original db.js modules created throwaway databases with currency and skill rows. The C test included explicit proficiency and capability data. Verified state after opening in the new writer, foreign_key_check empty and integrity_check ok. Synthetic lineage cases run in CI as part of the Node suite. |
| Anchors | 100 floors, 1550 references | Manifest checker and test verify plan geometry, unique region IDs and safe file references. No claim that external schematic files exist. |

During integration, the new off-hand test initially expected 400 where missing Dual Blades correctly returns 403. Its expectation was fixed. Strict Floor 99 first found a mismatch between admin authorization and the scene route's old game-node check. The handler and regression test now agree. An initial isolated B migration rehearsal omitted its package.json, causing Node to use the parent module type. Including the original package metadata corrected the harness. The final results above count each suite once.

## Remaining release gates

A matching checkout of both projects is required. Use a private staging network before public deployment. Verify actual authentication and reconfiguration through Velocity, disconnect during transfer, inventory synchronization, Paper attributes, reachability after restart, client panel display and world-side adapters. No native Velocity module exists in any source. Only its compatibility encoder was compiled and tested. A compromised authenticated main server can still attest a false user. Independent profile assertions, live server monitoring, automated key rollover, distributed rate limiting and cross-write domain idempotency are not provided. See [roadmap](IMPROVEMENT_ROADMAP.md). No public-facing production readiness claim.

## Files in this series

A added, M modified, D removed. Generated outputs and isolated baseline workspaces are excluded.

### Brain

~~~text
A	ARCHITECTURE_AUDIT.md
A	CHANGELOG.md
M	Cardinal/app.js
M	Cardinal/client.js
M	Cardinal/db.js
A	Cardinal/node-auth.js
A	Cardinal/ownership.js
M	Cardinal/player.js
A	Cardinal/services.js
M	Cardinal/skills.js
A	Cardinal/systemPanel.js
A	Cardinal/test/modernization.test.js
A	Cardinal/worldgen.js
M	ClientMod/FLOOR_99.md
M	ClientMod/HANDOFF.md
M	ClientMod/README.md
M	ClientMod/floor-test/fixture.cjs
M	ClientMod/protocol-spec.md
A	DISCOVERY.md
A	FEATURE_MATRIX.md
A	IMPROVEMENT_ROADMAP.md
A	MIGRATION_PLAN.md
A	PROTOCOL_SPEC.md
M	README.md
M	SAODungeonServer/README.md
M	SAODungeonServer/SCENES.md
M	SAODungeonServer/paper/build.gradle
M	SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java
D	SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalHttp.java
D	SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ModFrames.java
D	SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ProxySwitch.java
A	SAODungeonServer/paper/src/main/kotlin/org/projectcardinal/bridge/CardinalHttp.kt
A	SAODungeonServer/paper/src/main/kotlin/org/projectcardinal/bridge/FloorPlan.kt
A	SAODungeonServer/paper/src/main/kotlin/org/projectcardinal/bridge/LinkSession.kt
A	SAODungeonServer/paper/src/main/kotlin/org/projectcardinal/bridge/Packets.kt
M	SAODungeonServer/paper/src/main/resources/config.yml
M	SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java
M	SAODungeonServer/paper/src/test/node/brain.cjs
A	SECURITY_AUDIT.md
A	UNIFIED_ARCHITECTURE.md
M	index.js
M	instructions_for_team.md
A	scripts/check-health.js
A	scripts/init-config.js
M	scripts/neuron-scene.js
M	setup.sh
~~~

### Neuron

~~~text
M	build.gradle
A	protocol/src/main/kotlin/org/projectcardinal/protocol/LinkWire.kt
M	src/main/kotlin/org/projectcardinal/neuron/Link.kt
M	src/main/kotlin/org/projectcardinal/neuron/Mastery.kt
M	src/main/kotlin/org/projectcardinal/neuron/ModReport.kt
M	src/main/kotlin/org/projectcardinal/neuron/Stage.kt
M	src/main/kotlin/org/projectcardinal/neuron/SystemPanel.kt
~~~
