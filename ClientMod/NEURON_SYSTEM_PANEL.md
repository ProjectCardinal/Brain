# Neuron System Panel — Design & Implementation TODO

**Status:** feature proposal / implementation TODO.
# THIS FEATURE IS NOT PLANNED FOR A GOOD WHILE!

## 1. Product idea

Add an SAO-inspired **System Panel** to Neuron, the Fabric client mod. When the connected server grants the player's authenticated session the required authorization factors, a compact panel appears along the **right side of the screen**, occupying or visually integrating with the scoreboard/sidebar area.

The panel behaves like a mix of a scoreboard, dropdown navigation menu and quick-action palette:

- **Collapsed state:** a slim System indicator with identity/session label and a subtle authorization indicator.
- **Expanded state:** collapsible categories containing only the actions currently available to this player.
- **Quick actions:** one-click or keyboard-activated actions for safe, common operations.
- **Command entry:** an optional searchable text field that resolves friendly `System ...` phrases to registered action IDs. It is a command palette, not a shell or arbitrary server-command executor.
- **Context-aware contents:** available actions can change when the player changes server, world, dungeon instance, game mode or authorization state.

The panel should feel like the world is exposing an interface to an authorized operator, rather than looking like a conventional Minecraft plugin menu. Keep it compact, unobtrusive and keyboard navigable. It must not cover chat, the hotbar, boss bars or essential accessibility UI; provide a setting to move, scale or disable it.

## 2. Presentation examples and meaning

Example system lines / phrases:

```text
System login: Heathcliff
System summon item EXCALIBUR
System inspect player <target>
System locate party
System open inventory
```

These strings are **presentation examples** inspired by the SAO interface / Underworld command aesthetic. They do not assert that every phrase is an exact canonical quote or that Aincrad natively supports unrestricted spoken commands.

Important distinction:

- `System login: Heathcliff` is a **server-reported identity/session line**. It means the current connection has already authenticated as Heathcliff (or the display name supplied by the server). It is not a command that allows a player to type another person's name and impersonate them.
- `System summon item EXCALIBUR` is a **permission-gated registered action**. The server resolves `EXCALIBUR` through an allow-list and verifies a specific capability before performing anything. Knowing the phrase does not grant the capability.
- Unknown phrases should produce a harmless `Unknown system command` response. They must never fall through to Bukkit commands, a shell, JavaScript evaluation, SQL, arbitrary HTTP routes or **raw Cardinal operations**.

Text entry is the initial interaction target. [NOT PLANNED]Optional voice input may be explored later only as an explicit opt-in client feature; it must not activate the microphone by default, and voice transcription must still resolve through the same registered action system.

## 3. Authorization model — server decides, client displays

**Neuron is not an authority provider.** It only renders the panel and sends requests to the Minecraft server it is connected to.

Authorization factors are established and checked by trusted server-side components. A proposed decision combines:

1. **Authenticated principal:** player UUID/session derived from the live Minecraft connection.
2. **Trusted authority grant:** role or operator grant provisioned in Cardinal through a protected administrative process, not supplied by the client and not accepted from an ordinary player-creation request.
3. **Action capability:** narrow scope for a specific operation, for example `system.panel.view`, `player.inspect`, `inventory.inspect`, `navigation.party.locate`, or `item.summon`.
4. **Context constraints:** allowed server node, world, dungeon instance, target class, time window or other policy limits.
5. **Optional step-up approval:** for especially sensitive actions, require a fresh server-side confirmation or a separately configured second approval. Do not pretend that a local button click is multi-factor authentication.

The descriptor sent to Neuron contains only what the UI needs: display name, allowed categories, action IDs, labels, short descriptions, argument schemas, confirmation flags and an expiry/revision. Do not expose secrets, shared keys, internal tokens, private authorization claims or Cardinal network details.

**Visibility is not security.** Hiding an admin button is a usability feature only. **Every action packet must be re-authorized on the server**, even if the action was previously shown in the panel.

### Security prerequisite CURRENT ISSUE

**The current master TODO flags that `authority` may be settable through `POST /players`, which could let a compromised or insufficiently trusted game node mint administrators. Resolve that issue with a protected authority-grant path and audit trail before enabling privileged System Panel actions. Do not make the panel a workaround for an unfinished permission model.**

## 4. Suggested panel layout

```text
┌──────────────────────────────┐
│ SYSTEM                 [−]   │
│ Login: Heathcliff            │
│ Session: VERIFIED            │
├──────────────────────────────┤
│ ▾ PLAYER                     │
│   Inspect own status         │
│   Open profile               │
│                              │
│ ▸ INVENTORY                  │
│ ▸ NAVIGATION                 │
│ ▸ WORLD                      │
│ ▸ ADMINISTRATION [restricted]│
│ ▸ DIAGNOSTICS   [restricted] │
├──────────────────────────────┤
│ > System command...          │
└──────────────────────────────┘
```

