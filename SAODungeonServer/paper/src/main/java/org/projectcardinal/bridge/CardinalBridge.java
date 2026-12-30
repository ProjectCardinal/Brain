package org.projectcardinal.bridge;

import com.google.gson.*;
import com.destroystokyo.paper.event.server.PaperServerListPingEvent;
import io.papermc.paper.connection.*;
import io.papermc.paper.event.connection.configuration.AsyncPlayerConnectionConfigureEvent;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BiConsumer;
import net.kyori.adventure.text.Component;
import org.bukkit.command.*;
import org.bukkit.entity.Player;
import org.bukkit.entity.AbstractArrow;
import org.bukkit.entity.Enemy;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent.DamageCause;
import org.bukkit.Material;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeModifier;
import org.bukkit.NamespacedKey;
import org.bukkit.Tag;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.event.*;
import org.bukkit.event.player.*;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.plugin.messaging.PluginMessageListener;

/** One configuration queue and one ordered presentation queue per authenticated player. */
public final class CardinalBridge extends JavaPlugin implements Listener, PluginMessageListener {
    private static final String LINK="projectcardinal:link", MODS="projectcardinal:mods",
        VITALS="projectcardinal:vitals", MASTERY="projectcardinal:mastery", ACTION="projectcardinal:action", STAGE="projectcardinal:stage", SCENE=DungeonScenes.CHANNEL;
    private record Frame(String channel,byte[] body) {}
    private record Pack(UUID id,String url,byte[] hash) {}
    private static final class Session extends LinkSession {
        final Set<UUID> pending=new HashSet<>();
        volatile Player player;
        volatile boolean closed, ready;
        int queued;
        long lastAction, trainingSequence;
        int lastTrainingTick = -10;
        CompletableFuture<Void> tail=CompletableFuture.completedFuture(null);
        Session(CardinalHttp api,UUID uuid,String name) {super(api,uuid,name);}
    }
    private final Map<PlayerConnection,BlockingQueue<Frame>> pending=new ConcurrentHashMap<>();
    private final Map<UUID,Session> sessions=new ConcurrentHashMap<>();
    private final ExecutorService workers=Executors.newVirtualThreadPerTaskExecutor();
    private final List<Pack> packs=new ArrayList<>();
    private CardinalHttp api;
    private volatile String status;
    private String dungeon;
    private boolean stage, velocity, canon;
    private static final String INSTALL="projectcardinal:install";
    private BiConsumer<Player,String> handler=(player,id)->player.sendMessage(Component.text("Selected "+id));

    @Override public void onEnable() {
        saveDefaultConfig();
        velocity=getConfig().getBoolean("velocity");
        if (!getServer().getOnlineMode() && !velocity)
            throw new IllegalStateException("Use online mode or authenticated modern Velocity forwarding");
        api=new CardinalHttp(getConfig().getString("brain"),getConfig().getString("node"),System.getenv("CARDINAL_NODE_SECRET"));
        dungeon=getConfig().getString("scene","");
        stage=getConfig().getBoolean("stage");
        canon=getConfig().getBoolean("CANON",false);
        for (var pack:getConfig().getMapList("packs")) {
            String url=String.valueOf(pack.get("url")), hash=String.valueOf(pack.get("sha1"));
            UUID id=UUID.fromString(String.valueOf(pack.get("id")));
            if (!url.startsWith("https://") || !hash.matches("[a-f0-9]{40}") ||
                packs.stream().anyMatch(p->p.id.equals(id)) || packs.size()>=16)
                throw new IllegalArgumentException("Invalid resource pack");
            packs.add(new Pack(id,url,HexFormat.of().parseHex(hash)));
        }
        var messenger=getServer().getMessenger();
        messenger.registerOutgoingPluginChannel(this,INSTALL);
        if (velocity) messenger.registerOutgoingPluginChannel(this,"BungeeCord");
        for (var c:List.of(LINK,SCENE,STAGE,MASTERY,VITALS,"projectcardinal:panel")) messenger.registerOutgoingPluginChannel(this,c);
        for (var c:List.of(LINK,MODS,ACTION)) messenger.registerIncomingPluginChannel(this,c,this);
        getServer().getPluginManager().registerEvents(this,this);
        getServer().getScheduler().runTaskTimerAsynchronously(this,()-> {
            try {status=LinkSession.identity(api).get("statusVersion").getAsString();}
            catch(Exception ex) {status=null; getLogger().warning("Brain identity unavailable");}
        },1,1200);
        getServer().getScheduler().runTaskTimer(this,()-> {
            for (var s:sessions.values()) {
                if (!s.approved() || s.player==null || s.closed) continue;
                workers.submit(()->{
                    try {
                        s.heartbeat();
                    } catch(Exception ex) {
                        onMain(s,()->s.player.kick(Component.text("Cardinal session ended. Please reconnect.")));
                    }
                });
            }
        },600,600);
    }

