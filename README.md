# ProjectCardinal - You have obtained "The World Seed"  
  
Open-source Minecraft recreation of **Sword Art Online (Aincrad)** split across 4 lightweight systems so a single **16 GB RAM / 8-core** machine runs smoothly without a **bloated modpack**.  
  
## What you cant do: 
This project is attributed as individual property of EnivzoyMC. **you can not host your own ProjectCardinal for any sort of commercial purposes.** this includes **hiding ProjectCardinal** and **branding it** as ones own. Any onlooker is to report to `witherbl_de` on discord regarding any such **public servers**  
## What you can do:
**Host this own your OWN machine** or host it on a server and **allow your friends to play**, you are free to **host a public ProjectCardinal**. **without** any sort of **in-game microtransactions(Against MINECRAFT EULA)**

## Design catalog and interaction replay

Use [Development Studio](STUDIO.md) for isolated content authoring, the [developer tools](tools/README.md) for local inspection and simulation, and [staff review](replay/REVIEW.md) for server-side flags. The [implementation report](STUDIO_REPORT.md) records scope and limitations. The 200 retained [shortlist entries](ideas/shortlist.csv) are proposals with separate implementation status.

Browse [1,020 feature proposals](ideas/README.md) by opening [the standalone catalog](ideas/index.html) locally. The [Rust replay engine](replay/README.md) converts an opt-in Paper recording into an offline, interactive encounter. [Example data](replay/examples/encounter.json) uses synthetic participants.

## 4-Part Infrastructure

See [Brain logging and failure handling](Cardinal/LOGGING.md) for the default file destination, rotation, incident IDs and diagnostics.

1. **Cardinal (Node.js Brain)** — `127.0.0.1:4928` internal only. Holds authoritative Player state, inventory, Col currency, skill trees, Anti-Paralysis(example) math, and transfer tokens. **Never exposed to clients. any changes to Cardinal should account for this!**

2. **SAOMainServer (PaperMC — 9 GB RAM, 4 cores)** — `127.0.0.1:25566` (behind Velocity). Overworld floors tapering from **50,000×50,000** (Floor 1) to **5,000×5,000** (Floor 100). Runs ModelEngine, Quests, Citizens, Skript, MythicMobs, MythicCrucible.

3. **SAODungeonServer (PaperMC — 4 GB RAM, 2 cores)** — `127.0.0.1:25567` (behind Velocity). Lightweight instanced MythicDungeons along with MythicProxy server reached via Velocity proxy using Cardinal single-use transfer tokens.

4. **Neuron (Fabric — Lightweight)** — Connects only through the Minecraft server connection (Velocity / the connected Paper node). Provides HUD/GUI retextures, server-authorized input capture, and the optional **System Panel**: a collapsible right-side scoreboard/quick-action interface for explicitly authorized users. All gameplay/admin actions route through the connected Paper node and, where persistent authority or data is involved, the private Cardinal service. Neuron never connects to Cardinal.

*(Velocity proxy listens on public port `25565`, uses ~1 GB RAM / 1 core; Cardinal uses ~2 GB RAM / 1 core on private port `4928`.)*

Minimum Specs: 16GB Ram, Intel i5 4000 or newer.
(ProjectCardinal is not optimised for gpus **yet.**)

## Port Allocation

| Service | Host:Port | Exposure |
| --- | --- | --- |
| Velocity Proxy | `0.0.0.0:25565` | Public (players connect here) |
| SAOMainServer | `127.0.0.1:25566` | Velocity only |
| SAODungeonServer | `127.0.0.1:25567` | Velocity only |
| Cardinal Brain | `127.0.0.1:4928` | Private loopback (internal only) |

## Modernization branch

Start with the [architecture audit](ARCHITECTURE_AUDIT.md), [feature comparison](FEATURE_MATRIX.md), [security review](SECURITY_AUDIT.md), [target architecture](UNIFIED_ARCHITECTURE.md), [wire protocol](PROTOCOL_SPEC.md), [migration guide](MIGRATION_PLAN.md), [roadmap](IMPROVEMENT_ROADMAP.md) and [verification report](CHANGELOG.md). The signed server API now requires per-node provisioning. Older deployment examples are historical where they differ from those documents.

## Quickstart

```bash
chmod +x setup.sh
./setup.sh              # creates separate credentials without replacing an existing .env
npm ci
npm test                # Node unit and HTTP integration tests
npm start               # Cardinal on 127.0.0.1:4928
node --env-file=.env scripts/check-health.js  # signed local service check
```


## Reference Pack

- `references/wiki_levels.md` — canon-focused floor notes; Floor 8 updated against the official *Progressive 10* publisher listing.
- `references/floor_biomes.md` / `floor_biomes.json` — 100-floor worldbuilding atlas with explicit canon / game-branch / original labels.
- `references/community_floor_research.md` — community and licensed interpretations of otherwise under-described floors.
- `references/original_stats.md`, `original_utility_skills.md`, `original_mobs.md`, `original_bosses.md` — proposed game-content references; not wired into the runtime.
- `references/sources.csv` and `visual_sources.md` — source provenance and asset-permission notes.
- `references/cross_world_systems.md` — research-backed, Aincrad-compatible non-combat adaptations inspired by ALO, Alicization / Underworld, Unital Ring and Integral Factor.
- `references/original_cross_world_utility_skills.md` — expanded non-combat skill catalogue with stable IDs and provenance notes.
- `references/original_noncombat_items.md` — original travel, exploration, camp, journal and profession items.
- `ClientMod/NEURON_SYSTEM_PANEL.md` — design specification for the authorization-gated SAO-style System Panel, command registry, quick actions and trust boundaries.

To replace generic anchor display names (without changing coordinates or IDs):

```bash
npm run apply:floor-names
npm run check:anchors
```


## Neuron 26.4 blueprint

The [Neuron Fabric client](https://github.com/ProjectCardinal/Neuron) opens with a linking animation. On first launch, [choose a theme](ClientMod/README.md#first-launch-and-themes) before entering Cartridges or Settings.
Brain maintains the [installation guide](ClientMod/README.md), [menu audit](ClientMod/MENU_AUDIT.md) and [public Neuron v2 protocol](PROTOCOL_SPEC.md).
The [server handoff](ClientMod/HANDOFF.md) covers the private Brain signer, approved server directory, automatic resource packs, mod policy and both scene channels. [Dungeon scene v2](SAODungeonServer/SCENES.md) adds registered global and room effects, paginated sync, live updates, holograms and a buildable demo pack.
Self-hosted networks generate their own identity on first signed startup. Players enter a name and public address and approve the network once. Build the [Paper bridge](SAODungeonServer/paper) and follow the [Floor 99 walkthrough](ClientMod/FLOOR_99.md) for a working client test, server setup and outstanding proxy checks.

## Administrative System Panel (planned)

The in-game M menu already offers character, inventory, skills and server-defined screens. The separate permission-gated administrative panel remains a proposal.

Neuron may show an SAO-inspired **System** panel on the right side of the HUD, using the scoreboard area as a collapsible menu and quick-action surface. It is not a universal admin panel: users see only the command groups and actions granted to their current authenticated session. See [`ClientMod/NEURON_SYSTEM_PANEL.md`](ClientMod/NEURON_SYSTEM_PANEL.md) for the full design and protocol flow.

Example presentation strings include `System login: Heathcliff` and `System summon item EXCALIBUR`. These are interface examples, not permission grants or an unrestricted command language. The login line reports the identity already authenticated by the server; it must never let a client claim another player's identity. Summoning an item requires a specific server-validated capability and an allow-listed item definition.
