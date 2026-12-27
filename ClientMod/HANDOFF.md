# Neuron 26.4 integration handoff

Client implementation and tests live in [ProjectCardinal/Neuron](https://github.com/ProjectCardinal/Neuron/pull/1). Brain maintains this handoff, the [installation guide](README.md), the [menu audit](MENU_AUDIT.md) and the [protocol notes](protocol-spec.md).

## What runs where

| Component | Responsibility | Status |
| --- | --- | --- |
| Fabric | Menu, local directory, challenge, proof verification and pack policy | Implemented |
| Private Brain | Check the owning node, sign the challenge, evaluate one inventory per link, audit decisions | Enabled on signed production hosts |
| Game node helpers | Collect mod frames and encode timed scenes | [Cardinal/neuron.js](../Cardinal/neuron.js) provides the Node reference implementation |
| Paper bridge | Tie the channel to the authenticated Minecraft connection, claim and release sessions, offer packs | Reference adapter in [Cardinal/client.js](../Cardinal/client.js), Paper plugin pending |
| Velocity | Forward configuration traffic on the same authenticated connection | Requires integration testing |

The link verifies continuity with a network the player approved. It grants no roles or gameplay permissions. A modified client can bypass its own menus. The server must still enforce every permission and never accept client-supplied identity. Keep Brain private. Never share a node secret, signing key or private service URL with Neuron.

## Operator setup

1. Configure `CARDINAL_SHARED_SECRET` for Brain and its game nodes. Disable `DEV` and `DEVENV`. Start Brain. Signed production hosts generate `cardinal.neuron.pem` next to the SQLite database on first use and reuse it across restarts. Default location is `data/cardinal.neuron.pem`. Unsigned and development hosts do not generate or serve identities. Set `NEURON_ENABLED=false` to disable the service.
2. Back up the identity privately with persistent server storage. Restrict access to the Brain service account, including Windows file permissions. A missing default file will generate a new identity. For a managed deployment, set `NEURON_KEY_FILE` to an existing Ed25519 private PEM. Startup rejects missing explicit files and corrupted keys. The optional `node scripts/neuron-key.js /private/path/cardinal.neuron.pem` command provisions a managed file. Never distribute the private file to clients, Paper nodes or proxies.
3. Give players the public address. They can compare the network ID in the first-use dialog with the beginning of the fingerprint in Brain's startup log. Each independent host has its own identity. No central registration is required.
4. Use one stable public proxy address and the same Brain service for every backend on a network. The forwarding proxy must authenticate the profile. A single direct server can use its own online-mode profile and the same bridge flow. Backend transfers use the existing one-time transfer token. Do not send an external Minecraft transfer packet.
5. Implement a configuration-phase bridge on the chosen Paper and Velocity versions. A play-only listener is too late. The bundled Node adapter is a reference implementation for the server developer.

## Wire contract

Use the [public protocol specification](protocol-spec.md) for byte layouts, feature flags, identity checks, timeouts and scene formats. Brain only accepts signed private requests from game nodes. Use [the existing signed headers](../Cardinal/auth.js) over the exact request body. The [reference client](../Cardinal/client.js) handles the signing.

1. Fetch `await cardinal.neuronIdentity()` on the game node. This uses signed `GET /internal/neuron/identity` with an empty body. The HTTP result contains `protocol`, `version`, `features`, `publicKey` (Base64 SPKI), `fingerprint` and `statusVersion`. The helper also builds a binary `hello`. Set the Minecraft list-ping version name to `statusVersion` and preserve the game's numeric protocol. Refresh cached identity metadata on operator rotation.
2. Derive the UUID and username from the authenticated profile. For a new player create a record with just those two fields. Claim the session with `POST /players/:uuid/join` or consume a single-use transfer token for a backend switch. Stop on ownership conflict.
3. Send `identity.hello` as the complete `projectcardinal:link` body during configuration. Allow time for first-use consent before expecting the challenge. Never request approval yourself on a floor change. On reconfiguration repeat the exchange with the same network identity and a fresh challenge.
4. Require a 33-byte challenge beginning with byte 2. Send it to `await cardinal.neuronLink(uuid, challenge)` and return the resulting 65-byte proof unchanged to the same player. The adapter uses signed `POST /internal/neuron/link` with a body like the following.

```json
{"data":{"uuid":"12345678-1234-1234-1234-123456789abc","nonce":"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f","protocol":2,"version":"26.4"}}
```

5. The HTTP response contains a Base64 signature. The adapter decodes it and prefixes byte 2. A `neuron.link_issued` event records issuance. Treat authorization separately. Handle 400 for invalid fields, 403 for bad authentication or node, 404 for unknown player, 409 for ownership mismatch and 503 when disabled. Fail closed on errors and discard late results. Never forward Brain diagnostics to the client.
6. Collect the report and enforce the policy below before ending configuration. Only then offer packs, preferably in play. Neuron automatically accepts valid offers on approved networks. Require successful pack status before sending scenes. Release sessions on failure or disconnect only if that connection still owns them.

## Mod inventory and scene messages

These channels describe the client in [Neuron PR #1](https://github.com/ProjectCardinal/Neuron/pull/1). The Paper bridge must implement both sides of its connection lifecycle. Brain returns a policy decision. The game node must enforce that decision and send scene packets.

**Configuration, client to server** — After proof, collect `projectcardinal:mods` frames per connection. Each starts with version byte 1, a zero-based unsigned 16-bit frame index and an unsigned 16-bit frame count, both big-endian. The remaining bytes are a UTF-8 JSON array of objects containing `id`, `name` and `version`. Expect up to 16 entries per frame and 2,048 total. Reject inconsistent, missing or duplicate frames and reset on reconfiguration. Treat this report as client-supplied information. Enforce gameplay rules on the server.

### Applying the mod policy

Set the optional `NEURON_BLOCKED_MODS` environment variable on Brain to comma-separated Fabric IDs, for example `example_mod,another_mod`. Restart Brain after changes. An empty list still requires the report to include `neuron`. Notify players before connecting that the server receives their installed mod IDs, names and versions.

The default 26.4 client bundles [No Chat Restrictions](README.md#bundled-client-mod) under Fabric ID `nochatrestrictions`. Blocking that ID rejects stock clients even when players disable its behavior in the config. Enforce your server's access and chat policies on the server. Opening Cartridges now skips the vanilla multiplayer notice. The first-use network approval and link protocol are unchanged.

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

- Run `npm ci` and `node --test Cardinal/test/cardinal.http.test.js Cardinal/test/neuron.test.js Cardinal/test/neuron-identity.test.js` from the root, then [build and test the mod](README.md).
- Check a fresh profile, reduced motion, keyboard skip, Settings and back, first-use warning, empty directory, a valid entry, first-use cancellation, identity changes, forgotten trust and Quick Play.
- On a staging proxy verify that a missing, late, wrong-key or replayed proof prevents play. Check automatic pack application, hash mismatch, an early pack offer, inventory frame ordering, zone boundaries and model cleanup.
- Confirm an audited main link, transfer-token consumption and a fresh dungeon proof, then quit and reconnect. Verify one approval across all phases and no stale session lock. A different identity must be blocked.