    @EventHandler public void ping(PaperServerListPingEvent event) {
        if (status!=null) event.setVersion(status);
    }
    private static Frame read(BlockingQueue<Frame> queue,String channel,long deadline) throws Exception {
        var frame=queue.poll(Math.max(0,deadline-System.nanoTime()),TimeUnit.NANOSECONDS);
        if (frame==null || !channel.equals(frame.channel)) throw new IllegalStateException("Configuration timeout or wrong channel");
        return frame;
    }

    @EventHandler public void configure(AsyncPlayerConnectionConfigureEvent event) {
        var c=event.getConnection();
        var profile=c.getProfile();
        var uuid=profile.getId();
        var queue=new ArrayBlockingQueue<Frame>(130);
        pending.put(c,queue);
        Session s=null;
        try {
            s=new Session(api,uuid,profile.getName());
            sessions.put(uuid,s);
            c.sendPluginMessage(this,LINK,s.hello());
            var challenge=read(queue,LINK,System.nanoTime()+TimeUnit.SECONDS.toNanos(65));
            c.sendPluginMessage(this,LINK,s.prove(challenge.body));
            var receiver=new ModFrames();
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(12);
            JsonArray mods;
            do {mods=receiver.append(read(queue,MODS,deadline).body);} while(mods==null);
            s.approve(mods);
            if (!c.isConnected()) throw new IllegalStateException("Connection closed");
            Session check=s;
            getServer().getScheduler().runTaskLater(this,()->{ if(check.player==null) release(check); },1200);
        } catch(Exception ex) {
            if (s!=null) release(s);
            getLogger().warning("Configuration failed ("+ex.getClass().getSimpleName()+")");
            c.disconnect(Component.text("ProjectCardinal configuration failed. Check Neuron and your mod list."));
        } finally {pending.remove(c);}
    }

    @Override public void onPluginMessageReceived(String channel,PlayerConnection c,byte[] bytes) {
        if (c instanceof PlayerGameConnection game) {
            onPluginMessageReceived(channel,game.getPlayer(),bytes);
            return;
        }
        var queue=pending.get(c);
        if (queue!=null && (bytes.length>30000 || !queue.offer(new Frame(channel,bytes.clone()))))
            c.disconnect(Component.text("Too many configuration frames."));
    }
    @Override public void onPluginMessageReceived(String channel,Player p,byte[] bytes) {
        var s=sessions.get(p.getUniqueId());
        if (!ACTION.equals(channel) || bytes.length>256 || s==null || s.player!=p || !s.ready) return;
        long now=System.nanoTime();
        if(now-s.lastAction<175_000_000L) return;
        s.lastAction=now;
        var copy=bytes.clone();
        enqueue(s,()->{
            var request=Intent.decode(copy);
            if (request instanceof Intent.Panel panel) {
                var result=s.panel(panel.getRequest());
                onMain(s,()->p.sendPluginMessage(this,"projectcardinal:panel",result));
                return;
            }
            if (request instanceof Intent.Upgrade data) {
                mastery(s,Map.of("upgrade",data));
                return;
            }
            var result=s.play("action",Map.of("request",request));
            String id=result.get("action").getAsString();
            onMain(s,()->handler.accept(p,id));
        });
    }

    @EventHandler public void join(PlayerJoinEvent event) {
        var p=event.getPlayer();
        var s=sessions.get(p.getUniqueId());
        if(s==null || s.closed || !s.approved()) {p.kick(Component.text("Neuron configuration required."));return;}
        s.player=p;
        for (var pack:packs) s.pending.add(pack.id);
        progress(s);
        for (var pack:packs) p.addResourcePack(pack.id,pack.url,pack.hash,"ProjectCardinal assets",true);
        if (s.pending.isEmpty()) ready(s);
        else getServer().getScheduler().runTaskLater(this,()->{
            if (!s.closed && !s.ready) p.kick(Component.text("Resource pack timeout."));
        },3600);
    }

