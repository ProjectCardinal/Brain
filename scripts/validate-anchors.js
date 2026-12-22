'use strict';

/**
 * scripts/validate-anchors.js
 * Sanity-checks SAOMainServer/anchors-all-100-floors.json before you build schematics against it.
 *   npm run check:anchors            (exit code 1 if any ERROR is found)
 *
 * Checks: floor size matches Cardinal's taper formula, every anchor sits fully inside the floor border,
 * no two anchors overlap (with a safety margin for the terrain-blend ring), ids are unique, town / quest
 * counts match the floor header, and every floor has exactly one labyrinth.
 */

const fs = require('node:fs');
const path = require('node:path');
const { getFloorSizeBlocks } = require('../Cardinal/anchors');

const file = process.argv[2] || path.join(__dirname, '..', 'SAOMainServer', 'anchors-all-100-floors.json');
const BLEND_MARGIN_BLOCKS = Number(process.env.ANCHOR_MARGIN) || 0; // raise (e.g. 32) to demand a gap for terrain blending

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const errors = [];
const warnings = [];

function rect(a) {
  const w = a.widthChunks * 16;
  const l = a.lengthChunks * 16;
  return { x0: a.x - w / 2, x1: a.x + w / 2, z0: a.z - l / 2, z1: a.z + l / 2 };
}

if (data.floors.length !== 100) errors.push(`Expected 100 floors, found ${data.floors.length}.`);

for (const f of data.floors) {
  const tag = `floor ${f.floor}`;
  const expected = getFloorSizeBlocks(f.floor);
  if (f.sizeBlocks !== expected) errors.push(`${tag}: sizeBlocks ${f.sizeBlocks} != formula ${expected}.`);
  if (f.halfExtent !== f.sizeBlocks / 2) errors.push(`${tag}: halfExtent is not sizeBlocks / 2.`);

  const ids = new Set();
  const counts = { town: 0, quest: 0, labyrinth: 0 };
  for (const a of f.anchors) {
    if (ids.has(a.id)) errors.push(`${tag}: duplicate id ${a.id}.`);
    ids.add(a.id);
    counts[a.type] = (counts[a.type] || 0) + 1;
    if (a.floor !== f.floor) errors.push(`${tag}: anchor ${a.id} claims floor ${a.floor}.`);
    const r = rect(a);
    if (r.x0 < -f.halfExtent || r.x1 > f.halfExtent || r.z0 < -f.halfExtent || r.z1 > f.halfExtent) {
      errors.push(`${tag}: ${a.id} (${a.x}, ${a.z}) crosses the floor border (+/-${f.halfExtent}).`);
    }
    if (!Number.isInteger(a.y) || a.y < -64 || a.y > 319) errors.push(`${tag}: ${a.id} has invalid y=${a.y}.`);
  }
  if (counts.town !== f.townCount) errors.push(`${tag}: header says ${f.townCount} towns, found ${counts.town}.`);
  if (counts.quest !== f.questSpotCount) errors.push(`${tag}: header says ${f.questSpotCount} quest spots, found ${counts.quest}.`);
  if (counts.labyrinth !== 1) errors.push(`${tag}: expected exactly 1 labyrinth, found ${counts.labyrinth}.`);

  for (let i = 0; i < f.anchors.length; i++) {
    for (let j = i + 1; j < f.anchors.length; j++) {
      const p = rect(f.anchors[i]);
      const q = rect(f.anchors[j]);
      const m = BLEND_MARGIN_BLOCKS;
      if (p.x0 < q.x1 + m && q.x0 < p.x1 + m && p.z0 < q.z1 + m && q.z0 < p.z1 + m) {
        errors.push(`${tag}: ${f.anchors[i].id} overlaps ${f.anchors[j].id}${m ? ` (margin ${m})` : ''}.`);
      }
    }
  }
}

const placeholders = data.floors.flatMap((f) => f.anchors).filter((a) => /^(Quest Monument \d+|Floor \d+ (Settlement|Gate Town|Labyrinth Tower))/.test(a.name));
if (placeholders.length) warnings.push(`${placeholders.length} anchors still have placeholder names (see references/floor_biomes.md and scripts/apply-floor-names.js).`);

warnings.forEach((w) => console.log(`WARN  ${w}`));
errors.forEach((e) => console.log(`ERROR ${e}`));
console.log(errors.length ? `\n${errors.length} error(s).` : `OK: ${data.floors.length} floors validated.`);
process.exit(errors.length ? 1 : 0);
