'use strict';

// Local operator utility. It never receives a credential over argv and never opens a listener.
const {createClient}=require('../Cardinal/client');
const {nodeKeys}=require('../Cardinal/node-auth');

async function main() {
  const env=process.env;
  if (env.NODE_ENV!=='development' || env.CARDINAL_STUDIO_ENABLED!=='true') throw Error();
  const [uuid,level,...extra]=process.argv.slice(2);
  if (extra.length || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(uuid) || !/^(?:[0-9]|10|999)$/.test(level)) throw Error();
  const nodeKey=nodeKeys(env.CARDINAL_NODE_SECRETS).get('admin');
  const approval=env.CARDINAL_ADMIN_APPROVAL_SECRET;
  if (!nodeKey || !approval) throw Error();
  const client=createClient({baseUrl:'http://127.0.0.1:'+(Number(env.CARDINAL_PORT)||4928),node:'admin',nodeKey,approval});
  if ((await client.get('/health')).studioAvailable!==true) throw Error();
  await client.post('/internal/authority/grant',{uuid,authority:Number(level)});
  console.log('Development authority updated. Reconnect to refresh Studio.');
}

main().catch(()=>{
  console.error('Authority change refused. Check development configuration, admin approval, registered account and requested level.');
  process.exitCode=1;
});
