'use strict';

const {writeFileSync} = require('node:fs');
const {randomBytes} = require('node:crypto');

function initialize(path = '.env') {
  const key = () => randomBytes(32).toString('hex');
  const registry = {main:key(), dungeon:key(), admin:key()};
  const settings = [
    'CARDINAL_HOST=127.0.0.1', 'CARDINAL_PORT=4928', 'CARDINAL_DB_PATH=./data/cardinal.sqlite',
    'CARDINAL_STUDIO_ENABLED=false',
    'CARDINAL_LOG_FILE=./data/logs/cardinal.log', 'CARDINAL_LOG_MAX_BYTES=5242880', 'CARDINAL_LOG_KEEP=3',
    'CARDINAL_MAX_INVENTORY_SLOTS=54', 'DUAL_BLADES_MIN_SAMPLES=5', 'CARDINAL_BACKUP_KEEP=14',
    "CARDINAL_NODE_SECRETS='" + JSON.stringify(registry) + "'",
    'CARDINAL_ADMIN_APPROVAL_SECRET=' + key(), 'CARDINAL_PROFILING_APPROVAL_SECRET=' + key(),
    'CARDINAL_MAX_PLAYERS=100', 'VELOCITY_PORT=25565', 'MAIN_SERVER_PORT=25566',
    'DUNGEON_SERVER_PORT=25567', 'MAIN_SERVER_RAM=9G', 'DUNGEON_SERVER_RAM=4G', 'VELOCITY_RAM=1G',
  ];
  writeFileSync(path,settings.join('\n')+'\n',{flag:'wx',mode:0o600});
}

if (require.main === module) {
  try {
    initialize();
    console.log('Created private Brain configuration. Provision only the assigned key to each node.');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.log('Existing configuration preserved. Check MIGRATION_PLAN.md before starting.');
  }
}
module.exports={initialize};
