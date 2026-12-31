# Improvements and operating priorities

Impact and effort are H high, M medium, L low. “Now” means included in the integration series to the extent recorded in CHANGELOG. “Gate” is required before internet-facing deployment. “Later” means a new operational dependency or product decision. Reassess once deployment size, recovery objectives and traffic are measurable.

| Work | Impact / effort | Problem and architecture | Security cost or guard | When |
|---|---|---|---|---|
| Scope per-node credentials | H/M | Stop shared node authority. Registry and method/path policy at ingress. | Independent secrets and separate approval | Now |
| Authenticated request envelope | H/M | Bind REST intent without changing game packet framing. | Nonce, timestamp and lease, HTTPS outside loopback | Now |
| Persistent replay window | H/M | Retain accepted request IDs after restart in indexed SQLite. | Only valid MACs can allocate rows. Bound upstream QPS. | Now |
| Durable handover | H/H | Replace process timers with transactions, deadlines and target reservations. | One authenticated destination and stale-lease rejection | Now |
| Session heartbeat and node failure | H/M | Reclaim sessions after bridge failure. Paper renews approved sessions. | Disconnect rather than guessing ownership | Now |
| Health checks | H/M | Differentiate process liveness, writable DB, proxy path and pack availability. | Internal signed probes only, no player profiles | Gate |
| Graceful drain | H/M | Reject admissions while finishing current reservations before deployment. | Require admin intent, timeout and audit | Gate |
| Key rotation | H/M | Short overlap for replacement keys via key IDs and revocation. | Isolate by node, never try a global fallback | Gate for rolling deploys |
| Trust registry and certificates | H/H | Anchor first contact independently of status ping. | Optional operator-published trust records, no silent replacement | Later |
| Independent proxy assertions | H/H | Stop compromised nodes asserting arbitrary profiles. | Verify audience, identity, expiry, issuer and one-use IDs | Gate for mutually untrusted hosts |
| Atomic snapshots and backups | H/M | Existing snapshot tooling needs scheduled restore drills. | Encrypt, restrict and retain keys separately | Gate |
| Audit and transfer history | H/M | Correlate reserve, release, cancellation, commit and expiry in existing audit log. | Restrict access to identifiers, avoid secret logging | Now |
| Anomaly alerts | M/M | Monitor request rejects, lease churn, queue depth and signing clock drift. | Aggregate counts with finite label sets | Gate |
| Dynamic skill sync | H/L | Keep one authoritative snapshot and reject stale requests. | Preserve secret filtering and server ownership | Now |
| Panel capabilities | M/M | Show server character reads in the existing UI. | Bind revision, command, caller and expiry | Now |
| Client diagnostics | M/L | Surface handshake phase, asset errors and retry guidance. | Never display secrets or raw privileged responses | Later |
| Reconnect after failure | H/M | Fresh handshake and scene reload avoid resuming stale cameras. | Do not replay spends or transfer commands | Now, manual reconnect |
| Automatic reconnect | M/M | Backoff and jitter after transient loss. | Cap retries and stop on authentication or pin failure | Later |
| Persistent scene checkpoints | M/H | Recover a dungeon's runtime edits after reconnect. | Store definition/version and approved instance state, never trust client positions | Later |
| Capability negotiation | M/M | Optional panel advertisement alongside fixed link mask. | Unknown versions fail closed, no downgrade | Now |
| Cross-node events | M/H | Transactional outbox for durable changes when multiple consumers exist. | Signed audience-bound events and idempotent consumers | Later |
| Discovery | L/H | Automate address resolution in a larger fleet. | Discovery cannot grant node trust | Later |
| Admin dashboard | M/H | One view of health, topology, transfer history and session counts. | Separate read service, operator login, aggregated IDs, no browser node keys | Later |
| Topology visualization | L/L | Start with the dependency graph. Generate runtime graphs once multiple instances exist. | Avoid exposing addresses and network layout | Later |
| Live player/session tracing | M/M | Diagnose stuck moves using restricted audit queries. | Minimize retention and operator access | Later |
| Config checks | H/L | Validate key registry and remote endpoints before serving. | Fail closed and avoid leaking parser input | Now |
| Fixtures and compatibility | H/M | Run JS and JVM clients against real request handlers plus migration and packet cases. | Disposable credentials and isolated DBs | Now |
| Multi-node lab | H/H | Test real proxy, two Paper servers, two accounts and connection loss. | Private test topology, disposable credentials and assets | Gate |
| Reproducible packaging | H/M | Pin two Git revisions, wrapper, JDK, Kotlin and game APIs, archive hashes. | Add dependency verification and isolated builds before distribution | Gate |
| Protocol generation | M/M | Generate field tables and golden frames from schemas once additive extensions stabilize. | Review schema limits and reserved names before generation | Later |
| World adapter | M/H | Chunk-safe paste, protection claims and resumable stamps. | Per-world namespace, approved local assets, single writer, rollback snapshots | Later |
| Materialization and party pings | M/H | Make world effects durable and observable across disconnect. | Transactional outbox and idempotent adapters before enabling commands | Later |