The example is a wireframe only. Categories are data-driven and should appear only when the player has at least one permitted action within them. Do not show restricted category names or sensitive command names to ordinary players unless the design explicitly calls for a generic locked indicator.

Suggested categories:

- `PLAYER` — self-profile, status, party information and authorized inspection.
- `INVENTORY` — self-inventory and explicitly permitted item inspection / maintenance operations.
- `NAVIGATION` — party locate, return-to-town request, permitted waypoint and instance information.
- `WORLD` — authorized world information, event status and instance utilities.
- `ADMINISTRATION` — moderator / game-master / owner operations, only when individually granted.
- `DIAGNOSTICS` — safe client/server diagnostics; never expose credentials, environment variables, internal network topology or private logs.

Use a per-action capability model rather than a single `isAdmin` boolean. A moderator might inspect a report but not summon items; a developer might inspect a test instance but not ban players. Panel categories are only groupings, not permission boundaries.

## 5. Command registry (allow-list)

Each command is registered in trusted **server-side code/configuration** and has **a stable ID.** Suggested definition fields:

```json
{
  "id": "item.summon",
  "phrases": ["summon item", "create test item"],
  "category": "ADMINISTRATION",
  "label": "Summon item",
  "requiredCapabilities": ["item.summon"],
  "argumentSchema": {
    "itemTemplate": "registered-item-template",
    "target": "optional-online-player-uuid"
  },
  "requiresConfirmation": true,
  "context": ["test_instance", "approved_admin_node"],
  "auditLevel": "HIGH"
}
```

This is an illustrative schema, Cardinal does not have such API contract.

Registry rules:

- **Stable IDs are authoritative**; display phrases and aliases may change without breaking integrations.
- **Validate and normalize all arguments against a strict schema** on the server.
- **Resolve item names only against registered item templates. Never accept arbitrary item NBT, serialized plugin objects or client-defined item data**.
- Separate **read-only operations** from **state-changing operations**.
- Define capability, context, cooldown, confirmation and audit policy per action.
- **Unknown or ambiguous natural-language phrases must not execute.** Show matching registered actions for the player to select.
- **Do not map a text phrase directly to a Bukkit command string. Invoke a typed handler from the registry.**
- High-impact operations require a confirmation view that shows **target, scope and consequence**; **server revalidation still happens after confirmation**.

### Illustrative action policy

| Action phrase | Stable action ID | Capability | Default policy |
|---|---|---|---|
| `System open profile` | `player.profile.open` | `player.profile.read:self` | Safe, self only |
| `System locate party` | `navigation.party.locate` | `party.locate` | Safe, current party only |
| `System inspect player <target>` | `player.inspect` | `player.inspect` | Target scope + audit |
| `System summon item EXCALIBUR` | `item.summon` | `item.summon` | Disabled by default; test/approved context; confirmation + audit |
| `System ban player <target>` | `moderation.ban` | `moderation.ban` | Separate moderation grant; reason required; confirmation + audit |
| `System inspect server` | `server.diagnostics.read` | `server.diagnostics.read` | Sanitized allow-listed health data only |

***These are design examples, not a promise that all commands will be implemented or assigned to any existing user.***

## 6. Request lifecycle and trust boundaries

```text
Neuron (Fabric client)
    │  Minecraft custom payload / plugin message / packet
    ▼
Connected Paper node (SAOMainServer or SAODungeonServer)
    │  authenticated server-to-server request when needed
    ▼
Cardinal (private Node.js authority)
    │  authorization + transaction + audit
    ▼
Paper applies approved world-side effect and reports result
    │
    ▼
Neuron refreshes the visible panel / displays result
```

1. Player joins. **Paper derives the real player UUID and session** from the connection.
2. Paper obtains current **authorized capabilities from Cardinal** through the existing **private authenticated bridge**.
3. Paper sends Neuron a sanitized panel descriptor over the active Minecraft connection.
4. Neuron renders the sidebar and lets the player select an advertised action.
5. Neuron sends an action ID, validated-form arguments, request ID and descriptor revision to Paper. It does **not** send a claimed role or authority level.
6. Paper validates the request and context. For persistent or privileged operations, it asks Cardinal to authorize and commit the operation.
7. Cardinal rechecks permissions and state, performs an ***atomic transaction where relevant***, and writes an audit record.
8. **Paper performs any approved world-side operation, then returns a sanitized result.**
9. Neuron updates the panel **only after the server result**; it **never** announces success **optimistic**ally.

