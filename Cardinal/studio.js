'use strict';

// Drafts never enter the authoritative character inventory, drop tables or live skill catalog.
function install(db) {
  db.exec('CREATE TABLE studio_definitions(kind TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kind,id)) WITHOUT ROWID');
}

function store(sql) {
  const load = sql.prepare('SELECT body FROM studio_definitions WHERE kind=? AND id=?');
  const list = sql.prepare('SELECT body FROM studio_definitions ORDER BY kind,id LIMIT 60');
  const save = sql.prepare('INSERT INTO studio_definitions VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body');
  return {
    find(kind,id) {
      const row = load.get(kind,id);
      return row && JSON.parse(row.body);
    },
    all: () => list.all().map(row=>JSON.parse(row.body)),
    put: entry => save.run(entry.kind,entry.id,JSON.stringify(entry))
  };
}

const id = s => typeof s==='string' && /^[a-z][a-z0-9_]{0,31}$/.test(s);
const resource = s => typeof s==='string' && /^[a-z][a-z0-9_]{0,63}$/.test(s) && s!=='air';
const range = (min,max) => v => Number.isInteger(v) && v>=min && v<=max;
const stats = range(0,1000);
const types = {
  item: {material:resource, damage:stats},
  accessory: {material:resource, slot:s=>['ring','neck','back','face'].includes(s), bonus:stats},
  armor: {material:resource, slot:s=>['head','chest','legs','feet'].includes(s), defense:stats},
  skill: {icon:resource, cooldown:range(0,72000), power:stats},
  mob: {species:resource, health:range(1,100000), damage:stats},
  dungeon: {floor:range(1,100), partySize:range(1,40), boss:id}
};
const record = obj => !!obj && typeof obj==='object' && !Array.isArray(obj);
const exact = (obj,keys) => record(obj) && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
const deny = error => ({v:1,ok:false,error});
const revision = range(0,2147483646);

function validate(entry) {
  if (!record(entry) || !id(entry.kind) || !Object.hasOwn(types,entry.kind)) return 'Choose a supported type.';
  const fields=types[entry.kind];
  if (!exact(entry,['kind','id','revision','name',...Object.keys(fields)]) || !id(entry.id) || !revision(entry.revision))
    return 'Check the identifier and fields.';
  if (typeof entry.name!=='string' || entry.name!==entry.name.trim() || !entry.name || entry.name.length>48 ||
      /[\p{C}§\u2028\u2029]/u.test(entry.name)) return 'Use a plain name up to 48 characters.';
  for (const [field,check] of Object.entries(fields)) if (!check(entry[field])) return 'Invalid '+field+'.';
}

function execute(db,request,uuid,node) {
  if (!record(request) || request.v!==1 || Buffer.byteLength(JSON.stringify(request))>4096) return deny('Invalid request.');
  const {op}=request;
  const success=()=>({v:1,ok:true,op,entries:db.studio.all()});
  if ((op==='open' || op==='list') && exact(request,['v','op'])) return success();
  if (op==='save' && exact(request,['v','op','entry'])) {
    const problem=validate(request.entry);
    if (problem) return deny(problem);
  } else if (op!=='give' || !exact(request,['v','op','kind','id','revision']) ||
      !['item','armor','accessory'].includes(request.kind) || !id(request.id) || !revision(request.revision)) {
    return deny('Unsupported operation.');
  }
  return db.transaction(()=>{
    const {kind,id,revision}=op==='save'?request.entry:request;
    const old=db.studio.find(kind,id);
    if ((old?.revision ?? 0)!==revision) return deny('Definition changed. Refresh before retrying.');
    if (op==='save') {
      if (!old && db.studio.all().length>=60) return deny('Studio has reached its 60-definition limit.');
      if (kind==='dungeon' && !db.studio.find('mob',request.entry.boss)) return deny('Save the boss mob first.');
      db.studio.put({...request.entry,revision:revision+1});
    } else if (!old) return deny('Save this definition first.');
    db.logAudit({playerUuid:uuid,action:'studio.'+op,source:node,detail:{kind,id,revision:op==='save'?revision+1:revision}});
    const result=success();
    if (op==='give') result.sample=old;
    return result;
  });
}

module.exports={install,store,execute};
