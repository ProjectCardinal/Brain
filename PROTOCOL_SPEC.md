# Project Cardinal protocol for Minecraft Java 26.4

This is the normative contract. The client-facing layers retain the deployed link and play encodings. The new server-only HTTP v2 is independently versioned. The game client never has operator or node credentials.

## Arrival banners v1

Paper opts in with `banners: 1` and its world scope in the signed floor-policy request. Brain includes a server-only `guide` with a name, optional recommended level and an array of inclusive min/max XYZ areas. Paper removes the guide before forwarding the floor policy. The heartbeat can separately request live announcements with `banners: 1`.

The clientbound play channel `projectcardinal:banner` carries UTF-8 JSON up to 2048 bytes. Required fields are integer `v` equal to 1, string `kind` and plain `title`. Kinds are `area`, `floor`, `announcement` and `gate`. A floor requires `floor` from 1 to 100. Area and floor support optional `recommended` from 1 to 999999. Titles are limited to 80 characters for places and 300 for announcements. Gate has an empty title and triggers a short fade. No client request, location coordinates, transfer authority or executable formatting crosses this channel.

Below the recommended level Neuron shows red, at level yellow, one through five above white, and six or more above no level line. It uses supplied RPG vitals or the HUD's Minecraft level fallback. See [operator setup](GATE_ARRIVALS.md).

## Floor rules v1

The signed game node adds `floorPolicy: 1` to the v2 mod report to start restricted. After approval and on every world change it calls `POST /internal/neuron/floor-policy` with the player lease, UUID, link nonce, Bukkit world name in `world` and an optional numeric `floor` from trusted configuration. The response is the [floor policy](FLOOR_POLICY.md). Paper forwards that JSON verbatim as a UTF-8 clientbound play payload on `projectcardinal:floor_policy` (512 bytes maximum). There is no serverbound client equivalent. Invalid versions, fields or mappings must never grant access.

## Development studio v1

The optional `projectcardinal:studio_request` and `projectcardinal:studio` play channels use the [Studio contract](STUDIO.md). The production default is off. No new credentials or global link capabilities are sent to clients. The signed server endpoint requires an approved v2 session, a matching lease, System authority and an explicitly enabled development environment for each operation.

## Field atlas v1

Optional response fields `width` and `depth` declare the dimensions of the 25 × 25 grid in blocks. `borrowed` contains learned cells absent from the player's own survey. `changes` contains visible cells newly known or with different strategy flags relative to the selected authorized edition. Each list contains at most 625 visible tile indexes. Servers may omit these annotations to stay within 30,000 bytes. Clients hide the associated view if data is absent.

Optional play channels within an approved Neuron v2 link. Paper advertises `projectcardinal:map_request`. Neuron hides Maps on older servers. Both channels use a single raw UTF-8 JSON object per payload, with no length prefix inside the packet. Version 1 uses a 25 × 25 grid, west to east then north to south. Cell 0 is northwest, 624 southeast. A page is identified by an integer floor 1–100 and a scope of `floor`, `labyrinth` or `boss`.

| Client intent on map_request (≤256 bytes) | Fields in addition to v=1 and op |
| --- | --- |
| open | Omit floor and scope to locate the player. Otherwise send both. Optional zero-based page selects the edition, newest first. |
| publish | floor, scope. Print personal fieldwork. |
| copy | floor, scope, page and the selected edition id. Revalidated against the player's library. |
| pin | floor, scope, at and label. Rally, Defend, Flank, Retreat or Shortcut. Repeat to remove. |
| study, stop | floor, scope. Pulse study every 15 client ticks while held. Stop on release or closing. A different intent, reconnect, page identity change or gap over two seconds resets time. |

Signed node POST `/internal/neuron/cartography` requires the active lease, uuid and approved nonce. Paper nests the intent under `request` and supplies `position:{floor,scope,x,z}` from the mapped world when available. Never unpack client fields into the outer object. The server alone can submit `visit` for discovery, `claim` with an outer `receipt` read from a physical chart, or a delivery acknowledgement with outer `delivered` token and no request. Study uses elapsed Brain time, never client duration. Visits and acknowledgements return empty objects. A spent receipt gives `spent:true` and throttling gives `busy:true`.

Relay only decoded `frame` bytes on `projectcardinal:map` (≤30000 bytes). Each response replaces the open page. It contains v, floor, scope, at (−1 when elsewhere), level, elapsed (0–30000 ms), notice, fresh (publishable), cells (discovered indices), marks (at, type, name, optional detail), page, older and optional edition (id, author, required). Mark types are town, quest, labyrinth, boss, spawn, enemy and pin. Marker visibility is independent of terrain coverage. Location details are resolved against the viewer's skill at read time. The bridge handles outer consumed, notice and optional delivery (token, floor, scope, edition). Never accept a token on the client intent channel.

