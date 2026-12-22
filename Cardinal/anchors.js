'use strict';

/**
 * Cardinal/anchors.js
 * Deterministic floor sizing (50,000 -> 5,000 blocks) and fixed town/quest anchor math.
 */

function getFloorSizeBlocks(floor) {
  const f = Math.max(1, Math.min(100, Math.floor(floor)));
  const t = (f - 1) / 99;
  const raw = 50000 + (5000 - 50000) * t;
  return Math.round(raw / 16) * 16;
}

module.exports = { getFloorSizeBlocks };
