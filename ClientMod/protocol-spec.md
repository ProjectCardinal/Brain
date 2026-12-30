# Public Neuron protocol for Minecraft Java 26.4

**Link version 2 · Mod inventory version 1 · Scene versions 1 and 2 · Stage version 1 · Weapon mastery versions 1 and 2 · Status version 1**

Independent hosts can implement this protocol without a central registry, a ProjectCardinal account or an issued certificate. Any compatible implementation can advertise and use it. Trust on first use remembers a network's identity for a local cartridge. It cannot establish who operates a new server, whether the software is genuine or whether a player has an unmodified client. Compare the network ID with the host over an independent channel if needed. Always enforce game permissions on the server.

[Operator guide and reference adapter](HANDOFF.md) · [Client source](https://github.com/ProjectCardinal/Neuron/pull/1) · [Player setup](README.md)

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

The new client requires v2. Brain can still sign legacy v1 challenges for old bridges. Do not downgrade a v2 configuration or use the legacy one-byte greeting with this client.

## Mod inventory

Channel `projectcardinal:mods`, configuration, client → game node. Every frame starts with `01`, a zero-based unsigned 16-bit big-endian index and an unsigned 16-bit big-endian total frame count. The remainder is one UTF-8 JSON array. No inner length. A single frame starts with `01 00 00 00 01`.

```json
[{"id":"neuron","name":"Neuron","version":"26.4"}]
```

Each object has exactly those three string fields. IDs match `^[a-z][a-z0-9_-]{0,63} and must be unique across the report. Names and versions are nonblank and at most 128 UTF-16 code units each. Neuron sorts by ID. Maximum 30,000 bytes per frame, 128 frames and 2,048 mods. Expect 16 mods in each non-final frame and 1–16 in the final frame. Reject out-of-order, duplicate, truncated or inconsistent frames. Keep one receiver per configuration and discard it on failure. See the [policy and timeout rules](HANDOFF.md#applying-the-mod-policy).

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

Coordinates must be finite with absolute X and Z at most 30,000,000 and absolute Y at most 4,096. No trailing bytes. Age starts at zero on the first tick after receipt. Both time and zone bounds include the lower bound and exclude the upper bound. The first matching zone wins. Models render within 128 blocks. A new snapshot replaces the old one. Reconfiguration, level change and disconnect clear the scene. See [pack layout and example packets](HANDOFF.md#sending-a-scene).

### Scene v2

Send binary custom payloads on `projectcardinal:scene_v2` during play, after verification, mod approval and successful pack application. Check the connection's advertised channels. Use v1 for legacy clients only if the desired scene can be represented there. Link v2 feature mask `07` is unchanged and does not by itself advertise scene v2. Once the first v2 snapshot commits, the client ignores v1 for the rest of this level. See the [dungeon guide](../SAODungeonServer/SCENES.md) and [reference encoder](../Cardinal/scenes.js).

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

These optional play channels supplement scene v2. Each body is one UTF-8 JSON object without a length prefix inside the Minecraft custom payload. Send after approval and successful pack application. Use the [full example](../SAODungeonServer/example-scene/stage.json) or start with this packet.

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
| `camera` | Up to 64 ordered keyframes with increasing integer tick from 0 through 2400, at, yaw and pitch in degrees, optional line and sound. Camera movement stays within 32 blocks of the player. Players can skip or disable the track. |
| `trail`, `impact` | Particle IDs for swings and hits |

Environment colors use `#RRGGBB` for fog, skyColor, water and light. Use fogEnd in blocks, time in day ticks, light with brightness from 0 to 95 for a screen tint, sky of overworld, void or end, and weather of clear, rain or snow. Shader fields name pack post effects under `assets/projectcardinal/post_effect/`. The underwater override takes precedence when submerged. Otherwise use shader, falling back to scene v2. Optional bloom and distortion name further effect passes. Reduced motion suppresses distortion. For the Floor 99 sample leave shader unset to keep scene v2 edits visible.

The music and ambience fields crossfade looping sound events from `assets/projectcardinal/sounds.json`. Volume is 0 to 1. Use sound for a one-shot event on area entry, when a display appears or on a camera keyframe. Environment particles, object particle, trail and impact support ash, flame, snow, spark, petal, mist, soul, crit and rain.

Display options include start and duration in ticks, radius up to 128 blocks, scale from 0.125 to 12, billboard, text opacity, spin in degrees per second, bob in blocks and a period of 4 to 12,000 ticks. Set end for a round trip, follow to an entity ID for relative coordinates, lod for a model beyond 32 blocks, or frames to up to 16 objects with a model ID each. An action can be requested within six blocks with line of sight. Recheck range on the game node.

**Client → server** uses `projectcardinal:action` with a maximum of 256 bytes. A request such as `{"revision":1,"action":"inspect"}` contains only the revision and advertised action ID. Neuron waits four ticks between sends. Brain rejects unknown IDs, stale revisions and intervals below 175 ms. A repeated request may still arrive later. Enforce gameplay permissions and idempotency for rewards on the server.

**Private node interface** uses the signed HTTP data envelope from the [handoff](HANDOFF.md). POST under `/internal/neuron/`. Only the game node knows the connected UUID, lease and challenge nonce. The client receives the decoded frame bytes.

| Route | Request data | Result |
| --- | --- | --- |
| admit | uuid, username | Main admission or prepared transfer claim. Returns lease. |
| prepare | uuid, lease, target | One-use transfer for main or dungeon with expiresInMs. Brain keeps the ticket. |
| release | uuid, lease | Release only the current lease. A pending transfer can still complete. |
| stage | uuid, nonce, definition | channel, revision, Base64 frame. Brain supplies v and revision. |
| action | uuid, nonce, request | kind and action. Rejects invalid sessions and unavailable actions. |

## Weapon mastery v2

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

Signed node request `POST /internal/neuron/mastery` takes uuid and nonce for a refresh. A training report adds weapon and an increasing positive hit sequence. The hit counter is separate from the outgoing snapshot sequence. Only the trusted game node may pass the optional feat for a qualifying hit. Brain calculates XP and ownership, then returns the channel and Base64 frame. The client has no grant or XP channel. See [the operator rules](HANDOFF.md#connected-skill-maps-and-hidden-uniques).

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

Route this directly to signed `POST /internal/neuron/mastery` with the authenticated uuid, nonce and nested upgrade. It works without a stage. Never forward client training reports, amounts or identity fields. Brain checks the current sequence, ownership, prerequisites and points. It saves before acknowledging. The returned mastery frame advances the sequence and contains `general.accepted` plus refreshed ownership and balance, even for rejected or stale selections. Refresh and hit frames omit the acknowledgement. The bridge applies the confirmed bonuses described in [the handoff](HANDOFF.md#connected-skill-maps-and-hidden-uniques).

## Status v1

**Server → client** uses `projectcardinal:vitals`, up to 16,384 UTF-8 bytes. Send a full replacement after pack acceptance. An empty versioned object restores defaults. Disconnect, reconfiguration or level replacement also clears the snapshot. Status changes never reset an intro, scene, lock or skill tree. Optional `stunTicks` is an integer from 0 through 72000 giving the remaining stun duration in game ticks. Positive values show the lightning badge. Each replacement must carry the remaining time if still stunned. Zero, omission, expiry or leaving the level clears it.

```json
{"v":1,"hp":3595,"maxHp":4000,"level":16,"clock":17000,
 "party":[{"name":"Reed","hp":82,"maxHp":100},{"name":"Lumen","hp":0.46}],
 "cursors":[{"uuid":"12345678-1234-1234-1234-123456789abc","kind":"criminal"}]}
```

Use the signed `POST /internal/neuron/vitals` route with uuid, nonce and definition. Brain adds v and returns channel and Base64 frame. Pass the decoded bytes through the verified Minecraft connection. Send only on changes. Omit self HP and level to follow Minecraft. HP must be between zero and maxHp inclusive. Maximum defaults to 1 for fractional bars. Party contains up to eight teammates and falls back to Stage party data when omitted. Send an empty array to clear the party. Use a 0–23999 tick clock reading with 0 at 06:00. It advances with the Overworld clock independently of cosmetic time overrides.

Cursor overrides use up to 128 entity UUIDs and the kinds player, criminal, npc, monster or boss. They apply only to living entities in view within 40 blocks. The client skips spectators, invisible entities and blocked sight lines. It uses local classification where an override is absent.

## Planned gameplay extensions

The following features are proposals and are outside the v2 handshake.

## Remember
The Fabric mod **ONLY** talks to **SAOMainServer** / **SAODungeonServer** over standard Minecraft Plugin Messaging Channels.
It has **zero** knowledge of Cardinal's IP, port, or shared secret.

## Features
1. Remaining inventory and HUD work includes a full container skin, Col and additional status icons.
2. **Anti-Paralysis example for Keystroke Capture**:
   - Server sends `projectcardinal:status` payload (`PARALYZED`, `requiredPresses`, `durationTicks`).
   - Client listens for **Spacebar** edge presses (ignore key-repeat held spam!).
   - Client batches press counts every **250ms** and sends `projectcardinal:struggle` packet to SAOMainServer.
   - SAOMainServer rate-limits (max ~18 presses/sec) to block macros/auto-clickers, then forwards verified count to Cardinal.
   - Cardinal updates `anti_paralysis` mastery XP and returns cleared state when threshold is met.


## 3. Authorization-gated System Panel (planned)

The complete UI and security design lives in [`NEURON_SYSTEM_PANEL.md`](NEURON_SYSTEM_PANEL.md). The protocol below is a conceptual contract; message IDs and codecs must be finalized with the Paper bridge before implementation.

### Server-to-client messages

- `projectcardinal:system_panel_open` — opens the panel and supplies a sanitized, session-bound descriptor: display identity, permitted categories, registered action IDs, labels, argument schemas, confirmation requirements and an expiry/revision.
- `projectcardinal:system_panel_update` — replaces or patches the descriptor after permissions, server context or available actions change.
- `projectcardinal:system_panel_close` — closes the panel and invalidates its current descriptor.
- `projectcardinal:system_action_result` — returns a request ID, status, safe display message and updated panel revision. Never return internal credentials, Cardinal endpoints or private authorization claims.

### Client-to-server messages

- `projectcardinal:system_action_request` — submits only a registered action ID, schema-validated arguments, request ID and descriptor revision. The client must not send a role, authority level, permission claim or trusted player identity.
- `projectcardinal:system_panel_request` — asks the connected Paper node to refresh the currently available descriptor; it does not query Cardinal directly.

### Required handling

1. The connected Paper node derives the player UUID/session from the Minecraft connection, not from packet fields.
2. Paper checks that the action ID was advertised for the active session, validates arguments, current world/server/instance context, expiry, cooldown and request replay state.
3. Any action that creates or modifies persistent player/item/currency/permission state is authorized and committed through the authenticated Paper-to-Cardinal bridge. Cardinal remains the source of truth.
4. Paper returns a sanitized result to Neuron. A UI action is never considered successful until the server reports success.
5. Revalidate on every action. A stale panel, hidden button, old descriptor or forged packet must not preserve access after authorization is revoked.

**The client has no Cardinal address, token, shared secret, HTTP route or database access. Plugin messaging is carried by the active Minecraft connection; do not create a direct Neuron-to-Cardinal channel.**
