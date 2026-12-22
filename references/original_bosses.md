# ProjectCardinal Original Boss & Major Encounter Concepts

Status: original encounter concepts. They are deliberately not presented as author-canon boss identities. Each encounter centres on arena state, observation, positioning, and environmental objectives rather than graphic descriptions.

All numbers are initial tuning budgets for a **four-player party**. The server should scale health by `1 + 0.15 × (partySize - 1)`, capped at `1.45×`, and scale simultaneous objectives separately. Use one authoritative encounter instance ID per dungeon run.

| ID | Floor | Encounter name | Type | HP budget | Pressure | Arena identity | Main encounter loop | Reward theme |
|---|---:|---|---|---:|---:|---|---|---|
| `verdant_archive_keeper` | 8 | Verdant Archive Keeper | Floor boss proposal | 2,400 | 4 | Root library beneath a forest-elf archive | Read three changing runes, route light through the canopy mirrors, then stabilise the archive seal. | Kares-O Archive Seal, Verdant Resin |
| `mireglass_conservator` | 12 | Mireglass Conservator | Optional dungeon boss | 2,900 | 5 | Flooded glasshouse with moving water levels | Raise or lower four sluice gates in the correct order while keeping the central lens dry. | Mireglass, Conservator’s Ledger |
| `solen_daywell_regent` | 20 | Solen Daywell Regent | Regional boss | 3,600 | 5 | Sun dial plaza and rotating shadow court | Align the daywell’s shadow markers; the arena alternates between sunlit and shaded safe zones. | Daywell Prism, Golden Hour Token |
| `wandering_bough` | 35 | The Wandering Bough | Field boss | 4,200 | 6 | Forest paths that rearrange between phases | Track the stable landmarks, identify the false paths, and activate the four memory stones. | Boughheart Resin, Hill Memory Fragment |
| `western_sky_observatory` | 55 | Western Sky Observatory | Optional major encounter | 5,200 | 6 | Snowbound observatory beside the western peaks | Keep three astronomical instruments synchronised through visibility and weather changes. | Crystallite Dust (decorative/crafting reference), Observatory Chart |
| `frostglass_choir` | 68 | Frostglass Choir | Floor boss proposal | 6,800 | 7 | Glacial hall with resonant crystal panels | Match the room’s repeating sound pattern and stabilise the panels before the arena cycle completes. | Frostglass Core, Choir Codex |
| `meridian_registrar` | 76 | Meridian Registrar | Floor boss proposal | 8,200 | 7 | Ark Sophia branch archive / clockwork gate hall | Coordinate party members across timed floor plates and restore the route registry. | Meridian Seal, Gate Registry Page |
| `starfall_cartographer` | 85 | Starfall Cartographer | Floor boss proposal | 10,000 | 8 | Observatory above a meteor-glass basin | Reconstruct the constellation map as the arena’s starfield shifts; each correct alignment unlocks the next chamber state. | Starfall Atlas, Skyglass Core |
| `solstice_archivist` | 95 | Solstice Archivist | Floor boss proposal | 12,500 | 8 | Four-season archive garden | Restore the four seasonal rooms in a sequence inferred from environmental clues. | Solstice Index, Everbloom Seed |
| `cardinals_crown` | 100 | Cardinal’s Crown | ProjectCardinal final encounter | 16,000 | 9 | Ruby Palace / Cardinal spire | Complete a multi-room systems audit: reconcile floor seals, party markers and the final registry before the instance can resolve. | World Seed Fragment, Cardinal Crown Cosmetic |

## Encounter state machine

Use the same server-side lifecycle for every major encounter:

`DORMANT → INTRO → ACTIVE → INTERMISSION → RESOLVED`

Failure / cleanup states:

`ACTIVE → FAILED → CLEANUP` and `any state → DISPOSED`.

- `DORMANT`: wait for the configured entry condition; do not create a reward claim.
- `INTRO`: lock the encounter’s participant list and publish a short UI briefing.
- `ACTIVE`: run the puzzle / arena-state loop; only server-side objective completion counts.
- `INTERMISSION`: pause or transition environmental state; retain the encounter instance ID.
- `RESOLVED`: write the completion result once and ask Cardinal to issue idempotent rewards.
- `FAILED`: mark the attempt outcome but do not mint rewards.
- `CLEANUP`: remove temporary entities, timers, UI state and region flags owned by this encounter.

## Anti-duplication and instance isolation

- Reward claims must use an immutable `encounterId` / `runId` and a unique completion key.
- Cardinal remains the source of truth for Col, item ownership, unlocks, and first-clear records.
- Paper servers simulate the live arena and submit signed outcome records; they do not mint persistent inventory state themselves.
- A reconnect must resume or safely fail the same run, never silently start a second rewardable copy.
- Cleanup must target only entities, blocks and variables tagged with that encounter instance.

## Canon / originality boundary

The existing reference already names canonical or story-associated encounters such as Illfang, Asterius, Nerius, Wythege, Fuscus, Gleam Eyes, Skull Reaper, Nicholas the Renegade and X’rphan the White Wyrm. This file does not add new lore to those characters. Every encounter in the table above is an original ProjectCardinal proposal unless its row says otherwise.
