# Neuron 26.4 integration handoff

Client implementation and tests live in [ProjectCardinal/Neuron](https://github.com/ProjectCardinal/Neuron/pull/1). Brain maintains this handoff, the [installation guide](README.md), the [menu audit](MENU_AUDIT.md) and the [protocol notes](protocol-spec.md).

## What runs where

| Component | Responsibility | Status |
| --- | --- | --- |
| Fabric | Menu, local directory, challenge, proof verification and pack policy | Implemented |
| Private Brain | Check the owning node, sign the challenge, evaluate one inventory per link, audit decisions | Implemented, opt-in |
| Game node helpers | Collect mod frames and encode timed scenes | [Cardinal/neuron.js](../Cardinal/neuron.js) provides the Node reference implementation |
| Paper bridge | Tie the channel to the authenticated Minecraft connection, claim and release sessions, offer packs | Reference adapter in [Cardinal/client.js](../Cardinal/client.js), Paper plugin pending |
| Velocity | Forward configuration traffic on the same authenticated connection | Requires integration testing |

The link authenticates the configured operator to this client. It grants no roles or gameplay permissions. A modified client can bypass its own menus. The server must still enforce every permission and never accept client-supplied identity. Keep Brain private. Never share a node secret, signing key or private service URL with Neuron.

## Operator setup

1. On the private Brain host, run `node scripts/neuron-key.js /private/path/cardinal.neuron.pem` once from the repository root. Use a protected directory outside the checkout. The script refuses to overwrite a key and prints only the Base64 public pin. On Windows restrict access to the private file to the service account.
2. Set `NEURON_KEY_FILE` to the private file path, configure `CARDINAL_SHARED_SECRET`, and disable both `DEV` and `DEVENV`. Restart Brain. Signing is disabled without a key, in unsigned mode or in development mode. A malformed configured key stops startup. Replacing a key requires distributing the new pin.
3. Give clients the public pin and the public Velocity address via a trusted channel. See [installation](README.md). Never use a backend node address in the directory.
4. Pin and test the Paper and Velocity builds before deployment. The bridge needs configuration-phase plugin messages in both directions and must hold configuration open while it awaits the response. A play-phase join listener alone is too late.

## Wire contract

Use Minecraft custom payload channel `projectcardinal:link` during **configuration**. Bytes below are the entire plugin message after the channel identifier, with no JSON, UTF prefix or inner length. The first byte is protocol 1 for Neuron 26.4.

| Direction | Bytes | Meaning |
| --- | --- | --- |
| Paper → client | `01` | Begin once |
| Client → Paper | `01` + 32 random bytes | Fresh challenge |
| Paper → client | `01` + 64 raw Ed25519 signature bytes | Server proof |

1. Derive the UUID and username from the online-mode profile forwarded by the trusted proxy. For a first visit create the player with only those two fields. Claim the session via `POST /players/:uuid/join` with the bridge's own node, or consume the existing single-use transfer token for a backend switch. Respect a 409 conflict. Do not overwrite another node's ownership.
2. For a Neuron client advertising the channel, send the begin frame. Reject wrong sizes or versions and allow one outstanding request per configuration. Do not delay ordinary clients if the server supports vanilla. Neuron requires proof within 15 seconds of configuration start, before any pack push or finish packet.
3. Pass only the authenticated UUID and validated challenge to the server adapter. Use a short asynchronous timeout and discard late results on connection change. The reference call is `await cardinal.neuronLink(uuid, frame)`, where `cardinal` is a signed [createClient](../Cardinal/client.js) configured for `main` or `dungeon`. Port this adapter into the Paper plugin. The private request is `POST /internal/neuron/link` with the exact signed envelope below.

```json
{"data":{"uuid":"12345678-1234-1234-1234-123456789abc","nonce":"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f","protocol":1,"version":"26.4"}}
```

Use [Brain's existing signed headers](../Cardinal/auth.js) with the exact body bytes. The node header must match the player's current owner. Errors include 400 for invalid fields, 403 for bad authentication or node, 404 for an unknown player, 409 for ownership mismatch and 503 when signing is disabled. On any failure close the pending link. Never forward Brain diagnostics to the client.

4. Brain signs ASCII `projectcardinal:link/v1/26.4/<lowercase-hyphenated-uuid>/<64-lowercase-hex-nonce>` with no newline. Decode the JSON response's `signature` from Base64, prefix it with byte 1 and send it only to that connection. The audit event `neuron.link_issued` records issuance, not a completed login. No new database migration or persistent client role is required.
5. Send resource packs only **after** proof, preferably in play. Disable any automatic pre-link pack push. Offer a trusted HTTPS ZIP with its lowercase SHA-1. Neuron automatically accepts valid offers from a verified server. Tell players about this before they pin the operator. Check Minecraft's pack status and disconnect on a required pack failure. Keep normal server-side routing within Velocity. Minecraft transfer packets to another address are blocked.
6. On reconfiguration repeat the exchange with a fresh nonce. On failure or disconnect, release a claimed session with the existing quit flow only if that connection still owns it. Never release a session already transferred to another backend.

## Mod inventory and scene messages

These channels describe the client in [Neuron PR #1](https://github.com/ProjectCardinal/Neuron/pull/1). The Paper bridge must implement both sides of its connection lifecycle. Brain returns a policy decision. The game node must enforce that decision and send scene packets.

**Configuration, client to server** — After proof, collect `projectcardinal:mods` frames per connection. Each starts with version byte 1, a zero-based unsigned 16-bit frame index and an unsigned 16-bit frame count, both big-endian. The remaining bytes are a UTF-8 JSON array of objects containing `id`, `name` and `version`. Expect up to 16 entries per frame and 2,048 total. Reject inconsistent, missing or duplicate frames and reset on reconfiguration. Treat this report as client-supplied information. Enforce gameplay rules on the server.

### Applying the mod policy

Set the optional `NEURON_BLOCKED_MODS` environment variable on Brain to comma-separated Fabric IDs, for example `example_mod,another_mod`. Restart Brain after changes. An empty list still requires the report to include `neuron`. Notify players before connecting that the server receives their installed mod IDs, names and versions.

Create one receiver per connection and configuration. Keep the authenticated UUID and original 33-byte challenge from the link exchange. The following Node example illustrates the calls the Paper bridge must make.

```js
const { modReceiver, scenePacket } = require('./Cardinal/neuron');
const receive = modReceiver();

async function onModFrame(frame) {
  const mods = receive(frame);
  if (mods === null) return; // Wait for the remaining frames.
  const decision = await cardinal.neuronMods(uuid, challenge, mods);
  if (!decision.allowed) throw new Error('Mod policy denied this connection');
  return decision;
}
```

The adapter sends a signed `POST /internal/neuron/mods` with `{ data: { uuid, nonce, mods } }`. The nonce is the lowercase hex challenge without its version byte. The same node must still own the session. Submit the complete inventory within 15 seconds of proof issuance, subject to the HTTP body limit of 1 MiB. Each matching submission consumes the pending report, even if invalid. A new link supersedes the old one. Transfer, quit and player deletion invalidate a pending report.

Hold configuration until an explicit `allowed: true` arrives. Reject timeouts, exceptions, malformed reports, denied results and stale responses. A successful HTTP response includes `allowed` and an array of `blocked` IDs. An empty blocked list can still mean the required Neuron ID is missing. Brain records the count, decision and blocked IDs in `neuron.mods_checked`. It does not persist the full inventory in that audit entry.

### Sending a scene

**Play, server to client** — Send `projectcardinal:scene` after the pack applies. Each message replaces the previous snapshot. Use an empty snapshot to clear it. The packet limit is 8,192 bytes and 32 entries. All integers and floats are big-endian.

| Field | Encoding |
| --- | --- |
| Header | Version byte 1 and one unsigned byte for entry count |
| Entry prefix | Type byte, dimension and asset, then signed 32-bit delay and duration in client ticks |
| Strings | One unsigned byte length followed by ASCII. Use a namespaced dimension and a short lowercase asset ID with letters, digits, underscores or hyphens. |
| Type 1, zone | Minimum and maximum XYZ corners, each three 64-bit doubles. Minimum inclusive and maximum exclusive. First active matching zone wins. |
| Type 2, model | XYZ as three 64-bit doubles, then 32-bit float scale from 0.125 to 32. Displays within 128 blocks. |

Delay starts at the first client tick after receipt. Delay can be zero and duration must be positive. Both are capped at 1,728,000 ticks. Send a new snapshot after a level change. The client clears visuals on disconnect or reconfiguration.

For example, use a type 1 zone around floor 99 with asset `hellish` and a type 2 model at `700 42 300` with asset `aincrad`. Supply `assets/projectcardinal/post_effect/hellish.json` and `assets/projectcardinal/items/aincrad.json` with their dependencies in the applied pack. If the authoring tree uses separate `Shaders/` and `Resources/` directories, package them into a standard Minecraft ZIP with `pack.mcmeta` and `assets/` at the root. Scene packets select pack assets by ID and carry no shader source. No sample assets or standalone shader loader are bundled.

The following example uses a sample dimension ID. Substitute the actual level key. Send the returned buffer as the custom payload body on the game connection. Use `scenePacket([])` to clear the scene early.

```js
const dimension = 'projectcardinal:floor_99';
const bytes = scenePacket([
  { type: 'zone', dimension, asset: 'hellish', min: [680, 0, 280], max: [720, 128, 320],
    delayTicks: 20, durationTicks: 1200 },
  { type: 'model', dimension, asset: 'aincrad', position: [700, 42, 300],
    scale: 2, durationTicks: 1200 }
]);
```

## Acceptance checks before rollout

- Run `npm ci` and `node --test Cardinal/test/cardinal.http.test.js Cardinal/test/neuron.test.js` from the root, then [build and test the mod](README.md).
- Check a fresh profile, reduced motion, keyboard skip, Settings and back, first-use warning, empty directory, a valid entry, malformed pins and Quick Play.
- On a staging proxy verify that a missing, late, wrong-key or replayed proof prevents play. Check automatic pack application, hash mismatch, an early pack offer, inventory frame ordering, zone boundaries and model cleanup.
- Confirm an audited main link, transfer-token consumption and a fresh dungeon link, then quit and reconnect. Verify no stale session lock or inherited trust.
