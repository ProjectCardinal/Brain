'use strict';
// Original 16px winged running shoe for the example server pack. No client assets required.
const fs = require('node:fs');
const path = require('node:path');
const {deflateSync, crc32} = require('node:zlib');
const pixels = [
  '................',
  '.............ww.',
  '..........wwwaw.',
  '.......wwwaaaw..',
  '....wwwaaaaww...',
  '....wmaawwwaww..',
  '.....wmwaaaaw...',
  '...kkwmawwww....',
  '..kwkkwmmwk.....',
  '..kaawkkwk......',
  '...kaammkk......',
  '...kmawwwakk....',
  '..kmmmaaaaamkk..',
  '..kwwwwwwwwwwk..',
  '...kkkkkkkkkk...',
  '................'
];
const palette={'.':0,w:0xf5fffaff,a:0x89ffdaff,m:0x23ba97ff,k:0x0b464aff};
const u32 = n => { const b=Buffer.alloc(4); b.writeUInt32BE(n); return b; };
function chunk(type,bytes) {
  const payload=Buffer.concat([Buffer.from(type),bytes]);
  return Buffer.concat([u32(bytes.length),payload,u32(crc32(payload))]);
}
const data=Buffer.concat(pixels.map(row => {
  if(row.length!==16) throw Error('Icon width');
  return Buffer.concat([Buffer.of(0), ...Array.from(row,c=>u32(palette[c]))]);
}));
const dir=path.join(__dirname,'../SAODungeonServer/example-scene/Resources/textures/gui/skills');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'agility.png'), Buffer.concat([
  Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([u32(16),u32(16),Buffer.of(8,6,0,0,0)])),
  chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))
]));
