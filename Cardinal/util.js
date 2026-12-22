'use strict';

/**
 * Cardinal/util.js
 * Small dependency-free helpers shared across Cardinal.
 */

const segments = (p) => String(p).split(/[\\/]+/).filter(Boolean);

// 1st, 2nd, 3rd, 4th, ..., 11th, 12th, 13th, ..., 21st, 22nd, 23rd, ..., 101st, 111th
function tile(num) {
  const n = Math.trunc(Number(num));
  if (!Number.isFinite(n)) return String(num);
  const mod100 = Math.abs(n) % 100;
  const mod10 = Math.abs(n) % 10;
  let suffix;
  if (mod100 >= 11 && mod100 <= 13) suffix = 'th';
  else if (mod10 === 1) suffix = 'st';
  else if (mod10 === 2) suffix = 'nd';
  else if (mod10 === 3) suffix = 'rd';
  else suffix = 'th';
  return `${n}${suffix}`;
}

/**
 * Random integer in [min, max] (inclusive).
 * @param {number} min
 * @param {number} max
 * @param {number|(() => number)} [seed] A value in [0, 1) or a function returning one (e.g. a seeded PRNG).
 *   Defaults to Math.random.
 */
function randInt(min, max, seed) {
  const r = typeof seed === 'function' ? seed() : (seed ?? Math.random());
  return Math.floor(r * (max - min + 1)) + min;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

/**
 * Parses an environment-style boolean. process.env values are always strings, so
 * `process.env.DEV || false` is TRUTHY for the string "false" (a classic footgun).
 * @param {unknown} value
 * @param {boolean} [fallback=false] Used when the value is missing or unrecognised.
 */
function parseBool(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === undefined || value === null) return fallback;
  const s = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return fallback;
}

const LOG_LEVELS = new Set(['INFO', 'ERROR', 'WARN', 'ALERT']);

function log(msg, type = 'INFO') {
  const level = LOG_LEVELS.has(String(type).toUpperCase()) ? String(type).toUpperCase() : 'INFO';
  console.log(`[Cardinal] [${level}]: ${msg}`);
}

module.exports = { segments, tile, randInt, clamp, parseBool, log };
