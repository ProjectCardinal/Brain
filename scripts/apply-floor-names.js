#!/usr/bin/env node
'use strict';

/**
 * Replace generic anchor display labels with deterministic names from references/floor_biomes.json.
 * This script intentionally changes only anchor `name` values and floor `canonTitle` labels.
 * Coordinates, IDs, counts, Y values, bounds, sizes, and schematic paths are never changed.
 * Usage: npm run apply:floor-names [path-to-anchors-all-100-floors.json]
 */
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const dataPath = path.join(root, 'references', 'floor_biomes.json');
const defaultPath = path.join(root, 'SAOMainServer', 'anchors-all-100-floors.json');
const targetPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultPath;
const floorData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const specs = new Map(floorData.floors.map((entry) => [entry.floor, entry]));
const anchorsData = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
let renamed = 0;

for (const floor of anchorsData.floors) {
  const spec = specs.get(floor.floor);
  if (!spec) throw new Error(`Missing floor_biomes.json entry for floor ${floor.floor}`);
  floor.canonTitle = `Floor ${floor.floor} — ${spec.title}`;

  for (const anchor of floor.anchors) {
    if (anchor.type === 'town') {
      const match = anchor.id.match(/^f\d+-town-(\d+)$/);
      const slot = match ? Number(match[1]) : -1;
      if (/^Floor \d+ (?:Settlement|Gate Town)/.test(anchor.name)) {
        const next = spec.settlementNames[slot];
        if (!next) throw new Error(`No settlement name for ${anchor.id}`);
        anchor.name = next;
        renamed += 1;
      }
    } else if (anchor.type === 'quest') {
      const match = anchor.id.match(/^f\d+-quest-(\d+)$/);
      const slot = match ? Number(match[1]) - 1 : -1;
      if (/^Quest Monument \d+$/.test(anchor.name)) {
        const next = spec.questSites[slot];
        if (!next) throw new Error(`No quest-site name for ${anchor.id}`);
        anchor.name = next;
        renamed += 1;
      }
    } else if (anchor.type === 'labyrinth' && /^Floor \d+ Labyrinth Tower$/.test(anchor.name)) {
      anchor.name = spec.labyrinthName;
      renamed += 1;
    }
  }
}

// Write the full registry.
fs.writeFileSync(targetPath, `${JSON.stringify(anchorsData, null, 2)}\n`, 'utf8');

// Keep anchors.json sample entries in sync when operating on the default full registry.
if (targetPath === defaultPath) {
  const samplePath = path.join(root, 'SAOMainServer', 'anchors.json');
  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
  const byId = new Map(anchorsData.floors.flatMap((f) => f.anchors.map((a) => [a.id, a])));
  for (const sampleFloor of sample.sampleFloors || []) {
    const fullFloor = anchorsData.floors.find((f) => f.floor === sampleFloor.floor);
    if (!fullFloor) continue;
    sampleFloor.canonTitle = fullFloor.canonTitle;
    for (const anchor of sampleFloor.anchors || []) {
      const updated = byId.get(anchor.id);
      if (updated) anchor.name = updated.name;
    }
  }
  fs.writeFileSync(samplePath, `${JSON.stringify(sample, null, 2)}\n`, 'utf8');
}

console.log(`Renamed ${renamed} placeholder anchors in ${path.relative(root, targetPath)}.`);
console.log('All anchor IDs, coordinates, dimensions, and schematic paths were preserved.');
