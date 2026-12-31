# ProjectCardinal Master Plan & Context-Saving TODOs

## Phase 1 — Cardinal Core (Completed Framework)
- [x] Fix `Array<Number>` syntax crash in `Cardinal/server.js`
- [x] Fix `typeof(item) !== typeof(item)` tautology in `Cardinal/player.js`
- [x] Enforce unique item cap (1), stack validation (1–64), safe destroy tombstones
- [x] HMAC-SHA256 internal-only bridge server
- [x] Deterministic floor taper & anchor registry (`SAOMainServer/anchors.json`)

## Phase 2 — Persistence, Routes & Ops (Completed)
- [x] Built-in `node:sqlite` (`Cardinal/db.js`) for players, items, inventory, skills, server vars, reaction samples, tokens
- [x] Item/player lifecycle routes, inventory slot cap (54), remove/consume route, reaction-speed tracker for the unique `Dual Blades`
- [x] Server variables CRUD and atomic single-use transfer tokens
- [x] Hot SQLite backup & rotation (`npm run backup`, `POST /internal/backup`)
- [x] **Versioned migrations** (`PRAGMA user_version`); old databases upgrade in place
- [x] **Transactions everywhere**: a crash can no longer leave half a player; autosave/shutdown write in one transaction
- [x] **Autosave** (`CARDINAL_AUTOSAVE_SEC`), **scheduled backups** (`CARDINAL_BACKUP_INTERVAL_HOURS`), graceful shutdown on SIGINT/SIGTERM/crash
- [x] **Audit log** (`audit_log`): every currency/inventory/transfer change with source node; `GET /players/:uuid/audit`
- [x] **Boss clears** (`boss_clears`): first clear, last-attack holder, party; first `floor_boss` clear unlocks the next floor
- [x] **Idempotent dungeon rewards** (`POST /internal/dungeon/complete`, `reward_claims`): retries and restarts never pay twice
- [x] **Session lock** (`/players/:uuid/join`, `/quit`, transfer tokens): a player can only be active on one node
- [x] `/items/cleanup` strips destroyed items from every inventory first (it used to break player saves)
- [x] Items carry `crucibleId` (MythicCrucible item name) and `tags`
- [x] Security: `DEV=false` no longer bypasses auth, replay cache, loopback-only dev mode, field whitelists on create routes
- [x] `Cardinal/client.js` signed client + `egC.js` example; `npm test` runs 31 tests (`npm run test:live` runs egC against a live Cardinal)
- [x] `npm run check:anchors` validates `anchors-all-100-floors.json` (3 overlapping quest sites were moved)

## Phase 3 — Deterministic Worldgen & Towns
- [ ] Build PaperMC startup plugin/Skript reading `SAOMainServer/anchors-all-100-floors.json`
  - *Hint:* Use WorldEdit/FAWE API to paste `floor_N/quest_X.schem` once per world, then protect the chunk bounding box via WorldGuard.
- [ ] Terrain height blending (16-block border around each 5×6 chunk monument) so random terrain outside anchors blends smoothly.
- [x] Add `references/floor_biomes.md` / `floor_biomes.json` and `scripts/apply-floor-names.js`; replace generic names while preserving anchor IDs and coordinates

## Phase 4 — Fabric Mod & Content Authoring
- [x] [Neuron 26.4 blueprint](ClientMod/README.md) with a linking menu, configured servers, private Brain proof and native resource-pack checks.
- [ ] Implement the [configuration listener](ClientMod/HANDOFF.md) in the Paper bridge and verify proof, pack delivery and backend switches through Velocity.
- [ ] Capture Spacebar keystrokes during `PARALYZED` and send throttled custom payloads to **SAOMainServer** (never Cardinal!).
- [ ] **Neuron System Panel** — add an authorization-gated, collapsible right-side scoreboard with categorized dropdowns and quick actions; full design: `ClientMod/NEURON_SYSTEM_PANEL.md`.
  - [ ] Define a versioned `SYSTEM_PANEL` descriptor / refresh / action / result protocol over the existing Minecraft server connection.
  - [ ] Render only server-advertised actions allowed for the current session; support collapsed, expanded, keyboard-focus and close states.
  - [ ] Add a searchable command palette / text command entry that resolves only registered command IDs and validated arguments (no arbitrary command execution).
  - [ ] Add permission-scoped quick actions for player status, permitted item inspection, navigation, server utilities and administrator tools.
  - [ ] Route every action to the connected Paper node; Paper validates session + context and uses its authenticated server-to-Cardinal bridge for persistent or privileged operations.
  - [ ] Add server-side audit records, confirmation prompts for high-impact actions, idempotency keys, cooldowns and replay protection.
  - [ ] **Security prerequisite:** resolve the open `authority`-creation issue below before exposing any admin-only actions. A client-visible panel or client-supplied role is never proof of authorization.
- [x] Draft original player stats, utility/profession skills, creature catalogue and boss encounter references in `references/original_*.md` (documentation only; runtime integration remains pending)
- [x] Add cross-world non-combat adaptation references for ALO, Underworld, Unital Ring and Integral Factor (documentation only; runtime integration remains pending)
- [ ] Build the Paper bridge plugin (see the `subpar-sao` skill, SAO supplement): Cardinal HTTP client, MythicMobs/Crucible/Dungeons hooks

## Phase 5 — Open design questions
- [x] Independent Sword, Archery and Claymore proficiency with prerequisite checks on a single player. See [the handoff](ClientMod/HANDOFF.md#one-player-one-character).
- [ ] Equipment slots + `tags`-driven weapon rules (light swords only for Dual Blades)
- [ ] Dirty-flag autosave (currently all active players are written every 60 s, fine up to ~100 players)
- [ ] **Security blocker:** remove/restrict client- or game-node-controlled `authority` assignment through `POST /players`; trusted administrator grants must be provisioned through a separate protected path with audit logging. The Neuron System Panel must not ship privileged actions until this is fixed.