    @EventHandler public void pack(PlayerResourcePackStatusEvent event) {
        var s=sessions.get(event.getPlayer().getUniqueId());
        if (s==null || s.player!=event.getPlayer() || !s.pending.contains(event.getID())) return;
        switch(event.getStatus()) {
            case ACCEPTED, DOWNLOADED -> { }
            case SUCCESSFULLY_LOADED -> {
                s.pending.remove(event.getID());
                progress(s);
                if(s.pending.isEmpty()) ready(s);
            }
            default -> s.player.kick(Component.text("Required resource pack failed."));
        }
    }

    private void progress(Session s) {
        s.player.sendPluginMessage(this,INSTALL,new byte[]{1,(byte)packs.size(),
            (byte)(packs.size()-s.pending.size()),(byte)(canon ? 1 : 0)});
    }
    private boolean installing(Player p) {
        var s=sessions.get(p.getUniqueId());
        return s!=null && s.player==p && !s.ready && !s.closed;
    }
    @EventHandler public void waitForAssets(PlayerMoveEvent e) {
        if(installing(e.getPlayer()) && e.hasChangedPosition()) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(PlayerInteractEvent e) {
        if(installing(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(PlayerInteractEntityEvent e) {
        if(installing(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(org.bukkit.event.entity.EntityDamageEvent e) {
        if(e.getEntity() instanceof Player p && installing(p)) e.setCancelled(true);
        if(e instanceof EntityDamageByEntityEvent hit && hit.getDamager() instanceof Player p && installing(p))
            e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(org.bukkit.event.block.BlockBreakEvent e) {
        if(installing(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(org.bukkit.event.block.BlockPlaceEvent e) {
        if(installing(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void worldChanged(PlayerChangedWorldEvent e) {
        var p=e.getPlayer();
        var s=sessions.get(p.getUniqueId());
        if(s!=null && s.player==p && s.ready && !s.closed) refresh(s);
    }

    @EventHandler public void quit(PlayerQuitEvent e) {
        var s=sessions.get(e.getPlayer().getUniqueId());
        if(s!=null && s.player==e.getPlayer()) release(s);
    }
    private synchronized void release(Session s) {
        if(!sessions.remove(s.uuid,s)) return;
        s.closed=true;
        var pendingWrites=s.tail;
        workers.submit(()->{
            pendingWrites.handle((v,e)->null).join();
            try {s.release();}
            catch(Exception ex) {getLogger().fine("Session ended or transferred");}
        });
    }

    @Override public void onDisable() {
        for (var s:sessions.values()) {
            if (s.player!=null && s.player.isOnline()) applyGeneral(s.player,Map.of());
            release(s);
        }
        workers.shutdown();
        Thread.startVirtualThread(()->{
            try { workers.awaitTermination(30,TimeUnit.SECONDS); }
            catch(InterruptedException ex) { Thread.currentThread().interrupt(); }
            finally { api.close(); }
        });
    }

    @FunctionalInterface private interface Work {void run() throws Exception;}
    private void enqueue(Session s,Work job) { enqueue(s,false,job); }

    private synchronized void enqueue(Session s,boolean persistOnQuit,Work job) {
        if(s.closed || !s.ready) return;
        // Submit immediately so executor shutdown still drains accepted hits before lease release.
        if (s.queued>=64) {
            onMain(s,()->s.player.kick(Component.text("Cardinal queue full. Please reconnect.")));
            return;
        }
        s.queued++;
        var previous=s.tail;
        s.tail=CompletableFuture.runAsync(()->{
            previous.handle((v,e)->null).join();
            if(persistOnQuit || !s.closed) try {job.run();} catch(Exception ex) {
                getLogger().warning("Session request failed ("+ex.getClass().getSimpleName()+")");
                onMain(s,()->s.player.sendMessage(Component.text("Presentation request failed.")));
            }
        },workers).whenComplete((v,e)->{ synchronized(CardinalBridge.this) { s.queued--; } });
    }
    private void onMain(Session s,Runnable task) {
        if(!s.closed) getServer().getScheduler().runTask(this,()->{
            if(!s.closed && sessions.get(s.uuid)==s && s.player.isOnline()) task.run();
        });
    }
    private void send(Session s,String channel,String encoded) {
        byte[] packet=Base64.getDecoder().decode(encoded);
        if(packet.length>30000) throw new IllegalArgumentException("Oversized packet");
        onMain(s,()->s.player.sendPluginMessage(this,channel,packet));
    }
    private void scene(Session s,Map<String,?> command) throws Exception {
        var response=s.play("scene",Map.of("command",command));
        for (var frame:response.getAsJsonArray("frames")) send(s,SCENE,frame.getAsString());
    }
    private void ready(Session s) {
        s.ready=true;
        enqueue(s,()->mastery(s,Map.of()));
        refresh(s);
    }
    private void mastery(Session s,Map<String,?> body) throws Exception {
        var result=s.play("mastery",body);
        String encoded=result.get("frame").getAsString();
        var frame=JsonParser.parseString(new String(Base64.getDecoder().decode(encoded),
                java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
        if(frame.has("general")) {
            var ranks=new HashMap<String,Integer>();
            for(var row:frame.getAsJsonObject("general").getAsJsonArray("tracks")) {
                var track=row.getAsJsonObject();
                ranks.put(track.get("id").getAsString(),Math.min(10,track.getAsJsonArray("owned").size()));
            }
            onMain(s,()->applyGeneral(s.player,ranks));
        }
        send(s,MASTERY,encoded);
    }

    @EventHandler public void respawn(PlayerRespawnEvent event) {
        if(canon && event.getRespawnReason()==PlayerRespawnEvent.RespawnReason.DEATH) {
            var player=event.getPlayer();
            getServer().getScheduler().runTask(this,()->{
                if(player.isOnline()) player.kick(Component.text("Respawn disabled on this canon server."));
            });
            return;
        }
        var s=sessions.get(event.getPlayer().getUniqueId());
        if(s!=null && s.player==event.getPlayer() && s.ready && !s.closed) refreshMastery(s.player);
    }

    private static void applyGeneral(Player p,Map<String,Integer> ranks) {
        bonus(p,ranks,"strength",Attribute.ATTACK_DAMAGE,.25,false);
        bonus(p,ranks,"agility",Attribute.MOVEMENT_SPEED,.01,true);
        bonus(p,ranks,"vitality",Attribute.MAX_HEALTH,1,false);
        bonus(p,ranks,"dexterity",Attribute.ATTACK_SPEED,.02,true);
        bonus(p,ranks,"defence",Attribute.ARMOR,1,false);
        bonus(p,ranks,"stability",Attribute.KNOCKBACK_RESISTANCE,.02,false);
    }

    private static void bonus(Player p,Map<String,Integer> ranks,String id,Attribute type,double step,boolean percent) {
        var stat=p.getAttribute(type);
        if(stat==null) return;
        var key=new NamespacedKey("projectcardinal","general_"+id);
        double amount=step*ranks.getOrDefault(id,0);
        var current=stat.getModifier(key);
        if(current!=null) {
            if(current.getAmount()==amount) return;
            stat.removeModifier(key);
        }
        if(amount>0) stat.addTransientModifier(new AttributeModifier(key,amount,
                percent ? AttributeModifier.Operation.MULTIPLY_SCALAR_1 : AttributeModifier.Operation.ADD_NUMBER));
    }

    private static final NamespacedKey WEAPON=NamespacedKey.fromString("projectcardinal:weapon");

    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    public void train(EntityDamageByEntityEvent event) {
        if (!(event.getEntity() instanceof Enemy) || event.getFinalDamage()<=0) return;
        if (event.getCause()==DamageCause.ENTITY_ATTACK && event.getDamager() instanceof Player player) {
            var item=player.getInventory().getItemInMainHand();
            String type=item.getPersistentDataContainer().get(WEAPON,PersistentDataType.STRING);
            if ("claymore".equals(type)) hit(player,"claymore",player.getFallDistance()>=4 ? "plunge" : null);
            else if (Tag.ITEMS_SWORDS.isTagged(item.getType())) hit(player,"sword",player.getHealth()<=4 ? "critical_health" : null);
        } else if (event.getCause()==DamageCause.PROJECTILE && event.getDamager() instanceof AbstractArrow arrow
                && arrow.getShooter() instanceof Player player) {
            var weapon=arrow.getWeapon();
            if (weapon!=null && (weapon.getType()==Material.BOW || weapon.getType()==Material.CROSSBOW))
                hit(player,"archery",player.getWorld()==arrow.getWorld() &&
                    player.getLocation().distanceSquared(arrow.getLocation())>=48*48 ? "long_range" : null);
        }
    }

    private void hit(Player player,String weapon,String feat) {
        var s=sessions.get(player.getUniqueId());
        if (s==null || s.player!=player || s.closed || !s.ready) return;
        int tick=player.getTicksLived();
        if (tick>=s.lastTrainingTick && tick-s.lastTrainingTick<10) return;
        s.lastTrainingTick=tick;
        long sequence=++s.trainingSequence;
        var report=new HashMap<String,Object>();
        report.put("weapon",weapon);
        report.put("sequence",sequence);
        if (feat!=null) report.put("feat",feat);
        enqueue(s,true,()->mastery(s,report));
    }

    private void refresh(Session s) {
        var world=s.player.getWorld().getKey().toString();
        enqueue(s,()->{
            if (!dungeon.isBlank()) scene(s,Map.of("action","SYNC_SCENE","dimension",world,
                "instanceId",s.instanceId,"dungeonId",dungeon));
            if (stage) {
                var def=JsonParser.parseString(Files.readString(getDataFolder().toPath().resolve("stage.json"))).getAsJsonObject();
                def.addProperty("world",world);
                publish(s,def);
            }
        });
    }
    private void publish(Session s,JsonObject definition) throws Exception {
        var result=s.play("stage",Map.of("definition",definition));
        send(s,STAGE,result.get("frame").getAsString());
    }
    /** Call on changes to party health, RPG stats, clock or entity reputation. */
    public void vitals(Player p,JsonObject definition) {
        var s=active(p);
        var copy=definition.deepCopy();
        enqueue(s,()->{
            var result=s.play("vitals",Map.of("definition",copy));
            send(s,VITALS,result.get("frame").getAsString());
        });
    }
    public void refreshMastery(Player p) {
        var s=active(p);
        enqueue(s,()->mastery(s,Map.of()));
    }
    public void present(Player p,JsonObject definition) {
        var s=active(p);
        var copy=definition.deepCopy();
        enqueue(s,()->publish(s,copy));
    }
    public void edit(Player p,JsonObject command) {
        var s=active(p);
        var copy=command.deepCopy();
        enqueue(s,()->{
            var result=s.play("scene",Map.of("command",copy));
            for(var frame:result.getAsJsonArray("frames")) send(s,SCENE,frame.getAsString());
        });
    }
    private Session active(Player p) {
        var s=sessions.get(p.getUniqueId());
        if(s==null || s.player!=p || !s.ready || s.closed) throw new IllegalStateException("Not ready");
        return s;
    }
    /** Returns data on a worker. Schedule all Bukkit and schematic work on the appropriate game thread. */
    public CompletionStage<FloorPlan> floorPlan(int floor) {
        return CompletableFuture.supplyAsync(()->api.anchors(floor),workers);
    }
    public void onAction(BiConsumer<Player,String> handler) {this.handler=Objects.requireNonNull(handler);}
    public void prepareTransfer(Player p,String target,Runnable connectProxy) {
        var s=active(p);
        enqueue(s,()->{
            s.prepare(target);
            onMain(s,()->{
                try { connectProxy.run(); }
                catch(RuntimeException failed) {
                    enqueue(s,()->s.cancel());
                    p.sendMessage(Component.text("Unable to switch servers."));
                }
            });
        });
    }
    public void transfer(Player p,String target) {
        if (!velocity || api.node.equals(target)) throw new IllegalStateException("No proxy route");
        byte[] message=ProxySwitch.encode(target);
        prepareTransfer(p,target,()->p.sendPluginMessage(this,"BungeeCord",message));
    }
    @Override public boolean onCommand(CommandSender sender,Command command,String label,String[] args) {
        if (command.getName().equalsIgnoreCase("cardinaltransfer")) {
            if (!velocity || args.length!=2 || !Set.of("main","dungeon").contains(args[1]) || args[1].equals(api.node)) return false;
            var player=getServer().getPlayerExact(args[0]);
            if (player==null) return false;
            try { transfer(player,args[1]); }
            catch (IllegalStateException ex) { sender.sendMessage(Component.text("Player is not ready.")); }
            return true;
        }
        if(args.length!=1 && args.length!=3) return false;
        var p=getServer().getPlayerExact(args[0]);
        if(p==null) return false;
        var s=sessions.get(p.getUniqueId());
        if(s==null || s.player!=p || !s.ready) return false;
        if(args.length==1) refresh(s);
        else enqueue(s,()->scene(s,Map.of("action","UPDATE_AMBIENCE","instanceId",s.instanceId,
                "zone",args[1],"shader",args[2],"transitionTicks",20)));
        return true;
    }
}
