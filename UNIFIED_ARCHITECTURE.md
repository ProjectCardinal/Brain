# Architecture decision record

Use B as the integration tree because it includes A's profiling, authoritative gameplay and the only 26.4 bridge. Import C by subsystem after checking persistence and privileges. Retain N separately. A second active relay would duplicate channel registrations and create independent player owners.

~~~mermaid
flowchart TD
  Protocol[Small shared Kotlin wire layer] --> Fabric[Neuron and Java mixins]
  Protocol --> Bridge[Paper Kotlin domain and Java event adapter]
  Fabric <-->|v2 proof, packs, play frames| Bridge
  Bridge -->|signed REST| Policy[Node authentication and policy]
  Policy --> Owner[Admission and handover]
  Policy --> Play[Scenes, mastery, capabilities, anchors]
  Owner --> Store[(One SQLite writer)]
  Play --> Store
  Bridge -->|compatibility Connect| Proxy[Authenticated Velocity]
  Proxy --> Peer[Next Paper]
  Peer --> Policy
~~~

- Keep Express and synchronous transactions. Replacing the backend would put mature reward, telemetry, profiling and SQLite behavior at risk. Single writer is a deployment constraint. Horizontal Brain replicas need a different transaction coordinator.
- Keep Java mixins and Bukkit handlers that depend on platform lifecycle and reflection. Prefer Kotlin for wire models, validation, transport and new policy code. Share pure code without Minecraft classes. This preserves API signatures called by plugins. Do not install C's 1.21 plugin on 26.4.
- Use fixed binary framing for the small configuration handshake. Preserve JSON play payloads with explicit versions, lengths and server checks. Gson is already present. Adding another serializer would not resolve drift with JavaScript. Add cross-runtime fixtures and keep one normative specification.
- Admission uses verified server profile, node identity and a unique lease. Only an authenticated destination can finish a reserved move. Persist before acknowledging. Keep visual state session-scoped and replay definitions after a fresh link. Bind action streams to the active challenge. The proxy switch callback is a request, never proof of destination acceptance.
- Keep the current built-in Velocity route. A native proxy plugin adds an operational dependency. It becomes worthwhile for independent admission assertions, multi-instance routing and positive switch callbacks. Until then only trusted nodes behind a secured proxy are supported.
- Character state belongs to Brain. UI sends intentions. Server profile, roles, equipment, prerequisite checks, awards and ownership never originate in client JSON. Worldgen plans are data. Terrain paste, claims and rollback require a game-world adapter.

## Implementation map

- Neuron/protocol supplies LinkWire, Chunk and PanelRequest to both JVM builds. Link.Phase gates offer, challenge and verified state. Stage routes scoped results to the active SystemPanel only.
- Paper uses Kotlin CardinalHttp for HMAC, endpoint validation and timeouts, LinkSession for private admission state and handover, ModFrames for ordered reassembly, Intent for client commands and ProxySwitch for compatible Velocity encoding. CardinalBridge remains the Java platform adapter, including Bukkit events, player tasks, scheduling, attributes and existing public methods.
- Cardinal/node-auth.js controls strict ingress. ownership.js controls durable transitions. services.js adapts C's character services and planner. app.js still owns the Express composition root, legacy routes and ephemeral gameplay streams. Only one player registry and one set of channels are active.
- Recovery requires an active heartbeat or a new configuration link after process loss. Completed visual frames are not persisted. The game node republishes validated definitions on reconnect.
