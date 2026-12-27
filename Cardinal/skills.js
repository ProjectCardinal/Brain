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

// Card coordinates are server-owned. Use stable IDs for edges and saved progress.
function node(id, name, x, y, masteryReq, requires, icon, description) {
  return {id,name,x,y,masteryReq,requires,icon,description};
}
function secret(skill, condition) {
  return {...skill, unique:true, condition};
}

const SKILL_TREE = Object.freeze([
  node('iron_sword_basics','Swordcraft',0,2,0,[],'sword','Train with direct sword strikes. Both paths can be learned together.'),
  node('horizontal_arc','Horizontal Arc',1,1,120,['iron_sword_basics'],'slash','Sweep the blade across enemies in front of you.'),
  node('agility_training','Footwork',1,3,150,['iron_sword_basics'],'boots','Recover your footing faster after a dodge.'),
  node('vorpal_strike','Vorpal Strike',2,0,450,['horizontal_arc'],'edge','Commit to a heavy thrust that breaks through a guard.'),
  node('light_sword_spec','Light Blade',2,2,520,['horizontal_arc','agility_training'],'feather','Carry the momentum of a sweep into a quick step.'),
  node('sonic_leap','Sonic Leap',2,4,300,['agility_training'],'wing','Leap towards a target and close the gap with a cut.'),
  node('crescent','Crescent',3,1,650,['vorpal_strike','light_sword_spec'],'moon','Turn a thrust into a rising cut that lifts the target.'),
  node('wind_step','Wind Step',3,3,710,['light_sword_spec','sonic_leap'],'wind','Dash past an enemy and strike from behind.'),
  node('dawn_edge','Dawn Edge',4,2,860,['crescent','wind_step'],'sun','Finish a moving combo with a wide flash of steel.'),
  secret(node('dual_blades','Dual Blades',-1,2,0,['iron_sword_basics'],'dual','Wield two light blades and alternate hands without breaking a combo.'),{reaction:true}),
  secret(node('last_light','Last Light',4,0,800,['crescent'],'totem','Turn a strike at critical health into a short protective ward.'),{feat:'critical_health'}),
  secret(node('needle_rain','Needle Rain',4,4,900,['wind_step'],'rain','Scatter spectral blades along the path of a dash.'),{also:'archery',level:600}),

  node('archery_basics','Archery',0,2,0,[],'bow','Train with bow and crossbow hits. The firing weapon determines mastery.'),
  node('steady_aim','Steady Aim',1,1,120,['archery_basics'],'eye','Hold a drawn bow steady for a more precise shot.'),
  node('quick_draw','Quick Draw',1,3,150,['archery_basics'],'feather','Draw your next arrow faster after a hit.'),
  node('piercing_shot','Piercing Shot',2,0,300,['steady_aim'],'arrow','Pierce the first target and hit an enemy behind it.'),
  node('thread_shot','Thread Shot',2,2,380,['quick_draw','steady_aim'],'web','Tether an enemy to the ground with a precisely timed shot.'),
  node('split_nock','Split Nock',2,4,430,['quick_draw'],'fork','Launch two arrows in a narrow fan.'),
  node('long_sight','Long Sight',3,1,580,['piercing_shot','thread_shot'],'scope','Mark a distant target for follow-up shots.'),
  node('volley','Volley',3,3,640,['thread_shot','split_nock'],'rain','Fire a cluster of arrows into a marked area.'),
  node('starfall','Starfall',4,2,850,['long_sight','volley'],'star','Call down a volley that follows your marked target.'),
  secret(node('horizon_pin','Horizon Pin',4,0,700,['long_sight'],'prism','Pin a distant enemy in place with a beam along the arrow path.'),{feat:'long_range'}),
  secret(node('orbit_quiver','Orbit Quiver',4,4,820,['volley'],'moon','Catch incoming arrows in orbit and return them in a volley.'),{also:'sword',level:550}),
  secret(node('eclipse_arrow','Eclipse Arrow',5,2,1000,['starfall'],'eclipse','Collapse a volley into one arrow that dims the impact zone.'),{}),

  node('claymore_basics','Claymore',0,2,0,[],'heavy','Train with a claymore. Combine sweeping attacks with guard techniques.'),
  node('wide_sweep','Wide Sweep',1,1,120,['claymore_basics'],'slash','Swing through a broad arc to push a group back.'),
  node('heavy_guard','Heavy Guard',1,3,150,['claymore_basics'],'guard','Brace the flat of the blade against an incoming blow.'),
  node('earth_split','Earth Split',2,0,330,['wide_sweep'],'rock','Slam the ground to send a fissure forward.'),
  node('pivot','Iron Pivot',2,2,410,['wide_sweep','heavy_guard'],'gear','Turn a successful block into a spinning counter.'),
  node('guard_break','Guard Break',2,4,300,['heavy_guard'],'hammer','Crush a raised guard with the weight of the blade.'),
  node('tremor','Tremor',3,1,600,['earth_split','pivot'],'fire','Release a second shockwave after a ground slam.'),
  node('rampart','Rampart',3,3,660,['guard_break','pivot'],'wall','Hold a defensive line for allies behind you.'),
  node('mountain_fall','Mountain Fall',4,2,870,['tremor','rampart'],'peak','Convert stored guard force into an overhead strike.'),
  secret(node('sky_anvil','Sky Anvil',4,0,760,['tremor'],'anvil','Drive a plunging strike into the ground to stun nearby enemies.'),{feat:'plunge'}),
  secret(node('mirror_keep','Mirror Keep',4,4,880,['rampart'],'prism','Reflect the first projectile to cross your guard line.'),{also:'archery',level:500}),
  secret(node('world_anchor','World Anchor',5,2,1000,['mountain_fall'],'anchor','Plant the blade to prevent nearby allies from being displaced.'),{}),
  { id:'anti_paralysis', name:'Anti-Paralysis Struggle', requires:[], masteryReq:0 },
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
  tree.secrets = SKILL_TREE.filter(s => s.unique && s.requires.every(id => reachable.has(id)));
  const cells = new Set();
  for (const s of [getSkillDef(tree.root), ...tree.nodes, ...tree.secrets]) {
    const cell = s.x+','+s.y;
    if (cells.has(cell)) throw new Error('Duplicate skill position in '+tree.name);
    cells.add(cell);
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

// Called inside the synchronous player update, before its SQLite transaction.
// The persisted skill row is the only ownership record. Offline players count.
function discover(player, weapon, feat, registry) {
  const tree = WEAPONS.get(weapon);
  const level = player.skills.get(tree.root)?.level ?? 0;
  for (const s of tree.secrets) {
    const c = s.condition;
    if (c.reaction || level < s.masteryReq || player.skills.has(s.id)) continue;
    if (c.feat && c.feat !== feat) continue;
    if (c.also && (player.skills.get(WEAPONS.get(c.also).root)?.level ?? 0) < c.level) continue;
    if (!s.requires.every(id => player.skills.has(id))) continue;
    if (registry.listPlayers().some(p => p.skills.has(s.id))) continue;
    player.skills.set(s.id,{level:1,xp:0});
  }
}

function masterySnapshot(player) {
  return Array.from(WEAPONS, ([id, tree]) => {
    const {level,xp} = player.skills.get(tree.root) ?? {level:0,xp:0};
    const visible = [getSkillDef(tree.root), ...tree.nodes,
      ...tree.secrets.filter(s => player.skills.has(s.id))];
    return {id,name:tree.name,level,xp,nodes:visible.map(s => ({
      id:s.id, name:s.name, x:s.x, y:s.y, icon:s.icon, description:s.description,
      at:s.masteryReq, unlocked:s.id===tree.root || player.skills.has(s.id),
      requires:s.requires, ...(s.unique ? {unique:true} : {})
    }))};
  });
}

module.exports = {
  trainWeapon,
  discover,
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
