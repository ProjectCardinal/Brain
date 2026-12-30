# Baseline feature matrix

F implemented in its stated scope · P partial · S scaffold · D documentation only · – absent · X broken or outdated for the target · ≠ different working design. B includes N for client comparison only. Each row specifies the preferred source, its useful boundary and the integration decision. F does not imply production certification.

| Feature | A | B | C | Choice, evidence, limits and disposition |
|---|---|---|---|---|
| Application | F | F | ≠ | B retains profiling. Keep Node and extract policy from app.js. |
| REST and errors | P | P | P | B has the widest routes. Centralize input and safe errors before adding routes. |
| Node registry | – | P | P | C static key records outperform a shared key. Require operator enrollment. No discovery trust. |
| Request authentication | P | P | P | C individual keys plus a new route-bound version. None binds all request semantics. |
| Player creation | P | P | F | C excludes authority. Preserve authenticated admission in B and separate grants. |
| Character and persistence | P | P | F | C adds equipment and capabilities. Carry these alongside B's skills. |
| SQLite migrations | F | F | ≠ | B transaction helper plus additive reconciliation of both version 3 layouts. |
| Inventory | P | P | P | C equipment rules plus B reward claims. Physical Minecraft inventory remains a separate ledger. |
| Skill progression | S | F | ≠ | B shared General and mastery, C proficiency gates. Keep award IDs reserved to Brain. |
| Transfer tokens | P | P | P | B atomic token operation. Check destination and ownership before spending. |
| Session ownership | P | P | P | B lease identity with durable expiry and heartbeat. Memory alone cannot recover. |
| Dungeon management | D | P | D | B registration and per-player delivery. Instance allocation and boss AI need a game node. |
| Profiling | P | F | – | B retains historical, advanced and approval controls. Fix the A test fixture. |
| Logs and audit | P | P | P | C approval events and B action history. Redact routine logs, restrict database access. |
| Fabric entrypoint | – | F | X | N runs 26.4 Kotlin. C runs a distinct 1.21.4 Java entrypoint. Retain Java mixins. |
| Client network and payload registration | D | F | ≠ | B registers config and play, C play only. Port semantics selectively. |
| Inventory of mods | – | P | – | B ordered mod frames and policy. A client report cannot certify client integrity. |
| Negotiation | – | P | S | B fixed version and feature mask. Reject unknown combinations. |
| Network provisioning | – | F | – | B persistent operator key on Brain. Document backups and rotation. |
| Ed25519 and challenge | – | F | – | B verifies proof against a fresh challenge. Trust in the supplied key is a separate decision. |
| HMAC on client | – | – | – | Correct boundary in B and C. Never distribute game-node secrets. |
| Nonce and replay | P | P | P | Combine B's one-use mod report and C receipts with durable request IDs. |
| Serialization | D | P | ≠ | B length-bounded frames fit 26.4. Share framing and typed validation across JVMs. |
| Client state | – | P | P | N disconnect cleanup and screen models plus explicit phases. C has pending requests. |
| System Panel | D | ≠ | P | N renders real pages. C supplies descriptor authorization, revisions and audit. Preserve compatible actions behind server gates. |
| Cartridges | – | F | – | N discovery, selection and cache. A ping is a hint, never authorization. |
| UI and anatomy | – | F | S | N General map, horizontal tracks, native skeleton accessibility. Retire historical bone navigation. |
| Paper lifecycle | – | F | P | B config, play, quit and disable. Bound workers and expire abandoned sessions. |
| Backend I/O | D | F | ≠ | B configuration worker and per-player ordering. Prefer typed Kotlin transport with deadlines. |
| Trusted profile | D | P | P | B configuration profile and C server-sourced player. Enforce authenticated ingress outside payloads. |
| Bridge session | – | P | S | B scoped lease release. Include lease proof on subsequent calls. |
| Packet validation | – | P | P | Combine B caps with C field selection. Do not forward arbitrary JSON. |
| Rate limiting | – | P | P | C struggle budget and B action interval. Bound each queue and enforce independent server limits. |
| Anchor stamps | D | D | P | C plan, blend and ledger reusable. External schematic adapter remains required. |
| Prepare and execute | D | P | S | B prepare plus proxy connect. Destination confirmation must decide success. |
| Rollback and recovery | – | P | P | B timeout concept. Persist reservation state and implement explicit cancellation. |
| Plugin logs/config | D | P | P | B env secrets and validation plus C node isolation. Avoid logging exceptions with profiles. |
| Velocity | D | P | D | B compatibility plugin message. No standalone Velocity module to compile. |
| Scene registration | – | F | – | B persists validated definitions. Live playback is connection-scoped. |
| Stage synchronization | – | F | – | B session streams. Refresh on world changes and reconnect. |
| Vitals | – | P | S | B HUD plus game-node publication. No complete production party provider. |
| Skill mastery | – | F | ≠ | B authoritative hit report and sequence. Game node still trusted for hits. |
| Combat actions | P | P | P | B action allowlist, C capability checks. Execution and reward ownership belong on game nodes and Brain. |
| Player progression | P | F | P | B one character, all lines, persistent awards. Avoid duplicate advancement on retries. |
| Floor 99 | D | P | D | B integrated test and example assets. It is not a full network deployment. |
| World generation | D | D | P | C adds planner. All variants need a world adapter and chunk safety testing. |
| Gameplay UI | D | F | S | N real in-game visuals. C panel cache alone cannot replace them. |
| Automated verification | X | P | P | B widest JVM and Node coverage. Add C regression cases and fault recovery. |