**Cardinal remains private**. The Fabric client must ***never receive Cardinal's IP/port, shared secret, internal API token or database access.*** **No** browser-like direct connection or **client-to-Cardinal WebSocket is permitted**.

## 7. Protocol additions to implement

Suggested custom payload message names (final codecs/versioning to be decided with the Paper bridge):

**Paper → Neuron**

- `projectcardinal:system_panel_open` — initial sanitized descriptor.
- `projectcardinal:system_panel_update` — descriptor revision/capability change.
- `projectcardinal:system_panel_close` — close and invalidate current descriptor.
- `projectcardinal:system_action_result` — request ID, status, safe user-facing message and new revision.

**Neuron → Paper**

- `projectcardinal:system_panel_request` — request a fresh descriptor from the connected server.
- `projectcardinal:system_action_request` — registered action ID, schema-validated arguments, request ID and descriptor revision.

Required packet properties:

- Versioned payload schema and maximum packet size.
- Server-derived identity; never trust a UUID, role or username carried in an action packet.
- Session binding and descriptor expiry; reject stale panel actions.
- Unique request IDs / idempotency keys and replay protection.
- Per-action rate limits and cooldowns.
- Revalidate capabilities on **every** invocation, not only when the panel opens.
- Revoke or refresh descriptors after logout, transfer, disconnect, permission change or context change.
- Never return sensitive internal errors; log detailed diagnostics on trusted server-side systems.

## 8. Interaction and accessibility Guidelines

- Toggle with a configurable keybind; **do not hijack vanilla controls unexpectedly.**
- **Mouse hover/click and full keyboard navigation**.
- Escape closes the expanded panel **without dismissing unrelated Minecraft screens.**
- Clear selected/focused state, category expansion state and disabled-action explanation.
- **Optional confirmation for high-impact actions; show exactly what will happen.**
- Reduced-motion and scale options; respect chat, subtitles, boss bars and screen safe zones.
- **No microphone activation by default. Voice support, if ever added, must be opt-in and still use the same safe command registry.**
- Avoid spamming the sidebar; use concise messages and a small notification history.
- **The panel must close or become read-only when the server revokes the relevant access or the player changes connection/session.**

## 9. Implementation checklist

### Phase A — protocol and authority

- [ ] Resolve the `authority` assignment vulnerability / TODO in `PLAN_AND_TODOS.md`.
- [ ] Define Cardinal capability grants, protected provisioning, revocation and audit records.
- [ ] Add Paper bridge methods to fetch a player's sanitized current capability/action descriptor.
- [ ] Define versioned request/result payloads and schema validation.
- [ ] Add unit tests for capability denial, expired grants, wrong target scope, wrong node, stale descriptor, replayed ID and duplicate request.

### Phase B — Neuron UI

- [ ] Add right-side collapsible panel integrated with the scoreboard/sidebar layout.
- [ ] Add collapsed / expanded / refreshing / revoked / error states.
- [ ] Add categories populated only from server-provided action descriptors.
- [ ] Add searchable command palette and friendly phrase aliases mapped to registered action IDs.
- [ ] Add keyboard and mouse navigation plus accessibility settings.

### Phase C — first safe actions

- [ ] `player.profile.open` — open the player's own profile.
- [ ] `navigation.party.locate` — show permitted party markers / regroup ping.
- [ ] `player.status.read:self` — show the player's own server-reported status.
- [ ] Add at least one read-only action test and one denied-action test end-to-end.
- [ ] Only after the authorization blocker is fixed, consider privileged actions such as `item.summon` or `moderation.ban`; keep them disabled by default and individually granted.

### Phase D — verification

- [ ] Confirm Neuron's network code contains no Cardinal URL, address, secret, internal token or HTTP client.
- [ ] Confirm ordinary players cannot invoke hidden actions by manually crafting packets.
- [ ] Confirm revoking a grant invalidates an open panel immediately or on the next server-pushed update, and always blocks the next action server-side.
- [ ] Confirm transfer between MainServer and DungeonServer cannot carry stale grants or replay old actions.
- [ ] Confirm audit entries identify the authenticated actor, action ID, target, server node, result and reason without logging secrets.

## 10. Provenance / lore note

This is an **interface adaptation** drawing on the System command presentation and high-authority console aesthetic referencing SAO and Alfheim Online. The exact visual sidebar, dropdown categories, quick-action model, typed command registry and ProjectCardinal permission design are original implementation proposals. ***Not every example phrase is an exact canon Aincrad feature***.
