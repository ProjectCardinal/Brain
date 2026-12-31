'use strict';
const {createClient} = require('../Cardinal/client');
const {nodeKeys} = require('../Cardinal/node-auth');

async function run() {
  const key = process.env.CARDINAL_NODE_SECRET ||
    nodeKeys(process.env.CARDINAL_NODE_SECRETS).get('main');
  if (!key) throw new Error('Main key missing');
  const baseUrl=process.env.CARDINAL_URL || 'http://127.0.0.1:' + (process.env.CARDINAL_PORT || 4928);
  await createClient({node:'main',nodeKey:key,baseUrl}).get('/health');
  console.log('Signed health check passed.');
}
run().catch(()=>{console.error('Health check failed. Verify Brain is running and the main key matches.');process.exitCode=1;});
