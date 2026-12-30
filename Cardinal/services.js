'use strict';

const {equal} = require('./node-auth');
const {loadAnchorsManifest, getFloorWorldgenPlan} = require('./worldgen');
const {CAPABILITY_SET, buildPanelDescriptor, executePanelAction, createCooldownTracker} = require('./systemPanel');
const {SKILL_TREE} = require('./skills');

function fail(status, message) { throw Object.assign(new Error(message), {status}); }

// Apply the C equipment model without exposing a partially persisted mutation in the registry.
function change(db, player, node, event, update) {
  const next = Object.assign(Object.create(Object.getPrototypeOf(player)), player, {
    proficiency: new Map(player.proficiency), equipment: {...player.equipment},
    capabilities: new Set(player.capabilities), skills: new Map(player.skills),
  });
  const result = db.transaction(() => {
    const result = update(next);
    db.savePlayer(next);
    db.logAudit({playerUuid:player.uuid,source:node,action:event,detail:result});
    return result;
  });
  next.clearDirty();
  Object.assign(player,next);
  return result;
}

function install(app, {db, registry, requirePlayer, payload, source, approvalSecret, keys, clock, scenes}) {
  let manifest;
  const cooldowns = createCooldownTracker();

  app.get('/internal/worldgen/floor/:floor/anchors', (req,res)=>{
    const floor=Number(req.params.floor);
    const width=Number(req.query.blendWidth ?? 16);
    if (!Number.isInteger(floor) || floor<1 || floor>100 || !Number.isInteger(width) || width<0 || width>128)
      fail(400,'Invalid floor or blend width');
    manifest ??= loadAnchorsManifest();
    res.json(getFloorWorldgenPlan(manifest,floor,{blendWidth:width}));
  });

  for (const op of ['authority/grant','capabilities/grant','capabilities/revoke']) {
    app.post('/internal/'+op,(req,res)=>{
      if (!keys || source(req)!=='admin' || !equal(req.get('x-cardinal-approval'),approvalSecret))
        fail(403,'Operator approval required');
      const {uuid,authority,capability}=payload(req);
      const player=requirePlayer(uuid);
      const state=change(db,player,'admin',op.replace('/','.'),p=>{
        if (op==='authority/grant') {
          if (!Number.isSafeInteger(authority)) fail(400,'Invalid authority');
          p.setAuthority(authority);
          return {authority,authorityClass:p.authorityClass,panelRevision:p.panelRevision};
        }
        if (!CAPABILITY_SET.has(capability)) fail(400,'Unknown capability');
        if (op.endsWith('/grant')) {
          db.grantCapability(uuid,capability,'admin');
          p.capabilities.add(capability);
        } else {
          db.revokeCapability(uuid,capability);
          p.capabilities.delete(capability);
        }
        return {capability,panelRevision:p.bumpPanelRevision()};
      });
      res.json({ok:true,uuid,...state,capabilities:[...player.capabilities].sort()});
    });
  }

  for (const op of ['equipment/equip','equipment/unequip','proficiency','skills/unlock']) {
    app.post('/players/:uuid/'+op,(req,res)=>{
      if (!keys || source(req)!=='admin') fail(403,'Operator required');
      const body=payload(req);
      const player=requirePlayer(req.params.uuid);
      const result=change(db,player,source(req),op.replace('/','.'),p=>{
        switch (op) {
          case 'equipment/equip': return {equipment:p.equipItem(body.slot,body.itemId)};
          case 'equipment/unequip': return {equipment:p.unequipSlot(body.slot)};
          case 'proficiency': return p.addProficiency(body.weaponType,body.amount);
          default: {
            // Compatibility acknowledgement only. Never write arbitrary skill IDs or bypass mastery.
            const skill=SKILL_TREE.find(s=>s.id===body.skillId && !s.unique);
            if (!skill || !p.skills.has(skill.id)) fail(409,'Train through the authoritative mastery stream');
            return {unlocked:skill.id};
          }
        }
      });
      res.json({ok:true,...result});
    });
  }

  // Return only operations with a complete server-side implementation and no external side effects.
  const supported=new Set(['player.profile.open','player.status.read','item.inspect']);
  for (const op of ['panel','panel-action']) {
    app.post('/internal/neuron/'+op,(req,res)=>{
      const {uuid,nonce,request}=payload(req);
      const node=source(req), now=clock(), session=scenes.get(uuid);
      if (!keys) fail(403,'Strict node authentication required');
      db.ownership.check(uuid,node,req.get('x-cardinal-lease'),now);
      if (!session || session.node!==node || nonce!==session.nonce) fail(409,'Link required');
      const player=requirePlayer(uuid);
      if (op==='panel-action') {
        if (now < (session.nextPanel || 0)) fail(429,'Panel budget exhausted');
        session.nextPanel=now+150;
      }
      if (op==='panel') {
        const descriptor=buildPanelDescriptor(player,{context:node,sourceNode:node,now});
        for (const category of descriptor.categories) category.actions=category.actions.filter(a=>supported.has(a.id));
        descriptor.categories=descriptor.categories.filter(c=>c.actions.length);
        session.panel=descriptor;
        return res.json(descriptor);
      }
      const panel=session.panel;
      if (!panel?.open || panel.expiresAt<=now || panel.revision!==player.panelRevision ||
          request?.descriptorRevision!==panel.revision) fail(409,'Refresh the panel');
      if (!panel.categories.some(c=>c.actions.some(a=>a.id===request.actionId)) ||
          Object.keys(request).some(k=>!['requestId','descriptorRevision','actionId','args'].includes(k)))
        fail(403,'Unavailable command');
      const result=executePanelAction({player,body:{...request,context:node,descriptorExpiresAt:panel.expiresAt},
        sourceNode:node,db,registry,cooldowns,now});
      res.json(result);
    });
  }
}

module.exports={install};
