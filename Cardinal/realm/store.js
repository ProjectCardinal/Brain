'use strict';

function install(sql) {
  sql.exec(`
    CREATE TABLE realm_entries (
      kind TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
      due INTEGER, PRIMARY KEY(kind,name)
    ) WITHOUT ROWID;
    CREATE INDEX realm_due ON realm_entries(due) WHERE due IS NOT NULL;
    CREATE TABLE realm_mail (
      seq INTEGER PRIMARY KEY, recipient TEXT NOT NULL, ts INTEGER NOT NULL, body TEXT NOT NULL
    );
    CREATE INDEX realm_inbox ON realm_mail(recipient,seq);
    CREATE TABLE realm_changes (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, operation TEXT NOT NULL,
      ts INTEGER NOT NULL, changes TEXT NOT NULL
    );
    CREATE TABLE realm_requests (
      actor TEXT NOT NULL, token TEXT NOT NULL, expires INTEGER NOT NULL,
      PRIMARY KEY(actor,token)
    ) WITHOUT ROWID;
    CREATE INDEX realm_expiry ON realm_requests(expires);
    CREATE TABLE realm_revisions (uuid TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot TEXT);
  `);
}

function store(sql) {
  const statement = text => sql.prepare(text);
  const lookup=statement('SELECT body FROM realm_entries WHERE kind=? AND name=?');
  const save=statement(`INSERT INTO realm_entries VALUES(?,?,?,?) ON CONFLICT(kind,name)
    DO UPDATE SET body=excluded.body,due=excluded.due`);
  const remove=statement('DELETE FROM realm_entries WHERE kind=? AND name=?');
  const enqueue=statement('INSERT INTO realm_mail(recipient,ts,body) VALUES(?,?,?)');
  const version=statement('SELECT revision FROM realm_revisions WHERE uuid=?');
  const advance=statement(`INSERT INTO realm_revisions VALUES(?,1,?)
    ON CONFLICT(uuid) DO UPDATE SET revision=revision+1,snapshot=excluded.snapshot
    WHERE excluded.snapshot IS NULL OR excluded.snapshot IS NOT snapshot`);
  const cleanPieces=statement(`DELETE FROM realm_entries WHERE kind='piece' AND name GLOB ? AND
    name NOT IN(SELECT ?||':'||item_id FROM inventory WHERE player_id=?)`);
  const parse = row => row && JSON.parse(row.body);
  return {
    get:(kind,id)=>parse(lookup.get(kind,String(id))),
    put(kind,id,body,due=null) {
      const json=JSON.stringify(body);
      if (Buffer.byteLength(json)>262144) throw new RangeError('Record size exceeded');
      save.run(kind,String(id),json,due);
      return body;
    },
    remove:(kind,id)=>remove.run(kind,String(id)),
    due:now=>statement('SELECT kind,name FROM realm_entries WHERE due<=? ORDER BY due LIMIT 16').all(now),
    mail:(to,ts,body)=>enqueue.run(to,ts,JSON.stringify(body)),
    inbox:(to,after)=>statement('SELECT * FROM realm_mail WHERE recipient=? AND seq>? ORDER BY seq LIMIT 50')
      .all(to,after).map(({seq,ts,body})=>({seq,ts,...JSON.parse(body)})),
    claim:(actor,token,now)=>statement('INSERT OR IGNORE INTO realm_requests VALUES(?,?,?)')
      .run(actor,token,now+86400000).changes===1,
    purge:now=>statement('DELETE FROM realm_requests WHERE expires<=?').run(now),
    revision:id=>version.get(id)?.revision??0,
    advance:id=>advance.run(id,null),
    saveInventory(p) {
      if(advance.run(p.uuid,JSON.stringify([...p.inventory].sort((a,b)=>a[0]-b[0]))).changes &&
        /^[a-zA-Z0-9._-]+$/.test(p.uuid)) cleanPieces.run(p.uuid+':*',p.uuid,p.id);
    },
    log:(uuid,op,ts,changes)=>statement('INSERT INTO realm_changes(actor,operation,ts,changes) VALUES(?,?,?,?)')
      .run(uuid,op,ts,JSON.stringify(changes)).lastInsertRowid,
    history:function*(from) {
      for (const row of statement('SELECT * FROM realm_changes WHERE seq>=? ORDER BY seq').iterate(from))
        yield {...row,changes:JSON.parse(row.changes)};
    },
    milestones:id=>statement(`SELECT DISTINCT floor,boss_id FROM boss_clears
      WHERE last_attack_uuid=? OR EXISTS(SELECT 1 FROM json_each(party_json) WHERE value=?) ORDER BY floor`).all(id,id),
    annual:(id,start,end)=>statement(`SELECT floor,boss_id,count(*) AS clears FROM boss_clears
      WHERE cleared_at>=? AND cleared_at<? AND (last_attack_uuid=? OR EXISTS(SELECT 1 FROM json_each(party_json)
      WHERE value=?)) GROUP BY floor,boss_id ORDER BY floor,boss_id`).all(start,end,id,id),
    entries:(kind,after)=>statement('SELECT name,body FROM realm_entries WHERE kind=? AND name>? ORDER BY name LIMIT 50')
      .all(kind,after).map(row=>({name:row.name,body:parse(row)})),
    deposited:item=>statement(`SELECT 1 AS present FROM realm_entries e,json_tree(e.body) j
      WHERE e.kind IN ('book','depot','lot','locker') AND j.key='itemId' AND j.atom=? LIMIT 1`).get(item),
    lastLogin:id=>statement("SELECT max(ts) AS ts FROM audit_log WHERE player_uuid=? AND action IN ('session.admitted','session.committed','session.released')").get(id).ts,
    holderIds:item=>statement(`SELECT p.uuid FROM players p JOIN inventory i ON i.player_id=p.id
      WHERE i.item_id=? AND i.quantity>0`).all(item).map(row=>row.uuid),
    clearMail:id=>statement('DELETE FROM realm_mail WHERE recipient=?').run(id),
    forget(id) {
      statement("DELETE FROM realm_entries WHERE name=? AND kind IN ('quiet','deletion','digest','workUntil','batch','reservation','extraction','escrow')").run(id);
      statement("DELETE FROM realm_entries WHERE substr(name,1,length(?)+1)=?||':' AND kind IN ('piece','block','invites','questDone')").run(id,id);
      statement("DELETE FROM realm_entries WHERE kind='exhibit' AND json_extract(body,'$.owner')=?").run(id);
      statement('DELETE FROM realm_revisions WHERE uuid=?').run(id);
    },
  };
}
module.exports={install,store};
