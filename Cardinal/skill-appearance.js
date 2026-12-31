'use strict';

// Only decorate rows already selected by Brain. Never send the full catalog or a hidden condition.
const catalog = require('./skill-appearance.json');
const item = /^minecraft:[a-z0-9_-]{1,64}$/;
const line = /^[^\p{Cc}§]{1,80}$/u;

function validateStyle(style) {
  const valid = {
    item: v => typeof v === 'string' && item.test(v),
    texture: v => typeof v === 'string' && /^[a-z0-9_-]{1,64}$/.test(v),
    model: v => typeof v === 'string' && /^[a-z0-9_-]{1,64}$/.test(v),
    holder: v => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v),
    label: v => typeof v === 'string' && line.test(v),
    effects: v => Array.isArray(v) && v.length <= 4 && v.every(x => typeof x === 'string' && line.test(x)),
  };
  if (!style || typeof style !== 'object' || Array.isArray(style)) throw Error('Invalid skill style');
  for (const [k,v] of Object.entries(style)) {
    if (!Object.hasOwn(valid,k) || !valid[k](v)) throw Error('Invalid skill appearance field ' + k);
  }
}
for (const group of [catalog.tracks,catalog.trees,catalog.skills,...Object.values(catalog.slots)])
  Object.values(group).forEach(validateStyle);
for (const value of Object.values(catalog.items)) validateStyle({item:value});

function decorate(track) {
  const style = catalog.tracks[track.id];
  const styles = catalog.slots[track.id];
  if (styles && Object.keys(styles).some(n => !/^[1-9][0-9]?$/.test(n) || +n > track.nodes.length))
    throw Error('Invalid skill slot for ' + track.id);
  return {...track,style,styles};
}

function appearance(skill) {
  return {item:catalog.items[skill.icon] ?? 'minecraft:amethyst_shard',
    ...(skill.unique ? {holder:'#FFCB69'} : {}), ...catalog.skills[skill.id]};
}
module.exports = {appearance, decorate, treeStyle: id => catalog.trees[id], validateStyle};
