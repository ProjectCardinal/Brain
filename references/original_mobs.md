# ProjectCardinal Original Creature & Mob Catalogue

Status: original, non-canon creature concepts for world population and encounter variety. Values are first-pass tuning references, not live server configuration.

## Stat conventions

- `HP` is a starting health budget for one creature instance at the listed floor band.
- `Tier` is a content classification, not a player level.
- `Pressure` is an abstract encounter rating from 1–10; it is not a damage value.
- `Awareness` is the approximate detection radius in blocks.
- `Movement` is a relative speed multiplier against the project’s baseline creature speed.
- Behavior labels: `passive`, `neutral`, `territorial`, `guardian`, `event`.

Do not copy these numbers directly into MythicMobs without playtesting. Keep drops cosmetic, crafting, cooking or collection-oriented unless an independently reviewed item definition is added to Cardinal.

## Creature roster

| ID | Display name | Floors | Biome / region | Tier | HP | Pressure | Movement | Awareness | Behavior | Drops / collection |
|---|---|---:|---|---|---:|---:|---:|---:|---|---|
| `greenfield_grazer` | Greenfield Grazer | 1–4 | Meadows and field edges | Common | 34 | 1 | 0.72 | 9 | passive | Grazer Wool, Field Meat, Wildlife Codex entry |
| `lantern_moth` | Lantern Moth | 1–8 | Forest edges and ruins | Common | 12 | 1 | 0.90 | 6 | passive | Luminous Dust, Moth Wing display item |
| `bramble_hound` | Bramble Hound | 2–7 | Hedgerows and woodland tracks | Common | 58 | 3 | 1.18 | 14 | territorial | Bramble Pelt, Trail Token |
| `rootbell_warden` | Rootbell Warden | 3–9 | Deep canopy and root halls | Elite | 210 | 5 | 0.62 | 18 | guardian | Rootbell Resin, Ancient Bark |
| `canal_skimmer` | Canal Skimmer | 4–8 | Canals and shallow water | Common | 48 | 2 | 1.05 | 11 | neutral | Skimmer Scale, River Pearl |
| `vault_mite` | Vault Mite | 5–12 | Ruins and archive rooms | Common | 28 | 2 | 0.83 | 8 | neutral | Dusty Chitin, Archive Fragment |
| `brasswork_attendant` | Brasswork Attendant | 6–12 | Mechanical city districts | Common | 76 | 2 | 0.95 | 12 | event | Brass Filament, Gear Stamp |
| `velvet_maskling` | Velvet Maskling | 7–13 | Festival streets and arena outskirts | Uncommon | 92 | 3 | 1.10 | 16 | event | Painted Thread, Festival Token |
| `moonreed_stag` | Moonreed Stag | 9–16 | River meadows and reed groves | Common | 68 | 2 | 1.22 | 12 | neutral | Moonreed Antler, Meadow Pollen |
| `windglass_wisp` | Windglass Wisp | 10–18 | Plateaus and old shrines | Uncommon | 84 | 3 | 1.30 | 20 | neutral | Windglass Shard, Wisp Journal Entry |
| `reedveil_heron` | Reedveil Heron | 12–20 | Marshes and wetlands | Uncommon | 120 | 3 | 0.92 | 17 | territorial | Reed Plume, Fen Resin |
| `emberback_tortoise` | Emberback Tortoise | 13–23 | Warm springs and basalt shelves | Uncommon | 190 | 4 | 0.48 | 10 | neutral | Warmstone, Tortoise Shell Display |
| `saffron_burrower` | Saffron Burrower | 15–25 | Dunes and salt flats | Common | 104 | 3 | 1.05 | 13 | neutral | Saffron Fibre, Burrow Clay |
| `frostcap_lynx` | Frostcap Lynx | 16–26 | Taiga and snowfields | Uncommon | 145 | 4 | 1.38 | 22 | territorial | Frostcap Fur, Snowpaw Print |
| `hollow_lantern` | Hollow Lantern | 17–30 | Caverns and ruined halls | Elite | 330 | 6 | 0.78 | 24 | guardian | Hollow Glass, Echo Core |
| `cloudrunner_yak` | Cloudrunner Yak | 18–29 | Alpine pasture and cloud terraces | Common | 210 | 2 | 0.60 | 10 | passive | Cloud Wool, Highland Milk |
| `mistfen_crane` | Mistfen Crane | 29–42 | Fog marsh and slow rivers | Uncommon | 225 | 4 | 1.12 | 19 | territorial | Mist Feather, Marsh Pearl |
| `copperhorn_elk` | Copperhorn Elk | 40–55 | Steppe and copper plateau | Elite | 510 | 5 | 1.24 | 26 | territorial | Copper Antler, Highland Hide |
| `glassmere_jelly` | Glassmere Jelly | 68–84 | Mirror lakes and wet caverns | Uncommon | 420 | 3 | 0.70 | 15 | neutral | Glass Gel, Mirror Membrane |
| `skyglass_ray` | Skyglass Ray | 82–96 | Upper cloud fields | Elite | 880 | 6 | 1.40 | 30 | territorial | Skyglass Filament, Aerial Survey Record |
| `stardust_hare` | Stardust Hare | 90–99 | Observatory gardens | Rare | 640 | 2 | 1.55 | 24 | passive | Stardust Fluff, Star Map Fragment |
| `palace_sentinel` | Palace Sentinel | 100 | Ruby Palace outer precinct | Elite | 1,500 | 7 | 0.90 | 32 | guardian | Palace Seal Fragment, Sentinel Codex Entry |

## Population rules

- Use biome tags as the primary spawn filter; do not spawn the same creature everywhere just because the floor range overlaps.
- Give every rare creature a non-combat discovery path (tracks, ambient sound, visible habitat, or NPC clue).
- Limit elite density. A suggested upper bound is one elite spawn group per 8–12 loaded chunks, adjusted after profiling.
- Avoid permanent drops on every spawn cycle. Use a per-player codex/discovery record or rotating collection objectives to reduce farm loops.
- All creature state that affects rewards or progression must be reconciled by the server and recorded through Cardinal-approved events.

## Scaling draft

Use a floor-band multiplier rather than giving every mob a hand-tuned value on every floor:

| Floor band | HP multiplier | Suggested spawn role |
|---|---:|---|
| 1–10 | 1.00 | Learning and settlement outskirts |
| 11–25 | 1.35 | Regional exploration |
| 26–50 | 1.85 | Long-route / dungeon creatures |
| 51–75 | 2.45 | Upper-floor elite ecology |
| 76–100 | 3.10 | ProjectCardinal extended climb |

For a creature’s party-adjusted HP, use `baseHP × floorBandMultiplier × (1 + 0.15 × (partySize - 1))`, capped at `2.0×` the single-player result. Revisit all values after real server profiling; this is only a starting model.
