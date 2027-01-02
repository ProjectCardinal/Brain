package org.projectcardinal.bridge;

import com.google.gson.*;
import org.projectcardinal.protocol.FloorRules;
import org.projectcardinal.protocol.Banner;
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
    private static final String MAP="projectcardinal:map", MAP_REQUEST="projectcardinal:map_request";
    private MapItems atlas;
    private static final String POLICY="projectcardinal:floor_policy";
    private final Isolation isolation=new Isolation();
    public FloorRules floorRules(Player player) { return isolation.get(player); }
    private Studio studio;
    private final ReplayRecorder replays=new ReplayRecorder(this);
    private static final String LINK="projectcardinal:link", MODS="projectcardinal:mods",
        VITALS="projectcardinal:vitals", MASTERY="projectcardinal:mastery", ACTION="projectcardinal:action", STAGE="projectcardinal:stage", SCENE=DungeonScenes.CHANNEL;
    private record Frame(String channel,byte[] body) {}
    private record Pack(UUID id,String url,byte[] hash) {}
    private static final class Session extends LinkSession {
        final Set<UUID> pending=new HashSet<>();
        volatile Player player;
        volatile boolean closed, ready;
        int policyEpoch;
        ArrivalGuide guide;
        int arrivalFloor;
        int nextSample;
        int queued;
        int presentation;
        boolean guarded, studying;
        org.bukkit.scheduler.BukkitTask finish;
        void cancelMovie() {
            presentation++;
            guarded=false;
            if(finish!=null) {finish.cancel();finish=null;}
        }
        long lastAction, trainingSequence;
        long lastStudio;
        boolean studioAllowed, studioPending;
        Map<String,?> lastSurvey=Map.of();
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

    private PluginLens lens;
    public PluginLens studioProfiler() { return lens; }
    private DuelArenas arenas;
    @Override public void onEnable() {
        long started=System.nanoTime();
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
        atlas=new MapItems(this);
        getServer().getPluginManager().registerEvents(isolation,this);
        var duelWorlds=Set.copyOf(getConfig().getStringList("duel-worlds"));
        if(!duelWorlds.isEmpty()) {
            arenas=new DuelArenas(duelWorlds);
            getServer().getPluginManager().registerEvents(arenas,this);
            getServer().getScheduler().runTaskTimer(this,arenas::expire,100,100);
        }
        replays.register();
        var messenger=getServer().getMessenger();
        if(getConfig().getBoolean("studio-enabled",false)) {
            studio=new Studio(this);
            messenger.registerOutgoingPluginChannel(this,StudioWire.RESPONSE);
            messenger.registerIncomingPluginChannel(this,StudioWire.REQUEST,this);
        }
        messenger.registerOutgoingPluginChannel(this,MAP);
        messenger.registerOutgoingPluginChannel(this,POLICY);
        messenger.registerOutgoingPluginChannel(this,Banner.CHANNEL);
        getServer().getScheduler().runTaskTimer(this,()->{
            for(var s:sessions.values()) {
                if(s.guide!=null && !s.closed && !s.guarded && s.player!=null && !s.player.isDead()
                    && getServer().getCurrentTick()>=s.nextSample) sampleArrival(s);
            }
        },5,5);
        messenger.registerIncomingPluginChannel(this,MAP_REQUEST,this);
        getServer().getScheduler().runTaskTimer(this,()-> {
            for (var s:sessions.values()) {
                if(!s.ready || s.closed || s.guarded || s.player==null || s.player.isDead() || !floorRules(s.player).getAtlas()) continue;
                var pos=atlas.position(s.player);
                if(pos.isEmpty() || pos.equals(s.lastSurvey)) continue;
                s.lastSurvey=pos;
                enqueue(s,()->s.play("cartography",Map.of("request",Map.of("v",1,"op","visit"),"position",pos)));
            }
        },60,60);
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
                        var beat=s.heartbeatWithBanners();
                        if(beat.has("announcements")) onMain(s,()->{
                            for(var text:beat.getAsJsonArray("announcements"))
                                banner(s,Banner.announcement(text.getAsString()));
                        });
                    } catch(Exception ex) {
                        onMain(s,()->s.player.kick(Component.text("Cardinal session ended. Please reconnect.")));
                    }
                });
            }
        },600,600);
        if(getConfig().getBoolean("studio-enabled",false)) lens=new PluginLens(this,started);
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
        if(StudioWire.REQUEST.equals(channel)) {
            if(studio==null || s==null || s.player!=p || !s.ready || s.closed || s.guarded || !s.studioAllowed) return;
            long now=System.nanoTime();
            if(s.studioPending || now-s.lastStudio<250_000_000L) return;
            s.lastStudio=now;
            try { requestStudio(s,studio.request(bytes),false); }
            catch(RuntimeException ex) { studio.failure(p,"Invalid request, material or mob species."); }
            return;
        }
        if ((!ACTION.equals(channel) && !MAP_REQUEST.equals(channel)) || bytes.length>256 || s==null || s.player!=p || !s.ready || s.guarded) return;
        if(MAP_REQUEST.equals(channel)) {
            try { mapRequest(s,atlas.decode(bytes),null); }
            catch(RuntimeException ignored) { /* discard invalid intents */ }
            return;
        }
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
            onMain(s,()->{
                replays.approved(p);
                handler.accept(p,id);
            });
        });
    }

    @EventHandler public void join(PlayerJoinEvent event) {
        var p=event.getPlayer();
        var s=sessions.get(p.getUniqueId());
        if(s==null || s.closed || !s.approved()) {p.kick(Component.text("Neuron configuration required."));return;}
        s.player=p;
        if(s.getQuietArrival()) event.joinMessage(null);
        if(s.getSanctuary()!=null) {
            // Only an approved Brain extraction can choose a loaded main-server world.
            // Keep the normal pre-ready movement and damage guards through the teleport.
            var world=getServer().getWorld(s.getSanctuary());
            if(world==null) {
                p.kick(Component.text("Sanctuary unavailable. Contact a server operator."));
                return;
            }
            p.teleportAsync(world.getSpawnLocation()).whenComplete((moved,error)->onMain(s,()->{
                if(error!=null || !Boolean.TRUE.equals(moved)) {
                    p.kick(Component.text("Sanctuary unavailable. Please reconnect."));
                    return;
                }
                // Ordinary gameplay work is intentionally rejected until packs are ready.
                s.tail=CompletableFuture.runAsync(s::confirmExtraction,workers)
                    .whenComplete((ignored,failure)->onMain(s,()->{
                        if(failure==null) beginPacks(s,p);
                        else p.kick(Component.text("Could not confirm extraction. Please reconnect."));
                    }));
            }));
            return;
        }
        beginPacks(s,p);
    }

    private void beginPacks(Session s,Player p) {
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
    private boolean restricted(Player p) {
        var s=sessions.get(p.getUniqueId());
        return s!=null && s.player==p && (!s.ready || s.guarded) && !s.closed;
    }
    @EventHandler public void waitForAssets(PlayerMoveEvent e) {
        if(restricted(e.getPlayer()) && e.hasChangedPosition() && !(e instanceof PlayerTeleportEvent)) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(PlayerInteractEvent e) {
        if(restricted(e.getPlayer())) { e.setCancelled(true); return; }
        if(!e.getAction().isRightClick()) return;
        var token=atlas.token(e.getItem());
        if(token==null) return;
        e.setCancelled(true);
        var s=sessions.get(e.getPlayer().getUniqueId());
        if(s!=null && s.ready && s.player==e.getPlayer() && !s.closed)
            mapRequest(s,JsonParser.parseString("{\"v\":1,\"op\":\"claim\"}").getAsJsonObject(),token);
    }
    private void mapRequest(Session s,JsonObject request,String token) {
        if(!floorRules(s.player).getAtlas()) return;
        long now=System.nanoTime();
        boolean stop="stop".equals(request.get("op").getAsString());
        if((stop ? !s.studying : now-s.lastAction<175_000_000L) || s.player.isDead()) return;
        s.studying="study".equals(request.get("op").getAsString());
        if(!stop) s.lastAction=now;
        var pos=atlas.position(s.player);
        if(pos.isEmpty() && !request.has("floor") && token==null) {
            request.addProperty("floor",1);
            request.addProperty("scope","floor");
        }
        var body=new HashMap<String,Object>();
        body.put("request",request);
        if(!pos.isEmpty()) body.put("position",pos);
        if(token!=null) body.put("receipt",token);
        enqueue(s,()->{
            var result=s.play("cartography",body);
            if(result.has("busy")) return;
            if(result.has("frame")) send(s,MAP,result.get("frame").getAsString());
            onMain(s,()->{
                if(token!=null && (result.has("spent") || result.get("consumed").getAsBoolean())) {
                    atlas.consume(s.player,token);
                    if(!result.has("spent")) replays.chart(s.player);
                    s.player.sendMessage(Component.text(result.has("spent")?"This chart has already been used.":result.get("notice").getAsString()));
                }
                if(!result.has("delivery") || !floorRules(s.player).getAtlas()) return;
                var d=result.getAsJsonObject("delivery");
                if(atlas.deliver(s.player,d))
                    enqueue(s,()->s.play("cartography",Map.of("delivered",d.get("token").getAsString())));
                else s.player.sendMessage(Component.text("Make inventory space and reopen Maps to collect your chart."));
            });
        });
    }
    @EventHandler public void waitForAssets(PlayerInteractEntityEvent e) {
        if(restricted(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(org.bukkit.event.entity.EntityDamageEvent e) {
        if(e.getEntity() instanceof Player p && restricted(p)) e.setCancelled(true);
        if(e instanceof EntityDamageByEntityEvent hit) {
            var attacker=hit.getDamager();
            if(attacker instanceof Player p && restricted(p)) e.setCancelled(true);
            if(attacker instanceof org.bukkit.entity.Projectile arrow && arrow.getShooter() instanceof Player p && restricted(p))
                e.setCancelled(true);
        }
    }
    @EventHandler public void waitForAssets(org.bukkit.event.block.BlockBreakEvent e) {
        if(restricted(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void waitForAssets(org.bukkit.event.block.BlockPlaceEvent e) {
        if(restricted(e.getPlayer())) e.setCancelled(true);
    }
    @EventHandler public void died(org.bukkit.event.entity.PlayerDeathEvent event) {
        var s=sessions.get(event.getEntity().getUniqueId());
        if(s!=null && s.player==event.getEntity()) s.cancelMovie();
    }
    private void banner(Session s,Banner label) {
        s.player.sendPluginMessage(this,Banner.CHANNEL,label.bytes());
    }
    public void announce(Player player,String message) {
        if(!getServer().isPrimaryThread()) throw new IllegalStateException("Call announce on the game thread");
        banner(active(player),Banner.announcement(message));
    }
    public void showArea(Player player,String name,Integer recommended) {
        if(!getServer().isPrimaryThread()) throw new IllegalStateException("Call showArea on the game thread");
        banner(active(player),Banner.area(name,recommended));
    }
    private void sampleArrival(Session s) {
        var pos=s.player.getLocation();
        var label=s.guide.sample(pos.getBlockX(),pos.getBlockY(),pos.getBlockZ());
        if(label!=null) banner(s,label);
    }
    // Multiverse owns the move. Only react to a completed, same-world plugin jump.
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    public void portalHop(PlayerTeleportEvent e) {
        if(e.getCause()!=PlayerTeleportEvent.TeleportCause.PLUGIN || e.getTo()==null ||
            e.getFrom().getWorld()!=e.getTo().getWorld() || e.getFrom().distanceSquared(e.getTo())<64) return;
        var s=sessions.get(e.getPlayer().getUniqueId());
        if(s==null || s.player!=e.getPlayer() || s.guide==null || s.closed) return;
        var target=e.getTo().clone();
        int epoch=s.policyEpoch;
        s.nextSample=getServer().getCurrentTick()+3;
        onMain(s,()->{
            if(s.policyEpoch!=epoch || s.player.getWorld()!=target.getWorld() ||
                s.player.getLocation().distanceSquared(target)>16) return;
            banner(s,Banner.gate());
            sampleArrival(s);
        });
    }
    @EventHandler public void worldChanged(PlayerChangedWorldEvent e) {
        var p=e.getPlayer();
        var s=sessions.get(p.getUniqueId());
        if(s!=null && s.player==p && s.ready && !s.closed) {
            s.cancelMovie();
            banner(s,Banner.gate());
            refresh(s);
        }
    }

    @EventHandler public void quit(PlayerQuitEvent e) {
        var s=sessions.get(e.getPlayer().getUniqueId());
        if(s!=null && s.player==e.getPlayer()) release(s);
    }
    private synchronized void release(Session s) {
        if(!sessions.remove(s.uuid,s)) return;
        isolation.forget(s.uuid);
        s.closed=true;
        s.cancelMovie();
        var pendingWrites=s.tail;
        workers.submit(()->{
            pendingWrites.handle((v,e)->null).join();
            try {s.release();}
            catch(Exception ex) {getLogger().fine("Session ended or transferred");}
        });
    }

    @Override public void onDisable() {
        replays.shutdown();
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
    /** Consume a short-lived, two-party Brain consent grant. No per-hit network requests. */
    public CompletableFuture<Boolean> beginDuel(Player a,Player b,UUID grant) {
        if(!getServer().isPrimaryThread()) throw new IllegalStateException("Call beginDuel on the game thread");
        if(arenas==null || a==b || a.getWorld()!=b.getWorld() || restricted(a) || restricted(b))
            return CompletableFuture.completedFuture(false);
        String world=a.getWorld().getName();
        if(!arenas.accepts(world)) return CompletableFuture.completedFuture(false);
        var fields=new JsonObject();
        fields.addProperty("arena",world);
        fields.addProperty("opponent",b.getUniqueId().toString());
        fields.addProperty("id",grant.toString());
        return realm(a,"beginDuel",fields,UUID.randomUUID()).thenApplyAsync(
            reply->arenas.activate(a,b,world,reply),
            task->getServer().getScheduler().runTask(this,task));
    }

    /** Main-thread API for trusted Paper plugins. Results complete asynchronously, never block the server tick. */
    public synchronized CompletableFuture<JsonObject> realm(Player player,String operation,JsonObject fields,UUID requestId) {
        if(!getServer().isPrimaryThread()) throw new IllegalStateException("Call realm on the game thread");
        var s=sessions.get(player.getUniqueId());
        if(s==null || !isEnabled() || s.player!=player || s.closed || !s.ready || s.guarded || s.queued>=64)
            return CompletableFuture.failedFuture(new IllegalStateException("Player is unavailable"));
        if(fields.toString().length()>8192)
            return CompletableFuture.failedFuture(new IllegalArgumentException("Realm request too large"));
        var copy=fields.deepCopy();
        var result=new CompletableFuture<JsonObject>();
        enqueue(s,()->{
            try {result.complete(s.realm(operation,copy,Objects.requireNonNull(requestId)));}
            catch(Exception failure) { result.completeExceptionally(failure); }
        });
        s.tail.whenComplete((v,error)-> {
            if(!result.isDone()) result.completeExceptionally(new IllegalStateException("Session ended"));
        });
        return result;
    }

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
        onMain(s,()->{
            if(!MAP.equals(channel) || floorRules(s.player).getAtlas()) s.player.sendPluginMessage(this,channel,packet);
        });
    }
    private void scene(Session s,Map<String,?> command) throws Exception {
        var response=s.play("scene",Map.of("command",command));
        for (var frame:response.getAsJsonArray("frames")) send(s,SCENE,frame.getAsString());
    }
    private void ready(Session s) {
        s.ready=true;
        enqueue(s,()->mastery(s,Map.of()));
        refresh(s);
        if(studio!=null) requestStudio(s,Map.of("v",1,"op","open"),true);
    }
    private void requestStudio(Session s,Object request,boolean opening) {
        s.studioPending=true;
        enqueue(s,()->{
            try {
                var result=s.play("studio",Map.of("request",request));
                onMain(s,()->{
                    s.studioPending=false;
                    if(opening) s.studioAllowed=result.has("ok") && result.get("ok").getAsBoolean();
                    if(s.studioAllowed) studio.respond(s.player,result);
                });
            } catch(Exception ex) {
                onMain(s,()->{
                    s.studioPending=false;
                    if(!opening) studio.failure(s.player,"Studio unavailable. Check access and refresh.");
                });
            }
        });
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

    private void syncPolicy(Session s) {
        int epoch=++s.policyEpoch;
        s.guide=null;
        isolation.set(s.player,FloorRules.Companion.getWAIT());
        s.studying=false;
        s.lastSurvey=Map.of();
        String name=s.player.getWorld().getName();
        var fields=new HashMap<String,Object>();
        fields.put("world",name);
        fields.put("banners",1);
        fields.put("scope",Objects.requireNonNullElse(atlas.scope(name),"unmapped"));
        var floor=atlas.floor(name);
        if(floor!=null) fields.put("floor",floor);
        enqueue(s,()->{
            try {
                var response=s.play("floor-policy",fields);
                var rules=FloorRules.read(response);
                var guideData=response.remove("guide");
                ArrivalGuide parsed=null;
                if(guideData!=null) {
                    try { parsed=new ArrivalGuide(rules.getFloor(),guideData.getAsJsonObject()); }
                    catch(RuntimeException invalid) { getLogger().warning("Skipped invalid arrival guide for floor "+rules.getFloor()); }
                }
                var guide=parsed;
                var bytes=response.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
                onMain(s,()->{
                    if(epoch!=s.policyEpoch) return;
                    isolation.set(s.player,rules);
                    s.player.sendPluginMessage(this,POLICY,bytes);
                    if(guide!=null) {
                        s.guide=guide;
                        boolean first=s.arrivalFloor==0;
                        boolean changed=s.arrivalFloor!=guide.getFloor();
                        s.arrivalFloor=guide.getFloor();
                        s.nextSample=getServer().getCurrentTick();
                        if(changed && !first) {
                            banner(s,guide.getEntrance());
                            s.nextSample+=82;
                        } else {
                            var pos=s.player.getLocation();
                            var label=guide.sample(pos.getBlockX(),pos.getBlockY(),pos.getBlockZ());
                            if(label!=null) banner(s,label);
                            else if(first) banner(s,guide.getEntrance());
                        }
                    }
                });
            } catch(Exception failure) {
                onMain(s,()->{
                    if(epoch==s.policyEpoch) {
                        getLogger().warning("Floor policy unavailable. Check Brain version and world mappings.");
                        s.player.kick(Component.text("Floor unavailable. Please reconnect."));
                    }
                });
            }
        });
    }
    private void refresh(Session s) {
        syncPolicy(s);
        var world=s.player.getWorld().getKey().toString();
        enqueue(s,()->{
            if (!dungeon.isBlank()) scene(s,Map.of("action","SYNC_SCENE","dimension",world,
                "instanceId",s.instanceId,"dungeonId",dungeon));
            if (stage) {
                var def=JsonParser.parseString(Files.readString(getDataFolder().toPath().resolve("stage.json"))).getAsJsonObject();
                def.addProperty("world",world);
                publish(s,def,new Screening(1));
            }
        });
    }
    private void publish(Session s,JsonObject definition,Screening group) throws Exception {
        var result=s.play("stage",Map.of("definition",definition));
        byte[] bytes=Base64.getDecoder().decode(result.get("frame").getAsString());
        if(bytes.length>30000) throw new IllegalArgumentException("Oversized stage");
        var frame=JsonParser.parseString(new String(bytes,java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
        onMain(s,()->{
            if(!s.player.getWorld().getKey().toString().equals(frame.get("world").getAsString())) return;
            s.cancelMovie();
            if(!frame.has("cinematic")) s.player.sendPluginMessage(this,STAGE,bytes);
            else group.arrive(s,frame,definition.getAsJsonObject("cinematic").get("skip").getAsString().equals("after_first"));
        });
    }
    private record Seat(Session link,int epoch,JsonObject frame,boolean first) {
        boolean valid(org.bukkit.World world) {
            return !link.closed && link.presentation==epoch && link.player.isOnline() &&
                !link.player.isDead() && link.player.getWorld()==world;
        }
    }
    // All mutable group state runs on the main thread, after Brain has authorized each viewer.
    private final class Screening {
        final int count;
        final List<Seat> seats=new ArrayList<>();
        boolean aborted;
        Screening(int count) {this.count=count;}
        void arrive(Session s,JsonObject frame,boolean first) {
            var next=new Seat(s,s.presentation,frame,first);
            if(aborted) {fallback(next,"Group unavailable.");return;}
            seats.add(next);
            if(seats.size()==1 && count>1) {
                getServer().getScheduler().runTaskLater(CardinalBridge.this,()->{
                    if(seats.size()<count) abort("Group unavailable.");
                },200);
            }
            if(seats.size()!=count) return;
            var world=s.player.getWorld();
            Set<Long> route;
            try {route=CameraPath.chunks(frame);}
            catch(IllegalArgumentException ex) {abort("Camera route too large.");return;}
            for(long key:route) {
                int x=(int)key,z=(int)(key>>32);
                for(var seat:seats) {
                    var p=seat.link.player;
                    var loc=p.getLocation();
                    int range=Math.min(p.getClientViewDistance(),p.getSendViewDistance());
                    if(range>0 && (Math.abs((loc.getBlockX()>>4)-x)>range || Math.abs((loc.getBlockZ()>>4)-z)>range)) {
                        abort("Camera route exceeds a viewer's render distance.");
                        return;
                    }
                }
            }
            // Load existing terrain only. Never generate chunks or enlarge a player's view distance.
            for(long key:route) world.getChunkAtAsync((int)key,(int)(key>>32),false);
            long deadline=world.getGameTime()+100;
            getServer().getScheduler().runTaskTimer(CardinalBridge.this,task->{
                if(seats.stream().anyMatch(seat->!seat.valid(world))) {task.cancel();abort("Group changed.");return;}
                if(world.getGameTime()>=deadline) {task.cancel();abort("Camera terrain unavailable.");return;}
                for(var seat:seats) for(long key:route) if(!seat.link.player.isChunkSent(key)) return;
                task.cancel();
                long start=world.getGameTime()+10;
                for(var seat:seats) play(seat,world,start);
            },1,2);
        }
        void abort(String message) {
            aborted=true;
            for(var seat:seats) fallback(seat,message);
        }
        void fallback(Seat seat,String message) {
            var p=seat.link.player;
            if(!seat.valid(p.getWorld()) || !p.getWorld().getKey().toString().equals(seat.frame.get("world").getAsString())) return;
            // Keep the approved revision, panels and environment. A failed tour never counts as watched.
            var frame=seat.frame.deepCopy();
            for(var key:List.of("camera","ultimate","cinematic")) frame.remove(key);
            p.sendPluginMessage(CardinalBridge.this,STAGE,frame.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            p.sendMessage(Component.text(message));
        }
        void play(Seat seat,org.bukkit.World world,long start) {
            var s=seat.link;
            var frame=seat.frame;
            frame.addProperty("startGameTick",start);
            var bytes=frame.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
            if(bytes.length>30000) throw new IllegalArgumentException("Oversized scheduled stage");
            var policy=frame.getAsJsonObject("cinematic");
            var camera=frame.getAsJsonArray("camera");
            long ticks=camera.get(camera.size()-1).getAsJsonObject().get("tick").getAsLong();
            s.player.sendPluginMessage(CardinalBridge.this,STAGE,bytes);
            s.guarded=policy.get("protect").getAsBoolean();
            s.finish=getServer().getScheduler().runTaskLater(CardinalBridge.this,()->{
                if(!seat.valid(world)) return;
                s.finish=null;
                s.guarded=false;
                if(seat.first && !policy.get("skippable").getAsBoolean())
                    enqueue(s,()->s.play("cinematic-end",Map.of("revision",frame.get("revision").getAsInt())));
            },ticks+11);
        }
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
        enqueue(s,()->publish(s,copy,new Screening(1)));
    }
    /** Call on the main thread for a same-world party. Each viewer gets their own skip policy. */
    public void presentTogether(Collection<Player> viewers,JsonObject definition) {
        if(!getServer().isPrimaryThread() || !definition.has("cinematic") || viewers.isEmpty())
            throw new IllegalArgumentException("Expected a cinematic and viewers on the main thread");
        var party=viewers.stream().distinct().map(this::active).toList();
        var world=party.getFirst().player.getWorld();
        if(party.stream().anyMatch(s->s.player.getWorld()!=world)) throw new IllegalArgumentException("Mixed worlds");
        var copy=definition.deepCopy();
        copy.addProperty("world",world.getKey().toString());
        var group=new Screening(party.size());
        for(var s:party) enqueue(s,()->publish(s,copy,group));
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
        if(command.getName().equalsIgnoreCase("cardinallens")) {
            if(lens==null) { sender.sendMessage(Component.text("Studio is disabled.")); return true; }
            return lens.show(sender,args);
        }
        if(command.getName().equalsIgnoreCase("cardinalreplay")) return replays.command(sender,args);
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
