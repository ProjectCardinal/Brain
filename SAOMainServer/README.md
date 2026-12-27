# SAOMainServer — Deterministic Worldgen Anchor Blueprint

For client-only landmarks, floor ambience and holograms, follow the [shared scene v2 guide](../SAODungeonServer/SCENES.md). Use the main node's approved link and actual world dimension. Close the scene sender before transferring a player. The dungeon node starts its own sync after the destination pack loads.

## The Actual Goal
Guarantee that **every self-hosted server** places all **6–7 Towns** and **like 8 Quest Monuments** (assume `5×6 chunks` = `80×96 blocks`) at the **exact same `(x, y, z)` coordinates** (e.g., Floor 33 custom Excalibur quest at `500, 12, 300`), even if **terrain between landmarks is randomly generated.**

## Anchors.json explanation
1. **Single Source of actual landmarks (`anchors.json`)**: Ships inside the repo with exact `x, y, z, widthChunks, lengthChunks, schematic` entries per floor. schematic links with FAWE or WorldEdit
2. **One-Time Schematic Stamp**: On first floor boot, a tiny skript loads each `.schem` via FastAsyncWorldEdit at its exact anchor coordinate and marks the region `stamped: true` in `data/stamped.json`.
2. **Hookin with the terrain plugin**: remind me that i have to doccument the skript should like hook into the terrain plugin used aka avoiding the town suffering bedrock edition generation
3. **16-Block Terrain Blend Skript**: Feather terrain height from the schematic edge out 32 blocks into procedural terrain so **monuments never sit on harsh vertical cliffs or in your moms anus**
4. **WorldBorder Scaling**: Set `/worldborder set <sizeBlocks>` using `floorSizingFormula` is automated with Skript:
   - Floor 1: `50,000 × 50,000`
   - Floor 50: `27,728 × 27,728`
   - Floor 100: `5,000 × 5,000`
5. **Plugin Allocation (9 GB RAM / 4 Cores)**:
   - ModelEngine, Citizens, Quests, Skript, MythicMobs, MythicCrucible, FastAsyncWorldEdit, WorldGuard.

## Results:
This ensures the information by the madman who made a wiki for this is persistent regardless if your playing on John's Server or Aaron's Server
