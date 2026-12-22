# ProjectCardinal Original Non-Combat Equipment, Tools and Collectibles

Status: original design proposals for travel, exploration, crafting, social play and world interaction. These are not claimed as canonical SAO items. This document intentionally excludes weapon items and combat equipment.

| Item ID | Display name | Category | Concept / use | Suggested source | Rarity |
|---|---|---|---|---|---|
| `skyfeather_cloak` | Skyfeather Cloak | Travel apparel | Cosmetic cloak with a subtle wind motif; no universal flight. | ALO-inspired festival tailor | Uncommon |
| `windglass_compass` | Windglass Compass | Navigation tool | Points toward the nearest discovered windway marker, never undiscovered content. | Observatory commission | Rare |
| `surveyors_lens` | Surveyor's Lens | Exploration tool | Adds a clean overlay for recording landmarks and map annotations. | Cartographer guild | Uncommon |
| `waterproof_map_case` | Waterproof Map Case | Utility accessory | Protects player-authored map pages and expedition notes. | Town artisan | Common |
| `field_canteen` | Field Canteen | Travel utility | Stores a configurable amount of ordinary water for optional travel-preparation systems. | General merchant | Common |
| `folded_shelter_kit` | Folded Shelter Kit | Camp utility | Places a temporary, non-claiming camp prop in approved zones. | Campcraft commission | Uncommon |
| `camp_roll` | Camp Roll | Camp utility | Cosmetic sleeping mat and camp comfort furnishing; no forced sleep mechanic. | Tailor / general merchant | Common |
| `weather_vane_token` | Weather Vane Token | Puzzle utility | Activates designated wind-direction indicators in public puzzle spaces. | Windway trials | Uncommon |
| `lumen_token` | Lumen Token | Utility collectible | Powers supported lamps and inscription fixtures for a limited duration. | Archive or shrine collection | Common |
| `resonance_chime` | Resonance Chime | Puzzle utility | Tunes public bell and echo puzzles; cannot affect entities. | Artisan commission | Uncommon |
| `seed_satchel` | Seed Satchel | Gardening utility | Stores discovered decorative and settlement-garden seeds. | Botanical collection | Common |
| `gardeners_ledger` | Gardener's Ledger | Journal | Tracks plant discoveries and public garden contributions. | Garden quest | Common |
| `memory_prism` | Memory Prism | Journal collectible | Stores a short in-game discovery record or text note, subject to privacy settings. | Archive quest | Rare |
| `guild_project_seal` | Guild Project Seal | Social collectible | Records a player's contribution to a public guild construction project. | Guild hall milestone | Uncommon |
| `companion_bell` | Companion Bell | Companion accessory | Cosmetic signal accessory for supported non-combat companion interactions. | Companion quest | Uncommon |
| `blueprint_folio` | Blueprint Folio | Crafting utility | Stores unlocked furniture, signage and camp layout blueprints. | Builder commission | Common |
| `repairers_case` | Repairer's Case | Profession tool | Organises non-combat crafting materials and settlement-maintenance supplies. | Carpenter / artisan | Uncommon |
| `field_observation_book` | Field Observation Book | Collection / journal | Records wildlife sightings, plant details and environmental discoveries. | Naturalist quest | Common |

## Item-system notes

- `memory_prism` and all journal features must obey visibility controls: private by default; sharing is explicit.
- `folded_shelter_kit` creates temporary props only. It does not claim land, bypass region protections or persist a structure without server approval.
- `windglass_compass` may point only to markers that the player has already discovered or that are intentionally public.
- `blueprint folio` stores references to server-approved blueprint IDs, not arbitrary client-supplied block data.
- Items with a persistent owner must use Cardinal's item ID and ownership record. Minecraft ItemStacks are representations, not the ownership authority.
- These definitions require later schema review before implementation. They do not imply that any item exists in the current Cardinal database.
