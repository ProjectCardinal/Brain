# Public Neuron protocol for Minecraft Java 26.4

**Link version 2 · Mod inventory version 1 · Scene versions 1 and 2**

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

## Planned gameplay extensions

The following features are proposals and are outside the v2 handshake.

## Remember
The Fabric mod **ONLY** talks to **SAOMainServer** / **SAODungeonServer** over standard Minecraft Plugin Messaging Channels.
It has **zero** knowledge of Cardinal's IP, port, or shared secret.

## Features
1. **SAO HUD & Inventory Retexture** — Clean health bar, floor indicator, Col display, status icons.(Hypixel Skyblock*(Skyhanni) Based)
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
