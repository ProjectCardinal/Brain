'use strict';

/**
 * Cardinal/skills.js
 * Skill tree definitions and Anti-Paralysis struggle math.
 *
 * `masteryReq` is on the SAO proficiency scale (0-1000). It is RESERVED: enforcement needs per-weapon
 * proficiency tracking, which does not exist yet (see TODO below). Prerequisites (`requires`) are real.
 *
 * TODO [Skill unlock blueprint]:
 *   canUnlock(player, skillId): every id in def.requires is in player.skills AND the player's proficiency
 *   in the prerequisite weapon line >= def.masteryReq. Proficiency source: SAOMainServer reports
 *   weapon-use XP per weapon type -> Cardinal keeps player.proficiency Map<weaponType, number>.
 * TODO [Reaction Speed Tracker]:
 *   Dual Blades is a UNIQUE skill: only the player with the fastest rolling median reaction time holds it
 *   (see reconcileDualBladesHolder in app.js).
 */

const XP_PER_LEVEL = 100;
const MAX_ANTI_PARALYSIS_LEVEL = 100;
const STRUGGLE_XP_PER_PRESS = 2;
const MAX_PRESSES_PER_BATCH = 25;

function calculateAntiParalysisRequirement(masteryLevel, basePresses = 800) {
  const clamped = Math.max(0, Math.min(MAX_ANTI_PARALYSIS_LEVEL, Math.floor(masteryLevel || 0)));
  return Math.max(80, Math.round(basePresses * Math.pow(0.977, clamped)));
}

/**
 * Adds struggle XP to an anti_paralysis skill record (mutates and returns it).
 * @param {{level: number, xp: number}} skill
 * @param {number} presses validated press count
 */
function applyStruggleXp(skill, presses) {
  skill.xp += presses * STRUGGLE_XP_PER_PRESS;
  while (skill.xp >= XP_PER_LEVEL && skill.level < MAX_ANTI_PARALYSIS_LEVEL) {
    skill.xp -= XP_PER_LEVEL;
    skill.level += 1;
  }
  if (skill.level >= MAX_ANTI_PARALYSIS_LEVEL) skill.xp = 0;
  return skill;
}

const SKILL_TREE = Object.freeze([
  { id: 'iron_sword_basics', name: '1H Straight Sword Mastery', requires: [], masteryReq: 0 },
  { id: 'horizontal_arc', name: 'Horizontal & Vertical Arc', requires: ['iron_sword_basics'], masteryReq: 120 },
  { id: 'agility_training', name: 'Agility & Reaction Speed', requires: ['iron_sword_basics'], masteryReq: 150 },
  { id: 'sonic_leap', name: 'Sonic Leap', requires: ['agility_training'], masteryReq: 300 },
  { id: 'vorpal_strike', name: 'Vorpal Strike', requires: ['horizontal_arc'], masteryReq: 450 },
  { id: 'light_sword_spec', name: 'Light Sword Specialization', requires: ['agility_training', 'horizontal_arc'], masteryReq: 520 },
  { id: 'dual_blades', name: 'Dual Blades (Unique Skill)', requires: ['light_sword_spec', 'sonic_leap'], masteryReq: 850, unique: true },
  { id: 'anti_paralysis', name: 'Anti-Paralysis Struggle', requires: [], masteryReq: 0 },
]);

const SKILL_BY_ID = new Map(SKILL_TREE.map((s) => [s.id, s]));

function getSkillDef(id) {
  return SKILL_BY_ID.get(id);
}

/**
 * Throws if the tree has duplicate ids, unknown prerequisites or a cycle. Runs at load time, so a bad edit
 * fails at boot instead of silently producing a skill nobody can unlock.
 */
function validateSkillTree(tree = SKILL_TREE) {
  const byId = new Map();
  for (const s of tree) {
    if (byId.has(s.id)) throw new Error(`Duplicate skill id: ${s.id}`);
    byId.set(s.id, s);
  }
  for (const s of tree) {
    for (const req of s.requires) {
      if (!byId.has(req)) throw new Error(`Skill "${s.id}" requires unknown skill "${req}"`);
    }
  }
  const state = new Map(); // id -> 1 visiting, 2 done
  const visit = (id, trail) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) throw new Error(`Skill prerequisite cycle: ${[...trail, id].join(' -> ')}`);
    state.set(id, 1);
    for (const req of byId.get(id).requires) visit(req, [...trail, id]);
    state.set(id, 2);
  };
  for (const s of tree) visit(s.id, []);
  return true;
}

validateSkillTree();

module.exports = {
  calculateAntiParalysisRequirement,
  applyStruggleXp,
  getSkillDef,
  validateSkillTree,
  SKILL_TREE,
  XP_PER_LEVEL,
  MAX_ANTI_PARALYSIS_LEVEL,
  STRUGGLE_XP_PER_PRESS,
  MAX_PRESSES_PER_BATCH,
};
