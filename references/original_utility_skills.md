# ProjectCardinal Original Utility & Profession Skills

Status: original design proposals for **non-combat progression**. They are not claimed as author-authored SAO skill definitions and are not wired into the current runtime.

| Skill ID | Display name | Category | Effect concept | Suggested progression |
|---|---|---|---|---|
| `field_survey` | Field Survey | Exploration | Records discovered landmarks and improves map completion detail. | Survey new regions; report verified coordinates. |
| `tracking` | Tracking | Exploration | Highlights environmental traces and creature routes in the HUD. | Discover distinct trails without repeatedly scanning the same spot. |
| `listening` | Listening | Awareness | Distinguishes nearby ambient sound categories and direction hints. | Discover sound sources in new regions. |
| `searching` | Searching | Awareness | Improves the chance of revealing hidden non-combat points of interest. | Complete searches at distinct locations. |
| `night_vision` | Night Vision | Awareness | Improves low-light visibility in supported areas. | Explore night-time regions safely. |
| `hiding` | Hiding | Stealth / traversal | Reduces the distance at which ordinary wildlife notices the player. | Complete non-combat observation challenges. |
| `trailcraft` | Trailcraft | Traversal | Improves route markers and reduces stamina cost for long travel. | Travel distinct routes and discover shortcuts. |
| `foraging` | Foraging | Gathering | Identifies safe edible plants and common crafting fibres. | Gather new plant families; avoid duplicate-farm XP. |
| `fishing` | Fishing | Gathering | Unlocks fish families, bait knowledge and fishing-location records. | Catch new species and complete local collections. |
| `cooking` | Cooking | Profession | Improves recipe discovery and consistency of food buffs. | Prepare varied recipes; reward discovery over spam. |
| `tailoring` | Tailoring | Profession | Produces clothing and cosmetic fabric items. | Complete clothing patterns and material sets. |
| `carpentry` | Carpentry | Profession | Produces furniture, signs, map frames and settlement decorations. | Complete build commissions and furniture sets. |
| `cartography` | Cartography | Profession | Creates shareable player maps from discovered landmarks. | Map new regions and confirm route connections. |
| `appraisal` | Appraisal | Trade | Reveals item category, provenance and known market history. | Appraise distinct item families; do not reveal hidden admin fields. |
| `bargaining` | Bargaining | Social | Improves NPC shop price bands within configured caps. | Complete fair trade quests and merchant tasks. |
| `animal_care` | Animal Care | Companion | Improves companion comfort, feeding and non-combat utility. | Care for companions consistently. |
| `party_coordination` | Party Coordination | Social | Improves party map markers, regroup pings and shared discovery tracking. | Complete group exploration milestones. |
| `anti_paralysis` | Anti-Paralysis Struggle | Status recovery | Existing Cardinal mechanic: validated client struggle input contributes to server-authoritative recovery and mastery. | Keep the current Cardinal XP formula; do not duplicate it in Neuron. |

## Unlock / XP policy

- Use stable snake_case IDs; display names may change without breaking saves.
- Skill definitions are versioned. Renaming an ID requires a migration alias.
- XP is granted by Cardinal-approved outcomes or a Paper server event signed through the internal bridge.
- Do not grant XP for repeated identical events inside a short cooldown window.
- Skill prerequisites must form a directed acyclic graph.
- Neuron can render progress and collect input, but only the connected game server can submit a gameplay request; Cardinal validates and persists it.

## Suggested early progression bundles

- **Pathfinder:** `field_survey` → `cartography` → `trailcraft`.
- **Naturalist:** `foraging` → `animal_care` → `tracking`.
- **Homesteader:** `carpentry` → `tailoring` → `cooking`.
- **Merchant:** `appraisal` → `bargaining`.
- **Scout:** `listening` → `searching` → `night_vision`.

These are proposals only. They do not unlock any weapon-related techniques or alter existing weapon definitions.


## Cross-world additions

The expanded ALO / Underworld / Unital Ring / Integral Factor-inspired utility skill proposals are maintained in [`original_cross_world_utility_skills.md`](original_cross_world_utility_skills.md). Keep that catalogue separate so the original Aincrad utility list stays easy to audit. All new entries are non-combat concepts and require explicit provenance labels.
