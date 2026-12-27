'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { validateScene } = require('../Cardinal/scenes');
const { createClient } = require('../Cardinal/client');

function buildPack(root, destination, definition) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'neuron-pack-'));
  const assets = path.join(tmp, 'assets', 'projectcardinal');
  function copy(folder, target) {
    fs.mkdirSync(target, { recursive: true });
    for (const file of fs.readdirSync(folder, { withFileTypes: true })) {
      const src = path.join(folder, file.name), dest = path.join(target, file.name);
      if (!/^[a-z0-9_.-]+$/.test(file.name) || file.isSymbolicLink()) throw new Error('Invalid pack path ' + src);
      if (file.isDirectory()) copy(src, dest);
      else if (file.isFile()) {
        if (file.name.endsWith('.json')) JSON.parse(fs.readFileSync(src, 'utf8'));
        fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
      } else throw new Error('Unsupported pack file ' + src);
    }
  }
  try {
    for (const name of ['Shaders', 'Resources']) {
      const dir = path.join(root, name);
      if (fs.existsSync(dir)) copy(dir, assets);
    }
    const { ambience = {}, holograms = [] } = definition;
    const shaders = [ambience.global, ...(ambience.zones ?? []).map(z => z.shader)].filter(Boolean);
    const required = [...shaders.map(s => 'post_effect/' + s), ...holograms.map(h => 'items/' + h.model)];
    for (const file of required) {
      if (!fs.existsSync(path.join(assets, file + '.json'))) throw new Error('Missing asset ' + file);
    }
    const pack = { description: 'ProjectCardinal ' + definition.id, min_format: [104, 0], max_format: [104, 0] };
    fs.writeFileSync(path.join(tmp, 'pack.mcmeta'), JSON.stringify({ pack }));
    const files = {};
    for (const relative of fs.readdirSync(assets,{recursive:true}).sort()) {
      const file = path.join(assets,relative);
      if (fs.statSync(file).isFile()) {
        const contents = fs.readFileSync(file);
        files[relative.split(path.sep).join('/')] = {
          bytes:contents.length,sha256:createHash('sha256').update(contents).digest('hex')
        };
      }
    }
    const zip = path.join(tmp, 'pack.zip');
    execFileSync('jar', ['--create', '--date=2000-01-01T00:00:00Z', '--no-manifest', '--file', zip, '-C', tmp, 'pack.mcmeta', '-C', tmp, 'assets']);
    const contents=fs.readFileSync(zip);
    const sha1=createHash('sha1').update(contents).digest('hex');
    const sha256=createHash('sha256').update(contents).digest('hex');
    // Stable content IDs let Minecraft reuse an unchanged bundle between floors.
    const id=sha256.slice(0,32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
    const manifest={id,sha1,sha256,bytes:contents.length,files};
    if (fs.existsSync(destination+'.json')) throw Error('Manifest already exists');
    fs.copyFileSync(zip, destination, fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(destination+'.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    console.log('Pack SHA-1',sha1,'UUID',id);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function main([source, option, output]) {
  if (!source || (option && !['--pack', '--register'].includes(option)) || (option === '--pack' && !output)) {
    throw new Error('Usage: node scripts/neuron-scene.js definition.json [--pack new.zip | --register]');
  }
  const def = JSON.parse(fs.readFileSync(source, 'utf8'));
  const entries = validateScene(def);
  console.log('Validated', def.id, entries.size, 'entries');
  if (option === '--pack') buildPack(path.dirname(source), output, def);
  if (option === '--register') {
    if (!process.env.CARDINAL_SHARED_SECRET) throw new Error('Missing CARDINAL_SHARED_SECRET');
    console.log('Registered', await createClient({ node: 'dungeon' }).registerScene(def));
  }
}

main(process.argv.slice(2)).catch(err => { console.error(err.message); process.exitCode = 1; });
