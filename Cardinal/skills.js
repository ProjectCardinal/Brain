'use strict';

/**
 * Cardinal/skills.js
 * Skill tree definitions and Anti-Paralysis struggle math.
 *
 * Each weapon line uses an existing player_skills record for level and remaining XP.
 * Thresholds use the 0–1000 mastery scale. Unique skills have their own award logic.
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
  { id: 'archery_basics', name: 'Archery Mastery', requires: [], masteryReq: 0 },
  { id: 'steady_aim', name: 'Steady Aim', requires: ['archery_basics'], masteryReq: 120 },
  { id: 'quick_draw', name: 'Quick Draw', requires: ['archery_basics'], masteryReq: 150 },
  { id: 'piercing_shot', name: 'Piercing Shot', requires: ['steady_aim'], masteryReq: 300 },
  { id: 'claymore_basics', name: 'Claymore Mastery', requires: [], masteryReq: 0 },
  { id: 'wide_sweep', name: 'Wide Sweep', requires: ['claymore_basics'], masteryReq: 120 },
  { id: 'heavy_guard', name: 'Heavy Guard', requires: ['claymore_basics'], masteryReq: 150 },
  { id: 'guard_break', name: 'Guard Break', requires: ['heavy_guard'], masteryReq: 300 },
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

const WEAPONS = new Map([
  ['sword', {name:'Sword', root:'iron_sword_basics'}],
  ['archery', {name:'Archery', root:'archery_basics'}],
  ['claymore', {name:'Claymore', root:'claymore_basics'}],
]);
const MAX_MASTERY = 1000;
const XP_PER_HIT = 10;

// Resolve descendants in prerequisite order, even if definitions are reordered.
for (const tree of WEAPONS.values()) {
  const reachable = new Set([tree.root]);
  tree.nodes = [];
  for (;;) {
    const node = SKILL_TREE.find(s => !s.unique && !reachable.has(s.id) &&
      s.requires.length && s.requires.every(id => reachable.has(id)));
    if (!node) break;
    tree.nodes.push(node);
    reachable.add(node.id);
  }
}

function trainWeapon(player, weapon) {
  const tree = WEAPONS.get(weapon);
  if (!tree) throw new TypeError('Unknown weapon line.');
  const previous = player.skills.get(tree.root) ?? {level:0,xp:0};
  const total = Math.min(MAX_MASTERY * XP_PER_LEVEL, previous.level * XP_PER_LEVEL + previous.xp + XP_PER_HIT);
  const level = Math.floor(total / XP_PER_LEVEL);
  player.skills.set(tree.root, {level, xp:total % XP_PER_LEVEL});
  for (const skill of tree.nodes) {
    if (!player.skills.has(skill.id) && level >= skill.masteryReq && skill.requires.every(id => player.skills.has(id))) {
      player.skills.set(skill.id, {level:1, xp:0});
    }
  }
}

function masterySnapshot(player) {
  return Array.from(WEAPONS, ([id, tree]) => {
    const {level,xp} = player.skills.get(tree.root) ?? {level:0,xp:0};
    return {id,name:tree.name,level,xp,nodes:tree.nodes.map(skill => ({
      name:skill.name, at:skill.masteryReq, unlocked:player.skills.has(skill.id),
      requires:skill.requires.filter(key => key !== tree.root).map(key => getSkillDef(key).name)
    }))};
  });
}

module.exports = {
  trainWeapon,
  masterySnapshot,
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
