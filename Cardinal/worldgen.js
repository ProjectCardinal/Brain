'use strict';

/**
 * Cardinal/worldgen.js
 * Deterministic worldgen anchor planning, WorldGuard region bounds, 16-block smoothstep
 * terrain-height blending math, and crash-recoverable idempotent schematic stamp tracking.
 *
 * Single source of truth: SAOMainServer/anchors-all-100-floors.json.
 * Canonical anchor coordinates remain fixed across rebuilds and generator seeds.
 */

const fs = require('node:fs');
const path = require('node:path');
const { getFloorSizeBlocks } = require('./anchors');

const DEFAULT_ANCHORS_PATH = path.join(__dirname, '..', 'SAOMainServer', 'anchors-all-100-floors.json');
const DEFAULT_BLEND_WIDTH = 16;

function loadAnchorsManifest(manifestPath = DEFAULT_ANCHORS_PATH) {
  const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!data || !Array.isArray(data.floors)) {
    throw new TypeError(`Invalid anchor manifest at ${manifestPath}`);
  }
  const byFloor = new Map();
  for (const f of data.floors) byFloor.set(f.floor, f);
  return { version: data.version ?? 1, byFloor };
}

/**
 * Computes exact block footprint, outer terrain-blend ring, and stable WorldGuard region ID.
 */
function buildAnchorPlan(anchor, { blendWidth = DEFAULT_BLEND_WIDTH } = {}) {
  const widthBlocks = anchor.widthChunks * 16;
  const lengthBlocks = anchor.lengthChunks * 16;
  const x0 = anchor.x - widthBlocks / 2;
  const x1 = anchor.x + widthBlocks / 2;
  const z0 = anchor.z - lengthBlocks / 2;
  const z1 = anchor.z + lengthBlocks / 2;
  const safeId = String(anchor.id).toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return {
    id: anchor.id,
    floor: anchor.floor,
    type: anchor.type,
    name: anchor.name,
    schematic: anchor.schematic,
    origin: { x: anchor.x, y: anchor.y, z: anchor.z },
    footprint: { widthBlocks, lengthBlocks, x0, x1, z0, z1 },
    blendRing: {
      blendWidthBlocks: blendWidth,
      x0: x0 - blendWidth,
      x1: x1 + blendWidth,
      z0: z0 - blendWidth,
      z1: z1 + blendWidth,
    },
    worldGuardRegionId: `sao_${safeId}`,
    terrainPolicy: anchor.type === 'labyrinth' ? 'cliff_pad' : 'flat_pad',
  };
}

function getFloorWorldgenPlan(manifest, floor, { blendWidth = DEFAULT_BLEND_WIDTH } = {}) {
  const fNum = Number(floor);
  if (!Number.isInteger(fNum) || fNum < 1 || fNum > 100) {
    throw new RangeError('floor must be an integer between 1 and 100.');
  }
  const entry = manifest.byFloor.get(fNum);
  if (!entry) throw Object.assign(new Error(`Floor ${fNum} missing from anchor manifest.`), { status: 404 });
  return {
    manifestVersion: manifest.version,
    floor: fNum,
    worldBorderBlocks: getFloorSizeBlocks(fNum),
    halfExtent: getFloorSizeBlocks(fNum) / 2,
    anchors: entry.anchors.map((a) => buildAnchorPlan(a, { blendWidth })),
  };
}

/**
 * Signed distance in blocks outside an anchor's footprint (0 inside or on the edge).
 */
function distanceOutsideFootprint(plan, x, z) {
  const { x0, x1, z0, z1 } = plan.footprint;
  const dx = Math.max(x0 - x, 0, x - x1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return Math.hypot(dx, dz);
}

/**
 * Smoothstep feather blend between anchor pad elevation `anchorY` and procedural `surfaceY`.
 * Inside the footprint (dist <= 0) returns anchorY; beyond blendWidth returns surfaceY.
 */
function blendHeight(surfaceY, anchorY, distBlocks, blendWidth = DEFAULT_BLEND_WIDTH) {
  if (distBlocks <= 0) return anchorY;
  if (blendWidth <= 0 || distBlocks >= blendWidth) return surfaceY;
  const t = distBlocks / blendWidth;
  const smooth = t * t * (3 - 2 * t);
  return Math.round(anchorY + (surfaceY - anchorY) * smooth);
}

/**
 * Atomic JSON stamp ledger (temp write + rename) so a mid-stamp crash can resume cleanly.
 */
function createStampStore(filePath) {
  function readAll() {
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }
  function writeAll(data) {
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }
  return {
    getState(anchorId) {
      return readAll()[anchorId] || { status: 'pending' };
    },
    needsStamp(anchorId) {
      return this.getState(anchorId).status !== 'stamped';
    },
    markInProgress(anchorId, meta = {}) {
      const all = readAll();
      all[anchorId] = { status: 'in_progress', updatedAt: Date.now(), ...meta };
      writeAll(all);
    },
    markStamped(anchorId, meta = {}) {
      const all = readAll();
      all[anchorId] = { status: 'stamped', stampedAt: Date.now(), ...meta };
      writeAll(all);
    },
    list() {
      return readAll();
    },
  };
}

module.exports = {
  DEFAULT_ANCHORS_PATH,
  DEFAULT_BLEND_WIDTH,
  loadAnchorsManifest,
  buildAnchorPlan,
  getFloorWorldgenPlan,
  distanceOutsideFootprint,
  blendHeight,
  createStampStore,
};
