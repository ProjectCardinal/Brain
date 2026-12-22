# ProjectCardinal Original Player Stats (Design Draft)

Status: **design reference only**. This file does not claim these fields exist in the current Cardinal runtime. `Cardinal/player.js` currently persists identity, currency, state, authority, floor, inventory and skills; this document proposes a future, versioned profile extension.

## Goals

- Give exploration, survival, social play and non-weapon professions meaningful progression.
- Keep core player state authoritative in the private Cardinal process.
- Avoid making a single attribute mandatory for every build.
- Keep weapon damage and weapon performance outside this stat sheet; this draft only defines exploration / resilience / utility attributes.

## Primary attributes

All attributes begin at **10**, use integer values, and have a soft cap at **100**. A normal level-up grants **2 allocation points** in the proposed model. The cap and point award are balance proposals, not canon.

| ID | Display | Purpose | Derived effect (proposal) |
|---|---|---|---|
| `vitality` | Vitality | General resilience | `maxHealth = 100 + 5 × (VIT - 10)` |
| `endurance` | Endurance | Sustained travel and exertion | `maxStamina = 100 + 6 × (END - 10)`; recovery delay is modestly reduced |
| `agility` | Agility | Traversal and movement control | `moveMultiplier = clamp(1 + 0.0015 × (AGI - 10), 1.0, 1.135)` |
| `perception` | Perception | Finding points of interest and reading the environment | `surveyRadius = 8 + 0.12 × (PER - 10)` blocks |
| `focus` | Focus | Composure and status recovery | `statusDurationMultiplier = clamp(1 - 0.0025 × (FOC - 10), 0.775, 1.0)` |
| `craftsmanship` | Craftsmanship | Cooking, tailoring, carpentry and other non-weapon trades | `qualityScoreBonus = min(45, 0.5 × (CRAFT - 10))` |

All formulas are provisional. Round derived values at the final presentation layer, not after every intermediate operation. Use a single shared implementation so the Paper adapters, Cardinal and UI never calculate different values.

## Secondary progression tracks

These should remain separate from primary attributes:

- `characterLevel` / `characterXp`: broad account progression.
- `skills`: individual unlocked utility skills and their level/xp records.
- `proficiency`: optional mastery by profession or activity; do not infer it from a player’s item inventory.
- `floorAccess`: unlocked floor progression, checked by Cardinal.
- `statusMastery`: includes the existing `anti_paralysis` progression; its current formula remains in `Cardinal/skills.js` until deliberately migrated.

## Derived-stat rules

1. Recompute derived values from base attributes; do not persist duplicate derived numbers unless a cache is versioned and invalidated.
2. Clamp every input to the allowed range before calculating.
3. Use integer storage for primary attributes and fixed precision for derived values.
4. Avoid hidden multiplicative stacking. Add all additive bonuses, apply a documented cap, then compute the final result.
5. A temporary buff should be stored as a source-tagged modifier with expiry, not baked into the base attribute.
6. Death, reconnect, transfer, and restart must not duplicate or permanently stack temporary modifiers.

## Example profile shape (proposed)

```json
{
  "schemaVersion": 1,
  "attributes": {
    "vitality": 10,
    "endurance": 10,
    "agility": 10,
    "perception": 10,
    "focus": 10,
    "craftsmanship": 10
  },
  "characterLevel": 1,
  "characterXp": 0,
  "professionMastery": {},
  "temporaryModifiers": []
}
```

## Balance guardrails

- No attribute can directly grant administrative authority, currency, items, or floor access.
- Cardinal validates allocation requests and performs a transaction that checks available points, cap, and idempotency.
- Game servers may cache read-only snapshots but must not become the persistence authority.
- Neuron displays values and gathers input only; it does not get a direct connection to Cardinal.
- Keep accessibility settings (input hold mode, text size, reduced motion) independent of stats.

## Implementation checklist

- [ ] Add a schema migration and default values for existing players.
- [ ] Add a Cardinal allocation service with atomic point spending and audit entries.
- [ ] Add a Paper-side read-only snapshot adapter.
- [ ] Add transfer tests to verify attributes and temporary modifiers survive MainServer ↔ DungeonServer movement exactly once.
- [ ] Add UI display only after the server schema is stable.

## Cross-world non-combat mastery tracks

These are optional secondary mastery tracks inspired by other SAO virtual-world systems. They are not new primary attributes and should not inflate the player's base stat budget.

| Track ID | Display | Purpose | Derived effect (proposal) |
|---|---|---|---|
| `aeronautics` | Aeronautics | Approved glider routes, windways and aerial surveying | Improves route assistance only inside explicitly enabled traversal zones. |
| `environmental_attunement` | Environmental Attunement | Utility-only rune fixtures and environmental puzzles | Unlocks additional supported fixture interactions; never general world editing. |
| `fieldcraft` | Fieldcraft | Camps, climate preparation, gathering records and salvage journals | Unlocks camp layouts and field journal quality-of-life features. |
| `naturalist_lore` | Naturalist Lore | Wildlife, plants and habitat observations | Improves collection detail and non-combat discovery records. |
| `companion_bond` | Companion Bond | Dialogue and non-combat companion milestones | Unlocks cosmetic dialogue options and companion journal entries. |

Track levels are earned from distinct, verified activities. Repeating one fixture, camp placement or survey point must not generate unlimited mastery. `aeronautics` has no effect outside approved event zones.
