# Neuron 26.4 integration handoff

## What runs where

| Component | Responsibility | Status |
| --- | --- | --- |
| Fabric | Menu, local directory, challenge, proof verification and pack policy | Implemented |
| Private Brain | Check the owning node, sign the challenge, record issuance | Implemented, opt-in |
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
5. Send resource packs only **after** proof, preferably in play. Disable any automatic pre-link pack push. Offer a trusted HTTPS ZIP with its lowercase SHA-1, use the native prompt and check Minecraft's pack status. For a required pack disconnect on refusal or failure. Keep normal server-side routing within Velocity. Minecraft transfer packets to another address are blocked.
6. On reconfiguration repeat the exchange with a fresh nonce. On failure or disconnect, release a claimed session with the existing quit flow only if that connection still owns it. Never release a session already transferred to another backend.

## Acceptance checks before rollout

- Run `npm ci` and `node --test Cardinal/test/cardinal.http.test.js` from the root, then [build and test the mod](README.md).
- Check a fresh profile, reduced motion, keyboard skip, Settings and back, first-use warning, empty directory, a valid entry, malformed pins and Quick Play.
- On a staging proxy verify that a missing, late, wrong-key or replayed proof prevents play. Check approval, refusal, hash mismatch and an early pack offer.
- Confirm an audited main link, transfer-token consumption and a fresh dungeon link, then quit and reconnect. Verify no stale session lock or inherited trust.