SQLite schema 9 records immutable editions, a bearer receipt per item, pending delivery, the original author, claimant and independent personal and imported surveys. The issuer has at most one pending delivery. A claim atomically consumes a receipt and unions knowledge into its recorded page. Duplicate paper can exist after an interrupted delivery, but only one redemption succeeds. See [operating instructions](ClientMod/HANDOFF.md#cartography).

## Server authentication v2

Use HTTPS with a verified certificate outside literal loopback. No redirects. Send uncompressed UTF-8 JSON, normally {"data":{...}}, with Content-Type application/json. GET has zero body bytes. Do not reserialize after signing. The transport signs the exact origin-form path and query as transmitted, including percent encoding. Use canonical paths and uppercase verbs. Bodies are limited to 1 MiB.

| Header | Format |
|---|---|
| x-cardinal-version | ASCII 2 |
| x-cardinal-node | main, dungeon or admin |
| x-cardinal-timestamp | 13 decimal Unix milliseconds, inclusive 30 second skew |
| x-cardinal-nonce | 16 random bytes in lowercase hex, unique for every request |
| x-cardinal-lease | The admission lease UUID for link, mods and all session-scoped gameplay requests. Empty field in the signature when absent. |
| x-cardinal-signature | lowercase hex of HMAC-SHA256 under the exact UTF-8 node credential |
| x-cardinal-approval | Independent approval for operator grants and revocations only. Never embed in the game client. |

Join the following fields with a single LF byte. The final LF precedes the body, even when the body is empty. No delimiter is appended after the body.

~~~text
cardinal-http-v2
timestamp
node
nonce
method
request-target
lease-or-empty
raw-body
~~~

The reference implementations are Cardinal/node-auth.js, Cardinal/client.js and the Paper Kotlin CardinalHttp. Validate the MAC before recording a receipt. SQLite retains a node/nonce until the last millisecond the timestamp is valid. A transport retry needs a fresh signature. That does not make a mutation idempotent. Retry reads safely. Refresh state before reissuing a purchase. Never retry a reward blindly.

## Authority and connection state

All routes below are relative to /internal/neuron. Only status identity uses GET. POST arguments are inside data. Errors use an error string and HTTP status. Expect 400 invalid input, 403 policy, 404 missing player or definition, 409 stale state, 415 wrong media, 429 budget, 503 signing unavailable. Never treat absence of an HTTP response as proof of failure or success.

| Operation | Authenticated input and effect |
|---|---|
| identity | Returns protocol 2, version 26.4, features 7, DER publicKey in base64, fingerprint and statusVersion. |
| admit | uuid, username from authenticated server profile. Main starts a lease. A matching destination commits a live reservation. Return lease and expiresInMs. |
| link | uuid, nonce (32 bytes lowercase hex), version "26.4", protocol 2. Return signature in base64. A repeated challenge is denied during its retention window. |
| mods | uuid, nonce, mods. One attempt within 15 seconds. Positive approval opens presentation state. |
| heartbeat | uuid, lease in body. Renew every 30 seconds for a 120-second deadline. Requires linked session. Reconnect after state loss. |
| prepare | uuid, lease, target. Reserve the other node once for 15 seconds. No bearer ticket goes to Fabric. |
| cancel | uuid, lease. Current source cancels its pending reservation after a local switch failure. |
| release | uuid, lease. Disconnect makes the source offline but retains a pending destination until timeout. Stale releases have no effect. |
| scenes/register | Operator publishes a validated scene definition. |
| scene, stage, vitals | uuid, nonce, plus command or definition. The corresponding encoder returns frames or frame as base64. |
| cinematic-end | Paper submits uuid, nonce and the current stage revision after a completed mandatory first viewing. Uses the active player lease and node authentication. Returns `recorded` false for repeated, replaced or ineligible revisions. There is no client completion command. |
| mastery | uuid, nonce plus optional trusted hit or a mutually exclusive upgrade. No arbitrary stat values. |
| action | uuid, nonce and a request with revision and action. Brain checks current stage and cooldown. |
| panel | uuid, nonce. Return a v1 descriptor with revision, expiry and authorized read actions for the current node. |
| panel-action | uuid, nonce, request containing descriptorRevision, requestId, actionId and optional args. Brain checks the stored panel and reconstructs context. Replay of the same request ID and action returns the original result. Never reuse an ID for a different intent. |

Main and dungeon have an explicit route allowlist in node-auth.js. Both may read /health and /internal/worldgen/floor/{1..100}/anchors?blendWidth=16. Only dungeon may submit POST /internal/dungeon/complete. Each participant must have an active, approved dungeon session. Submit one idempotency key per run, including retries. Other management routes require the operator role. /internal/authority/grant and /internal/capabilities/{grant,revoke} additionally require the independent approval. The existing profiling approval remains separate. Admin is not a gameplay node. Use the compatibility token routes only for isolated older server integrations. Never mix those moves with a live bridge lease.

## Handover semantics

The authoritative states are offline, active, reserved, detached-reserved and active on the new owner. One bridge_sessions row per uuid stores the node, lease digest, deadline, optional target, reservation deadline and detached bit. An immediate SQL transaction commits the player snapshot, lease and audit record. The proxy switch runs only after preparation. Destination admission invalidates the old lease. A failed switch can cancel. Expired reservations revert to the live source or offline. Stale owners expire on authenticated requests or autosave. A Brain restart preserves reservations but invalidates the in-process presentation stream. A fresh link, pack checks and scene publication are required. A crashed bridge can hold a slot until the lease expires. This is intentional fencing in a single-writer deployment.

## Compatibility and extension rules

HTTP v1 is an explicit migration-only mode for older tools. Never accept its signing format when the registry is configured. A v1 link cannot unlock v2 scenes. Add optional fields without reinterpreting existing fields. Unsupported mandatory versions or features fail closed. New enum meanings or different binary layouts require a new version or channel. Preserve the opaque server skill IDs and parent order.

On strict Brain, mastery v2 includes optional panel=1. An absent field or 0 hides the extension. With 1, Character may send {"panel":"player.profile.open","requestId":"<canonical UUID>"} or player.status.read on projectcardinal:action. This is separate from stage and upgrade requests. Paper selects only those two operations, obtains a fresh descriptor and invokes panel-action using the authenticated UUID. The one-way reply is a single UTF-8 JSON object up to 4096 bytes on projectcardinal:panel. The receiver checks protocolVersion 1, actionId, current screen, requestId and verified connection. Profile data includes displayname, floor, currency, usedSlots, maxSlots and skillCount. Status includes state, floor, paralysisRemaining and antiParalysisLevel. Item inspection exists in the backend only. Do not infer inventory changes from a panel receipt.

## Client wire layers

**Link version 2 · Mod inventory version 1 · Scene versions 1 and 2 · Stage version 1 · Weapon mastery versions 1 and 2 · Status version 1**

Independent hosts can implement this protocol without a central registry, a ProjectCardinal account or an issued certificate. Any compatible implementation can advertise and use it. Trust on first use remembers a network's identity for a local cartridge. It cannot establish who operates a new server, whether the software is genuine or whether a player has an unmodified client. Compare the network ID with the host over an independent channel if needed. Always enforce game permissions on the server.

[Operator guide and reference adapter](ClientMod/HANDOFF.md) · [Client source](https://github.com/ProjectCardinal/Neuron/pull/1) · [Player setup](ClientMod/README.md)

## Discovery and status

Use the normal Minecraft server list status response at the public endpoint. In `version.name`, advertise `ProjectCardinal/2/<fingerprint>`. Keep `version.protocol` equal to Minecraft's network protocol integer. The fingerprint is the 64 lowercase hexadecimal digits of SHA-256 over the 44-byte Ed25519 SubjectPublicKeyInfo DER. No delimiter follows the fingerprint.

Neuron queries the selected cartridge and displays the result. First Visit means there is no remembered identity. Link Ready means the fingerprint and versions match. A different fingerprint gives Identity Changed. Outdated indicates a version mismatch. Missing or invalid advertisements show Incompatible and unreachable hosts show Offline. Advertisements are unauthenticated hints and never change trust. A connection can still try the actual handshake if a proxy filters the status.

## Configuration handshake

Use plugin message channel `projectcardinal:link` during Minecraft configuration. All lengths below are exact payload sizes, excluding the outer Minecraft packet and channel identifier. Hex bytes are shown without a prefix. No inner string length, JSON or Base64 is used on the game connection.

| Direction | Bytes | Frame |
|---|---:|---|
| Game node → Neuron | 46 | `02 07` followed by the network's 44-byte DER public identity |
| Neuron → game node | 33 | `02` followed by a fresh random 32-byte challenge |
| Game node → Neuron | 65 | `02` followed by a raw 64-byte Ed25519 signature |

The first byte is link version 2. In the hello, byte two is the feature mask. Bit 0 advertises mod reports, bit 1 automatic Minecraft packs, bit 2 timed scenes. This release requires exactly `07`. Unsupported feature sets require a new negotiation version. The identity is a standard Ed25519 SPKI with prefix `302a300506032b6570032100` followed by the 32 public bytes.

1. Use the authenticated Minecraft profile UUID. A direct Paper host can use online mode. A proxy network must use authenticated profile forwarding. The server sends one hello per configuration. The client waits up to 15 seconds for it.
2. If the host and port have no remembered identity, Neuron displays the address, a 16-hex-digit prefix of the network ID, and the mod and pack policy. The player has up to 60 seconds to approve, subject to transport timeouts. Cancellation closes the connection. A matching remembered identity skips approval. A different identity blocks the connection. No status response can authorize a change.
3. Neuron sends its challenge. Sign the following exact ASCII bytes using Ed25519 with no prehash, length prefix, spaces or newline. Substitute the lowercase hyphenated UUID and exactly 64 lowercase hex digits for the challenge. The feature mask is the literal two characters `07`.

```text
projectcardinal:link/v2/26.4/07/<uuid>/<challenge-hex>
```

4. The client allows 15 seconds from challenge creation for a valid proof. On success it atomically remembers the first identity, then sends its mod report. An invalid, stale, duplicate or unexpected frame, a directory write failure or premature configuration finish fails the connection. Send no pack offer before proof. Hold configuration until the mod decision succeeds.
5. Use the same public address and persistent Brain identity for all floors and instances behind the proxy. Run a fresh handshake on each reconfiguration. A world change without reconfiguration requires no new handshake. External transfer packets are blocked. A separate address is a separate trust decision. For intentional key rotation, notify players so they can verify the change before using **Edit → Forget trust**.

The new client requires v2. Only an isolated legacy deployment can sign legacy v1 challenges for old bridges. Do not downgrade a v2 configuration or use the legacy one-byte greeting with this client.

## Mod inventory

Channel `projectcardinal:mods`, configuration, client → game node. Every frame starts with `01`, a zero-based unsigned 16-bit big-endian index and an unsigned 16-bit big-endian total frame count. The remainder is one UTF-8 JSON array. No inner length. A single frame starts with `01 00 00 00 01`.

```json
[{"id":"neuron","name":"Neuron","version":"26.4"}]
```

Each object has exactly those three string fields. IDs match `^[a-z][a-z0-9_-]{0,63}$` and must be unique across the report. Names and versions are nonblank and at most 128 UTF-16 code units each. Neuron sorts by ID. Maximum 30,000 bytes per frame, 128 frames and 2,048 mods. Expect 16 mods in each non-final frame and 1–16 in the final frame. Reject out-of-order, duplicate, truncated or inconsistent frames. Keep one receiver per configuration and discard it on failure. See the [policy and timeout rules](ClientMod/HANDOFF.md#applying-the-mod-policy).

## Packs and scenes

After the proof and mod check, offer a standard Minecraft resource pack over HTTPS with a 40-character lowercase hexadecimal SHA-1. Do not include URL credentials or a fragment. Wait for a successful pack application before referencing assets. The network approval covers subsequent valid offers on that verified connection.

### Scene v1

Channel `projectcardinal:scene`, play, game node → client. A snapshot begins with `01` and an unsigned byte count from 0 through 32. The maximum is 8,192 bytes. Send `01 00` to clear. Each entry is encoded as follows, with all multibyte fields big-endian.

| Field | Encoding |
|---|---|
| Type | One byte, 1 for a zone or 2 for a model |
| Dimension | Unsigned byte length followed by ASCII matching `[a-z0-9_.-]{1,32}:[a-z0-9_./-]{1,96}` |
| Asset | Unsigned byte length followed by ASCII matching `[a-z0-9_-]{1,64}` |
| Delay and duration | Two signed 32-bit tick counts. Delay 0–1,728,000 and duration 1–1,728,000 |
| Type 1 tail | Minimum XYZ then maximum XYZ, six IEEE 754 doubles. Each minimum is strictly less than its maximum |
| Type 2 tail | XYZ as three IEEE 754 doubles followed by a 32-bit float scale from 0.125 to 32 |

Coordinates must be finite with absolute X and Z at most 30,000,000 and absolute Y at most 4,096. No trailing bytes. Age starts at zero on the first tick after receipt. Both time and zone bounds include the lower bound and exclude the upper bound. The first matching zone wins. Models render within 128 blocks. A new snapshot replaces the old one. Reconfiguration, level change and disconnect clear the scene. See [pack layout and example packets](ClientMod/HANDOFF.md#sending-a-scene).

### Scene v2

Send binary custom payloads on `projectcardinal:scene_v2` during play, after verification, mod approval and successful pack application. Check the connection's advertised channels. Use v1 for legacy clients only if the desired scene can be represented there. Link v2 feature mask `07` is unchanged and does not by itself advertise scene v2. Once the first v2 snapshot commits, the client ignores v1 for the rest of this level. See the [dungeon guide](SAODungeonServer/SCENES.md) and [reference encoder](Cardinal/scenes.js).

Each payload is at most 8,192 bytes. Integers and IEEE 754 floats are big-endian. `u` means unsigned, `i` signed and `f` floating point. Strings use one u8 length followed by that many ASCII bytes. IDs match `[a-z0-9_-]{1,64}`. This applies to the instance, zone, hologram and asset names. Only the global shader may be empty, meaning no global effect. Dimensions have the v1 format. Coordinates are three f64 values in X, Y, Z order with the same limits as v1. Reject non-finite values and trailing bytes.

**Common header** — `u8 version=2, u8 opcode, i32 revision, string instanceId`. Revisions start at 1 and increase per player link across instance changes. Each operation consumes one revision. All pages of a single sync use the same revision. Re-link before exceeding 2,147,483,647.

| Opcode | Payload after header | Meaning |
|---|---|---|
| 0 | u16 page, u16 pages, string dimension, string global, u16 transitionTicks, u8 count, entries | Start or continue a complete replacement |
| 1 | string global, u16 transitionTicks | Set or clear default ambience |
| 2 | One entry including its type | Insert or replace that ID, restarting only its timer |
| 3 | string id | Remove one zone or hologram |
| 4 | string zone, string shader, u16 transitionTicks | Change one zone's effect, preserving geometry, priority and timer |
| 5 | No payload | Clear the instance immediately |

**Entry prefix** — `u8 type, string id, string asset, i32 delayTicks, i32 durationTicks`. The ID is unique across both kinds within the snapshot. An update cannot change an ID's kind. Both tick counts are 0–1,728,000. Zero duration means persistent. Start at tick zero on commit or upsert. The interval includes the start and excludes the end. Expired IDs stay registered until removed or replaced.

| Type | Remaining fields | Client behavior |
|---|---|---|
| 1 | XYZ from, XYZ to, i16 priority, u16 transitionTicks | Each minimum is strictly less than its maximum. Include minima, exclude maxima. Highest priority wins, then smallest ASCII ID. Skip missing effect files and fall back to the global shader. |
| 2 | XYZ position, f32 scale, f32 rx, f32 ry, f32 rz | Scale 0.125–32. Euler XYZ angles in degrees from −360 to 360. Show up to 128 nearest available item displays within 128 blocks, breaking ties by ID. |

Transition length is 0–200 client ticks. A nonzero transition eases through a brief dim with the effect swap at midpoint. Zero or one tick switches immediately. Returning to no effect can use the outgoing fade. Zero Distortion Effects disables transitions. Shader IDs resolve to `assets/projectcardinal/post_effect/<id>.json`, model IDs to `assets/projectcardinal/items/<id>.json`. No executable shader source, file paths or URLs travel in these messages.

**Ordering and recovery** — Send 1–128 pages in order from page 0. All pages repeat identical metadata. Non-final pages carry 32 entries, the last carries 1–32, or zero for a single page with no objects. Maximum 4,096 entries. The client stages a single replacement for up to 600 client ticks while continuing the previous scene. A newer sync can supersede it. The last valid page commits the whole snapshot and starts its timers. The dimension must match the actual client level.

Send edits only after the final page, on the same instance with the next consecutive revision. The client ignores stale, malformed or out-of-scope edits. A matching clear or a fresh sync may advance past missed revisions. On delivery failure, send a new full sync at a higher revision and replay current encounter overrides. There is no application-level acknowledgement. Disconnect, reconfiguration and level replacement discard visuals and staging. Resend after the destination level and pack are ready.

Example bytes for changing `boss_room` in `run_1` to `ice` over 40 ticks at revision 2 are `0204000000020572756e5f3109626f73735f726f6f6d036963650028`.

## Stage v1

These optional play channels supplement scene v2. Each body is one UTF-8 JSON object without a length prefix inside the Minecraft custom payload. Send after approval and successful pack application. Use the [full example](SAODungeonServer/example-scene/stage.json) or start with this packet.

```json
{"v":1,"revision":1,"world":"minecraft:overworld","floor":"Floor 99","lock":1,"environment":{"fog":"#94272c","time":18000},"objects":[{"id":"gate","at":[400,5,300],"model":"xyz","action":"inspect"}]}
```

**Server → client** uses `projectcardinal:stage` with a maximum of 30,000 bytes. Each snapshot replaces the previous presentation, resets elapsed ticks, removes old displays, clears target lock and restarts any camera track. Use increasing positive integer revisions per approved session. The client ignores stale revisions for its active level and snapshots for other dimensions. Send a fresh snapshot after switching worlds. An envelope containing just `v`, `revision` and `world` clears Stage content. Scene v2 has its own lifecycle.

Use plain text up to 128 characters, short labels where possible, lowercase IDs matching `[a-z0-9_-]{1,64}`, finite coordinates in XYZ order and 20 ticks per second. Each action ID must be unique across skills, buttons and projections. Use 1 for an enabled flag and 0 for disabled.

| Field | Behavior |
| --- | --- |
| `floor`, `title`, `quest`, `notice` | HUD labels and a temporary notification |
| `stamina`, `combat`, `safe`, `lock` | Stamina fraction and flags for combat, safe zone and hostile mob lock |
| `party`, `skills` | Up to eight entries each. Party has name and hp. Skills have id, name and initial cooldown in ticks. |
| `panels`, `open` | Up to 16 pages with id, title and up to 48 rows. Each row has label, optional inventory slot index and optional action ID. Set open to a custom page ID. |
| `environment`, `zones` | Global settings with up to 64 zone overrides. Each has id, from inclusive, to exclusive, optional integer priority and the overridden fields. Highest priority wins, then lowest ID. |
| `objects` | Up to 128 extra displays. Each needs id, at and either text or a model ID. |
| `camera` | Up to 64 points with strictly increasing integer tick (0–2147483646), at, yaw and pitch in degrees, optional line and sound. The last tick sets duration at 20 ticks/s. Neuron exits camera playback if a required chunk is absent. Plain tracks remain optional. |
| `ultimate` | Optional boolean. True always disables skipping. Ultimates and directed cinematics require at least two keys starting at zero. Reduced motion holds the first viewpoint during mandatory tracks. Death, replacement and teardown end playback. Combat remains server-authoritative. |
| `cinematic` | Optional. Game node input is `{"id":"city_v1","skip":"after_first","protect":true}`. Use `always` for optional, `never` for mandatory or `after_first` to consult the persistent per-player record. Ultimates accept only `never`. Brain sends `{"id":"city_v1","skippable":false,"protect":true}` to Paper and Neuron. Protection defaults off and never applies to optional replays. Directed frames reserve 40 of the 30000 bytes for scheduling. |
| `startGameTick` | Optional server world game time, independent of daylight. Only Paper adds this field after preflight. Neuron delays early frames, rejects starts over 100 ticks in the future and advances late arrivals. Absent means start on receipt. |
| `trail`, `impact` | Particle IDs for swings and hits |

Environment colors use `#RRGGBB` for fog, skyColor, water and light. Use fogEnd in blocks, time in day ticks, light with brightness from 0 to 95 for a screen tint, sky of overworld, void or end, and weather of clear, rain or snow. Shader fields name pack post effects under `assets/projectcardinal/post_effect/`. The underwater override takes precedence when submerged. Otherwise use shader, falling back to scene v2. Optional bloom and distortion name further effect passes. Reduced motion suppresses distortion. For the Floor 99 sample leave shader unset to keep scene v2 edits visible.

The supported client keeps the player's Iris selection local. After world rendering, Neuron moves the verified server's resolved effects to the end of the post-processing list in primary, bloom, distortion order, removing duplicates. The HUD follows. This rule concerns valid, loaded Minecraft post-effects. It does not stack two complete Iris packs, bypass reduced motion, or attest to pixels on a modified client.

The client blends only first-person hand and held-item pixels with their color immediately before the server passes. The final mix is 35% processed and 65% original. Depth coverage follows the rendered geometry and leaves the world at full strength. The server sends the same stage and scene payloads. Keep essential warnings on the HUD, independent of held-item tint.

The music and ambience fields crossfade looping sound events from `assets/projectcardinal/sounds.json`. Volume is 0 to 1. Use sound for a one-shot event on area entry, when a display appears or on a camera keyframe. Environment particles, object particle, trail and impact support ash, flame, snow, spark, petal, mist, soul, crit and rain.

Display options include start and duration in ticks, radius up to 128 blocks, scale from 0.125 to 12, billboard, text opacity, spin in degrees per second, bob in blocks and a period of 4 to 12,000 ticks. Set end for a round trip, follow to an entity ID for relative coordinates, lod for a model beyond 32 blocks, or frames to up to 16 objects with a model ID each. An action can be requested within six blocks with line of sight. Recheck range on the game node.

**Client → server** uses `projectcardinal:action` with a maximum of 256 bytes. A request such as `{"revision":1,"action":"inspect"}` contains only the revision and advertised action ID. Neuron waits four ticks between sends. Brain rejects unknown IDs, stale revisions and intervals below 175 ms. A repeated request may still arrive later. Enforce gameplay permissions and idempotency for rewards on the server.

**Private node interface** uses the signed HTTP data envelope from the [handoff](ClientMod/HANDOFF.md). POST under `/internal/neuron/`. Only the game node knows the connected UUID, lease and challenge nonce. The client receives the decoded frame bytes.

| Route | Request data | Result |
| --- | --- | --- |
| admit | uuid, username | Main admission or prepared transfer claim. Returns lease. |
| prepare | uuid, lease, target | One-use transfer for main or dungeon with expiresInMs. Brain keeps the ticket. |
| release | uuid, lease | Release only the current lease. A pending transfer can still complete. |
| stage | uuid, nonce, definition | channel, revision, Base64 frame. Brain supplies v and revision. |
| action | uuid, nonce, request | kind and action. Rejects invalid sessions and unavailable actions. |

## Weapon mastery v2

### Optional visual fields

The existing graph and purchase contract remain authoritative. A weapon tree and each of its visible nodes may carry a `style` object. Each General track may have a `style` plus a `styles` map keyed by canonical one-based slot numbers as strings. A local override inherits omitted fields from the tree or track. A supplied effects list replaces the prior list. Omitted visuals use legacy glyphs. Older clients ignore presentation fields.

~~~json
{
  "style": {"item":"minecraft:rabbit_foot","texture":"agility","holder":"#64EBBD"},
  "styles": {"1":{"effects":["Passive • Movement"]},"2":{"label":"Light Step","holder":"#A0F1D8"}},
  "nodes":[[16,0,0],[29,0,1]]
}
~~~

The example is a fragment of a General track. Third and later numbers in each cell are prerequisites. Slot 1 starts at the origin and slot 2 requires slot 1. Weapon dependencies remain stable ID lists. Newly discovered uniques never include prerequisites. Only visible nodes are decorated. The 16 KiB limit includes presentation.

| Optional key | Meaning |
|---|---|
| item | Vanilla item ID with `minecraft:` prefix and 1–64 lowercase ASCII letters, digits, underscores or hyphens. Unknown or air falls back to a shard. |
| texture | Same 1–64 character stem without namespace or extension. Resolves to `assets/projectcardinal/textures/gui/skills/<stem>.png` inside the active resource pack. Use square transparent pixel art. A missing resource falls back to the item. |
| holder | Six RGB hex digits after a hash. Used on node holders and links. Selection and ownership cues remain local. |
| label | Optional display name. Keep short for small screens. |
| effects | Up to four lines of informational text. Labels and individual lines allow 1–80 characters with no controls or formatting codes. No gameplay execution. |

Configure [skill appearance](Cardinal/skill-appearance.json) before starting Brain. The `items` dictionary maps old icon keys to vanilla IDs. `skills` uses actual weapon node IDs. `tracks`, `slots` and `trees` select defaults and overrides. Place art under `Resources/textures/gui/skills`, rebuild the scene pack, publish it with its updated hash and reload the link. The example pack includes a winged shoe. For Agility the server sends a rabbit foot as its fallback. Do not change occupied slot numbers or stable IDs without migrating saved ownership.

### Optional vitals v1 feedback

Use the existing verified `projectcardinal:vitals` snapshot with optional `xp` (integer 0–2147483647) and `feedback`. Keep sending the current health, XP and party data with each snapshot. See [the server examples](ClientMod/CLIENT_BOUNDARIES.md). A higher XP total or level compared with the previous sample, higher weapon mastery, local XP or health loss reveals personal vitals for 100 gameplay ticks. The baseline snapshot does not trigger a gain. Danger at or below 20% pins them. The global HUD preference takes precedence.

~~~json
{"hp":925,"maxHp":1200,"level":7,"xp":180,"feedback":{"id":42,"left":90,"right":0,"ticks":12,"pulseMs":80}}
~~~

All five feedback integers are required. ID increases from 1 to 2147483647 within a link. Left and right range from 0 to 100 percent of local trigger strength. The requested duration is 1–40 ticks converted to elapsed time (50 ms per tick), with a 250 ms gap after the effect. Pulse duration is 0–200 ms. Stale and overlapping cues are dropped without queueing. The client clears overrides on menu entry, loss of focus or link closure. Local rumble, strength and server feedback switches take precedence. This is a best-effort output and carries no gameplay authority.

The authenticated UUID owns one character. Weapon lines can all advance together. Neuron ignores legacy stage fields `characters`, `character` and `choose`.

**Server → client** uses `projectcardinal:mastery` with a maximum of 16,384 bytes of UTF-8 JSON. Each complete snapshot has its own monotonically increasing sequence per approved link. The client also reads v1 label-based snapshots. Use v2 for prerequisite IDs, icons and unique skills. The illustrative Life tree below forks at Seed and converges at Bloom. Even with both parents learned, Bloom stays locked until level 10.

```json
{"v":2,"sequence":1,"trees":[{"id":"life","name":"Life","level":7,"xp":20,"nodes":[
  {"id":"seed","name":"Seed","at":0,"unlocked":true,"icon":"sun","description":"Start here.","requires":[]},
  {"id":"stem","name":"Stem","at":5,"unlocked":true,"icon":"wing","description":"First branch.","requires":["seed"]},
  {"id":"root","name":"Root","at":7,"unlocked":true,"icon":"rock","description":"Second branch.","requires":["seed"]},
  {"id":"bloom","name":"Bloom","at":10,"unlocked":false,"icon":"star","description":"Combine both branches.","requires":["stem","root"]}
]}]}
```

Use at most 16 trees with distinct IDs and 32 nodes per tree. Level ranges from 0 to 1000 and remaining XP from 0 to 99, zero at cap. Each tree has unique node IDs. Neuron calculates positions from dependencies and ignores old x and y hints. For ordinary nodes, at is the minimum weapon level and requires lists up to eight direct parent IDs within the same tree. All parents are required. A root has an empty list. Neuron places each child one column to the right of its deepest parent. The server computes unlocked and remains authoritative. Packet order does not affect the prerequisite relationships. Cycles and unresolved edges invalidate the snapshot. Use short local icon keys. Unknown icons get a generic crystal. Only an owned hidden node may include `unique:true`. Omit at and requires on every unique, even after discovery. Older clients that require those fields should update with the bridge. Never send undiscovered nodes, hint placeholders, trigger conditions or links to them.

Signed node request `POST /internal/neuron/mastery` takes uuid and nonce for a refresh. A training report adds weapon and an increasing positive hit sequence. The hit counter is separate from the outgoing snapshot sequence. Only the trusted game node may pass the optional feat for a qualifying hit. Brain calculates XP and ownership, then returns the channel and Base64 frame. The client has no grant or XP channel. See [the operator rules](ClientMod/HANDOFF.md#connected-skill-maps-and-hidden-uniques).

### General attributes

A mastery v2 snapshot may also contain a `general` object. Older snapshots open the first weapon track. The whole frame still fits in 16,384 bytes. A minimal fork and join looks like this.

```json
{"points":1,"next":15,"tracks":[{"id":"agility","name":"Agility","bonus":"+1% movement speed","nodes":[[10,0,0],[20,-10,1],[20,10,1],[30,0,2,3]],"owned":[1,2]}]}
```

Each slot contains signed x and y coordinates in tenths of a cell, then one to four parent slots in the same branch. Slot numbers start at 1. Parent 0 is the free shared origin. Other parents must precede the child. Coordinates are distinct within the map, in the range −200 to 200. The client accepts 1–8 tracks and 1–12 slots per track. The shipped six tracks each have ten slots. `points` is the unspent balance. `next` is the number of combined weapon levels until another point, or 0 at cap.

**Client → node** sends up to 256 UTF-8 bytes on `projectcardinal:action`. A purchase uses the latest mastery sequence and a single slot.

```json
{"upgrade":{"sequence":23,"id":"agility","node":3}}
```

Route this directly to signed `POST /internal/neuron/mastery` with the authenticated uuid, nonce and nested upgrade. It works without a stage. Never forward client training reports, amounts or identity fields. Brain checks the current sequence, ownership, prerequisites and points. It saves before acknowledging. The returned mastery frame advances the sequence and contains `general.accepted` plus refreshed ownership and balance, even for rejected or stale selections. Refresh and hit frames omit the acknowledgement. The bridge applies the confirmed bonuses described in [the handoff](ClientMod/HANDOFF.md#connected-skill-maps-and-hidden-uniques).

## Status v1

**Server → client** uses `projectcardinal:vitals`, up to 16,384 UTF-8 bytes. Send a full replacement after pack acceptance. An empty versioned object restores defaults. Disconnect, reconfiguration or level replacement also clears the snapshot. Status changes never reset an intro, scene, lock or skill tree. Optional `stunTicks` is an integer from 0 through 72000 giving the remaining stun duration in game ticks. Positive values show the lightning badge. Each replacement must carry the remaining time if still stunned. Zero, omission, expiry or leaving the level clears it.

```json
{"v":1,"hp":3595,"maxHp":4000,"level":16,"clock":17000,
 "party":[{"name":"Reed","hp":82,"maxHp":100},{"name":"Lumen","hp":0.46}],
 "cursors":[{"uuid":"12345678-1234-1234-1234-123456789abc","kind":"criminal"}]}
```

Use the signed `POST /internal/neuron/vitals` route with uuid, nonce and definition. Brain adds v and returns channel and Base64 frame. Pass the decoded bytes through the verified Minecraft connection. Send only on changes. Omit self HP and level to follow Minecraft. HP must be between zero and maxHp inclusive. Maximum defaults to 1 for fractional bars. Party contains up to eight teammates and falls back to Stage party data when omitted. Send an empty array to clear the party. Use a 0–23999 tick clock reading with 0 at 06:00. It advances with the Overworld clock independently of cosmetic time overrides.

Cursor overrides use up to 128 entity UUIDs and the kinds player, criminal, npc, monster or boss. They apply only to living entities in view within 40 blocks. The client skips spectators, invisible entities and blocked sight lines. It uses local classification where an override is absent.

## Wardrobe and installation

The optional play channel `projectcardinal:install` carries exactly four unsigned bytes [1, required, loaded, canon]. Counts satisfy 0 ≤ loaded ≤ required ≤ 16. Canon is 0 or 1. The linked Paper bridge sends the initial counts at join and a new count for each distinct successful pack application. A pending count blocks play. Failure disconnects. Old clients may ignore this channel. Keep required Minecraft pack pushes, per-session readiness and death policy on the server. Never infer successful application from cache entries. Pack offers still require v2 trust, HTTPS and a hash.

Stage v1 supports the following optional fields within its existing 30,000-byte limit. Use a complete snapshot with a new revision. Missing appearances remove the previous ones.

~~~json
{
  "world":"minecraft:overworld",
  "avatars":[{"uuid":"12345678-abcd-abcd-abcd-123456789abc",
    "slots":{"head":"wayfarer","back":"tidecloak"},"weapon":"claymore",
    "pose":{"right":[{"tick":0,"rotate":[0,0,0]},{"tick":12,"rotate":[-90,0,15]},{"tick":24,"rotate":[0,0,0]}]}}],
  "panels":[{"id":"vendor","template":"shop","title":"Wayfarer supplies","rows":[
    {"label":"Return crystal","model":"crystal","price":80,"action":"buy_return"}]}]
}
~~~

Up to 32 unique lowercase UUIDs. Slot names are head, back, chest, waist, left and right. Weapon overrides are sword, claymore, axe and thrust. Optional pose bones are head, chest, left, right, left_leg and right_leg. Each uses 2–32 strictly increasing integer ticks in [0,2400] with local additive XYZ rotations in degrees [-180,180]. Smooth interpolation runs at 20 ticks/s. Outside the keys normal poses apply. Set cinematicObjects to true for camera-only stage objects. Skipping the movie clears those objects. Gameplay must function when poses or movies are disabled.

Panel templates are shop (each row needs integer price 0–999999999 in Col), quest and party (integer percent 0–100), and dialogue (plain label and optional action). Templates may include a row model. Frame actions retain the normal revision and cooldown checks. Validate every cost independently on the game node. Keep offers in the label when supporting older clients which lack price presentation.

Skill style.model and template row.model select projectcardinal:items/<id>.json by asset ID, with no client-provided paths. A skill model takes precedence over its pixel texture, then the item fallback. A present but malformed model may display the game's missing asset marker. See [sample stages](SAODungeonServer/encounter.js) and [operator instructions](ClientMod/WARDROBE.md).
