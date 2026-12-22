'use strict';

/**
 * Temporary external-plugin existence checks.
 * These return 'unverified' until exact plugin versions and APIs are pinned.
 * Do not interpret true as proof that the referenced external definition exists.
 */

function checkMythicMobExists(identifier) {
  // TODO: After pinning the MythicMobs version, verify the plugin is enabled, validate the
  // identifier format, query the documented mob/template registry, and return false when the
  // template is absent. Distinguish a missing mob from a plugin/API failure and test both.
  void identifier;
  return 'unverified';
}

function checkMythicCrucibleItemExists(identifier) {
  // TODO: After pinning the MythicCrucible version, verify the plugin is enabled, resolve the
  // identifier through its documented item registry, and return false for an unknown item.
  // Test missing IDs, disabled plugin, malformed IDs, and API errors against that exact version.
  void identifier;
  return 'unverified';
}

function checkMythicDungeonExists(identifier) {
  // TODO: After pinning the MythicDungeons version, verify the plugin is enabled, query its
  // documented dungeon-definition registry, and distinguish unknown dungeon IDs from runtime
  // integration failures. Add integration tests for each supported dungeon state.
  void identifier;
  return 'unverified';
}

module.exports = { checkMythicMobExists, checkMythicCrucibleItemExists, checkMythicDungeonExists };
