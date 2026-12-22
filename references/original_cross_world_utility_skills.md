# ProjectCardinal Cross-World Utility Skills

Status: original / inspired non-combat design proposals. They borrow broad ideas from other SAO virtual worlds, but the names, effects and progression below are ProjectCardinal concepts, not quotations or claims of canon.

| Skill ID | Display name | Inspiration | Category | Utility effect | Suggested mastery |
|---|---|---|---|---|---|
| `wind_reading` | Wind Reading | ALO | Exploration | Displays local wind direction and identifies designated wind-powered routes. | Discover distinct wind systems and observatories. |
| `glide_control` | Glide Control | ALO | Traversal | Improves steering on approved event gliders; only operates in marked zones. | Complete varied glide courses without repeated farming. |
| `aerial_cartography` | Aerial Cartography | ALO | Cartography | Records landmarks visible from authorised high viewpoints. | Submit verified surveys from different regions. |
| `skyway_navigation` | Skyway Navigation | ALO | Navigation | Adds route notes for lifts, bridges and elevated paths. | Discover and connect approved traversal routes. |
| `lumen_script` | Lumen Script | Underworld-inspired | Environmental utility | Operates supported illumination and inscription-reading fixtures. | Complete distinct light-and-inscription activities. |
| `water_script` | Water Script | Underworld-inspired | Environmental utility | Identifies suitable water sources and operates benign water fixtures. | Survey new springs, wells and cisterns. |
| `thermal_script` | Thermal Script | Underworld-inspired | Environmental utility | Supports food storage and climate-comfort stations. | Use varied public stations and discover recipes. |
| `frost_script` | Frost Script | Underworld-inspired | Environmental utility | Preserves gathered ingredients and creates decorative frost patterns. | Complete collection and seasonal garden tasks. |
| `gale_script` | Gale Script | Underworld-inspired / ALO | Environmental utility | Interacts with wind vanes, chimes and designated wind puzzles. | Complete distinct environmental puzzle families. |
| `stone_script` | Stone Script | Underworld-inspired | Surveying | Identifies known mineral families and examines masonry details. | Catalogue different geological regions. |
| `resonance_script` | Resonance Script | Underworld-inspired | Awareness | Helps distinguish echo patterns in public ruins and sound puzzles. | Record unique acoustic landmarks. |
| `verdure_script` | Verdure Script | Underworld-inspired | Gardening | Identifies plant conditions and assists public garden upkeep. | Maintain varied plant families. |
| `focused_craft` | Focused Craft | Underworld-inspired | Profession | Adds a short focus window to a crafting interaction; it cannot override recipe or quality validation. | Complete different craft disciplines. |
| `memory_imprint` | Memory Imprint | Underworld-inspired | Journal | Attaches a private note or discovery snapshot to the player's journal. | Record verified discoveries and notes. |
| `pattern_recognition` | Pattern Recognition | Underworld-inspired | Puzzle journal | Organises symbols already discovered by the player; never reveals undiscovered solutions. | Complete varied public puzzle logs. |
| `campcraft` | Campcraft | Unital Ring | Survival / profession | Unlocks temporary camp furnishings and convenience layouts. | Build and maintain different approved camp layouts. |
| `weather_readiness` | Weather Readiness | Unital Ring | Preparation | Gives advance information about environmental conditions and suitable travel clothing. | Visit different climate bands and prepare appropriately. |
| `salvage_records` | Salvage Records | Unital Ring | Collection | Converts discovered ruins into one-time collection records and lore notes. | Register unique sites rather than repeatedly harvesting one site. |
| `blueprint_journaling` | Blueprint Journaling | Unital Ring | Crafting | Records unlocked non-combat furniture and settlement blueprints. | Complete diverse building commissions. |
| `companion_journaling` | Companion Journaling | Integral Factor | Social / companion | Tracks dialogue, trust milestones and cosmetic preferences for supported NPCs. | Complete varied companion quests. |
| `guild_logistics` | Guild Logistics | Integral Factor | Social | Organises public project contributions, shared notices and member waypoints. | Complete cooperative settlement projects. |
| `party_wayfinding` | Party Wayfinding | Integral Factor | Social / exploration | Shares discovered landmarks and regroup markers with party members. | Complete group surveys in different regions. |
| `mentor_tasks` | Mentor Tasks | Integral Factor | Social | Records completion of newcomer-friendly exploration and profession lessons. | Help different players with distinct introductory tasks. |

## Implementation guardrails

- These definitions are design references only; they are not registered runtime skills.
- Use stable `snake_case` IDs. Display-name changes must not change stored IDs.
- Cardinal grants mastery only after an authenticated Paper-side outcome event.
- For `glide_control`, the server checks a zone capability and event state. A client cannot turn on flight by sending a local toggle.
- Utility scripts operate only on an allow-listed set of world fixtures. They must never become general-purpose block/entity mutation powers.
- `pattern_recognition` may index clues already seen by the player; it must not reveal hidden answers or private server information.
- Temporary modifiers are source-tagged, expire, and are cleaned up on disconnect or instance disposal.
- Do not create combat versions of these disciplines in this document.
