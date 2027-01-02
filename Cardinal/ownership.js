'use strict';

const {createHash, randomUUID} = require('node:crypto');
const leaseMs = 120_000;
const reservationMs = 15_000;
const digest = value => createHash('sha256').update(value).digest('hex');
function conflict() { throw Object.assign(new Error('Stale or conflicting player session.'), {status:409}); }

function install(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS bridge_sessions (
    uuid TEXT PRIMARY KEY REFERENCES players(uuid) ON DELETE CASCADE,
    node TEXT NOT NULL CHECK(node IN ('main','dungeon')),
    proof TEXT NOT NULL, deadline INTEGER NOT NULL,
    target TEXT CHECK(target IN ('main','dungeon') AND target != node),
    reserved_until INTEGER NOT NULL DEFAULT 0,
    detached INTEGER NOT NULL DEFAULT 0 CHECK(detached IN (0,1))
  );
  CREATE INDEX IF NOT EXISTS bridge_deadline ON bridge_sessions(deadline);`);
}

// Only this repository writes bridge ownership. It never mutates the in-memory
// player until the caller has observed a successful COMMIT.
function ownership(sql, tx) {
  const get = sql.prepare('SELECT * FROM bridge_sessions WHERE uuid=?');
  const remove = sql.prepare('DELETE FROM bridge_sessions WHERE uuid=?');
  const owner = sql.prepare('UPDATE players SET owner_node=?, updated_at=? WHERE uuid=?');
  const audit = sql.prepare('INSERT INTO audit_log(player_uuid,action,source_node,detail_json,ts) VALUES(?,?,?,?,?)');
  function record(id, event, node, now, target=null) {
    audit.run(id, 'session.'+event, node, JSON.stringify({target}), now);
  }
  function clear(id, now) {
    remove.run(id);
    owner.run('offline',now,id);
  }
  function refresh(id, now) {
    const row = get.get(id);
    if (!row) return;
    if (row.target && row.reserved_until <= now) {
      sql.prepare('UPDATE bridge_sessions SET target=NULL,reserved_until=0 WHERE uuid=?').run(id);
      record(id,'expired',row.node,now,row.target);
      row.target=null;
    }
    if (!row.target && (row.detached || row.deadline<=now)) {
      clear(id,now);
      record(id,'abandoned',row.node,now);
      return;
    }
    return row;
  }
  function check(row,node,lease,now) {
    if (!row || row.detached || row.deadline<=now || row.node!==node ||
        typeof lease!=='string' || lease.length!==36 || row.proof!==digest(lease)) conflict();
  }
  return {
    extract(id,now) {
      return tx(()=>{
        const row=refresh(id,now);
        if(row&&row.node!=='dungeon') conflict();
        clear(id,now);
        sql.prepare('DELETE FROM transfer_tokens WHERE player_uuid=?').run(id);
        record(id,'extracted','admin',now,'main');
      });
    },
    current(id,now) { return tx(()=>refresh(id,now)); },
    check(id,node,lease,now) { check(get.get(id),node,lease,now); },
    sweep(now) {
      return tx(()=>sql.prepare('SELECT uuid FROM bridge_sessions WHERE deadline<=? OR (target IS NOT NULL AND reserved_until<=?)')
        .all(now,now).flatMap(({uuid})=>refresh(uuid,now) ? [] : [uuid]));
    },
    admit(player,node,now,save) {
      const id=player.uuid;
      return tx(()=>{
        const old=refresh(id,now);
        if (old ? old.target!==node : node!=='main') conflict();
        const lease=randomUUID();
        save(player,node);
        sql.prepare('DELETE FROM transfer_tokens WHERE player_uuid=?').run(id);
        sql.prepare(`INSERT INTO bridge_sessions(uuid,node,proof,deadline) VALUES(?,?,?,?)
          ON CONFLICT(uuid) DO UPDATE SET node=excluded.node,proof=excluded.proof,
          deadline=excluded.deadline,target=NULL,reserved_until=0,detached=0`)
          .run(id,node,digest(lease),now+leaseMs);
        record(id,old?'committed':'admitted',node,now);
        return {lease,expiresInMs:leaseMs};
      });
    },
    transition(op,player,node,lease,target,now,save) {
      const id=player.uuid;
      return tx(()=>{
        const row=refresh(id,now);
        check(row,node,lease,now);
        if (op==='heartbeat') {
          sql.prepare('UPDATE bridge_sessions SET deadline=? WHERE uuid=?').run(now+leaseMs,id);
          return {expiresInMs:leaseMs};
        }
        if (op==='prepare') {
          if (row.target || !['main','dungeon'].includes(target) || target===node) conflict();
          save(player,node);
          sql.prepare('UPDATE bridge_sessions SET target=?,reserved_until=? WHERE uuid=?')
            .run(target,now+reservationMs,id);
          record(id,'reserved',node,now,target);
          return {target,expiresInMs:reservationMs};
        }
        if (op==='cancel') {
          if (!row.target) conflict();
          sql.prepare('UPDATE bridge_sessions SET target=NULL,reserved_until=0 WHERE uuid=?').run(id);
          record(id,'cancelled',node,now,row.target);
          return {cancelled:true};
        }
        if (op!=='release') conflict();
        save(player,'offline');
        if (row.target) sql.prepare('UPDATE bridge_sessions SET detached=1 WHERE uuid=?').run(id);
        else clear(id,now);
        record(id,'released',node,now);
        return {released:true};
      });
    },
  };
}
module.exports={install,ownership,leaseMs,reservationMs};
