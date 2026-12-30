# Project Cardinal architecture audit

## Scope and reproducibility

Baseline A is [main at 0e682c5](https://github.com/ProjectCardinal/Brain/tree/0e682c5a4297eaf9c2be26682f2777c5ee8dad49). B is [PR 2 at 688bef2](https://github.com/ProjectCardinal/Brain/pull/2), based on A. N is [Neuron b62cc50](https://github.com/ProjectCardinal/Neuron/tree/b62cc50d86689c7918676f889ad2d21e98c61a40), required to evaluate B's actual client. C is the independent Cardinal.zip. See [discovery](DISCOVERY.md) for hashes, commit sequence including removed paths, net additions and deletions, per-source file correspondence, tests, route literals, SQL, configuration keys and marker locations. Review combines whole-tree and full patch scans with manual tracing of selected execution paths. Counts and keyword matches are evidence of coverage, not semantic review of every statement. Images, cached outputs and dependency archives were inventoried as artifacts. No supplied credentials or player records were used.

## What runs

- A starts Node via index.js. Cardinal/app.js builds Express with signed requests, game/player/server hold live registries and db.js serializes snapshots through synchronous SQLite. Profiling, advanced profiling and plugin checks coexist with this service. Boss rewards and claims use the same DB. SAOMainServer supplies anchor manifests, SAODungeonServer describes deployment. Neither is a complete runnable Minecraft server. ClientMod is a contract. There is no Gradle application on A.
- B keeps A's backend and Express dependency. 5236855–e0366c5 originally embed Fabric. c7f5352 extracts it. 43a909a and e0725bc add mod policy, Ed25519 identity and negotiation. The menu, theme and packaging commits between these and df42477 mostly describe the other repo. 68e2a9d supplies missing approval in a profiling fixture. df42477 adds visual streams and adapters. 506ba67 adds actual Paper and an integrated Fabric test. 3bdc8d8 through 44ce0c9 add shared mastery, concealed awards, HUD and graph changes. b1350d3 through 51e6f2b include superseded anatomy experiments and visual proofs. 688bef2 replaces the anatomy menu with General and horizontal weapon graphs. Reintroducing older screenshots or sources as active features would regress the current design.
- B's SAODungeonServer/paper uses Java 25 plus ../bridge and JUnit. CardinalBridge also runs on main. CardinalHttp performs signed REST on workers. ProxySwitch writes BungeeCord Connect through Velocity compatibility. There is no Velocity plugin, acknowledger or bundled proxy. The 26.4 Paper API dependency is an alpha build. ClientMod/floor-test uses Loom, Java, a Node fixture, an integrated world and optional simulated controller. It does not run Paper.
- N uses Loom 1.20.2, Kotlin 2.4.20, Fabric Loader 0.20.1 and Fabric API 0.169.4+26.4 with Java mixins. Main Kotlin owns Link, ScenePlayer, Stage, Mastery, General, UI and input. Nested Kotlin stdlib and No Chat Restrictions are part of the build. Sodium is compile-only. Verify actual nested artifacts before claiming other bundled mods. PlayerRig uses built-in models in Accessibility. A system page displays local inventory and server-authored stage actions. It does not interpret C's descriptors.
- C's Express branch has approval-protected grants, equipment, proficiency, replayable panel results and floor planning. It lacks A's profiling subsystem. Its two independent Java 21 Gradle Kotlin DSL projects target 1.21.4. PaperBridgePlugin wires a private HTTP client, relay, limiter and stamp helper. NeuronClient registers play payloads and input, and SystemPanelState caches descriptors. This is a different client ID, game version, message registry and UI. No working v2 configuration handshake, cross-node admission gate or equivalent scene renderer was found there. C's world-effect adapter explicitly leaves item materialization and party pings to another service. A stamp record is not proof that a schematic was pasted.

## Baseline dependency graph

~~~mermaid
flowchart LR
  N[26.4 Fabric] <-->|configuration and play| P[B Paper]
  P -->|HMAC HTTP| B[B Brain]
  P -->|Connect message| V[Velocity compatibility]
  V --> D[Destination Paper]
  D --> B
  B --> DB[(SQLite)]
  B -->|signed proof via Paper| N
  F[Floor fixture] --> B
  F --> N
  C[C Java client] <-->|legacy panel| R[C PaperBridge]
  R -->|HTTP| J[C Brain]
  J --> E[(C SQLite)]
  A[A Brain] --> H[(A SQLite)]
~~~

## Conflicts and evidence

1. A migration 3 creates historical profiling. C migration 3 adds panel_revision, proficiency, equipment, capabilities and request receipts. B migration 4 adds neuron_scenes. Version alone cannot distinguish lineage. Preserve both table families and reject newer unknown schemas.
2. In A/B the signed string covers timestamp, node and body. C adds key isolation but keeps that input. A/B create fields include authority. C excludes authority and gates changes. Use both node binding and operation authorization. Keep the client free of node secrets.
3. B atomically marks a transfer token consumed and updates SQL owner, yet admission holds leases, timers and reservations only in process. Its legacy consume route checks active leases after the SQL update. C retains the older token path. Keep one authoritative transition per owner.
4. C's replay test for struggle exercises a simulated limiter. Its static client scan and B's recorded game captures are useful regression signals with limited scope. See [verification](CHANGELOG.md) for actual runs.
5. C character skills and B mastery represent distinct progression mechanics. Never expose a generic write to hidden awards. Keep shared character identity, proficiency checks and the server's concealed discovery rules. C panel state changes need their own receipts. A projection of local inventory cannot serve as authoritative ownership.

See [comparison](FEATURE_MATRIX.md), [security](SECURITY_AUDIT.md), [target](UNIFIED_ARCHITECTURE.md) and [rollout](MIGRATION_PLAN.md).
