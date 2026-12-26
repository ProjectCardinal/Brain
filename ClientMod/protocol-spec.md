# Neuron (Fabric) — Client Protocol & Lightweight GUI

The [26.4 blueprint](README.md) implements the configuration-phase `projectcardinal:link` exchange.
See [the bridge handoff](HANDOFF.md) for the byte layout, session lifecycle and native pack flow.
The gameplay features below remain planned.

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
