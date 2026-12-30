'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, generateKeyPairSync, randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { openDatabase } = require('../db');
const { createCardinal } = require('../app');
const { createClient } = require('../client');
const { signV2, nodeKeys } = require('../node-auth');

const key = () => randomBytes(32).toString('hex');
const nodeSecrets = {main:key(), dungeon:key(), admin:key()};
const approvalSecret = key();
const neuronKey = generateKeyPairSync('ed25519').privateKey;
const user = () => ({uuid:randomUUID(), username:'RelayTest'});

async function cluster(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cardinal-suite-'));
  const file = join(dir, 'test.sqlite');
  let db, server;
  const state = {offset:0};
  async function close() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    db?.close();
    db = null;
  }
  t.after(async () => { await close(); rmSync(dir, {recursive:true,force:true}); });
  state.open = async () => {
    await close();
    db = openDatabase(file);
    const core = createCardinal({db, nodeSecrets, approvalSecret, neuronKey, clock:()=>Date.now()+state.offset});
    core.hydrate();
    server = core.app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    Object.assign(state, {baseUrl, db, core});
    for (const [node,nodeKey] of Object.entries(nodeSecrets))
      state[node] = createClient({baseUrl,node,nodeKey});
  };
  await state.open();
  return state;
}

test('strict request signature binds method, URI, body and node, with durable replay protection',async t=>{
  const c = await cluster(t);
  const stamp=String(Date.now()), nonce=randomBytes(16).toString('hex');
  const sig=signV2(nodeSecrets.main,stamp,'main',nonce,'GET','/health','');
  const headers={'x-cardinal-version':'2','x-cardinal-nonce':nonce,'x-cardinal-node':'main',
    'x-cardinal-timestamp':stamp,'x-cardinal-signature':sig};
  const status=async (path,extra={},method='GET')=>(await fetch(c.baseUrl+path,{method,headers:{...headers,...extra}})).status;
  assert.equal(await status('/health?q=1'),403);
  assert.equal(await status('/health',{},'POST'),403);
  assert.equal(await status('/health',{'x-cardinal-node':'dungeon'}),403);
  assert.equal(await status('/health',{'x-cardinal-version':'1'}),403);
  assert.equal(await status('/health'),200);
  await c.open();
  assert.equal(await status('/health'),403);
  await assert.rejects(c.main.post('/players',user()), {status:403});
  await assert.rejects(c.dungeon.get('/players'), {status:403});
  const created = await c.admin.post('/players',{...user(),authority:99});
  assert.equal(created.authority,0);
  assert.throws(()=>nodeKeys({main:key(),unlisted:key()}));
  assert.throws(()=>nodeKeys({main:sig,dungeon:sig}));
});
