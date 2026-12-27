package check;

import com.google.gson.*;
import java.io.*;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.function.Consumer;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.*;
import net.fabricmc.fabric.api.client.networking.v1.*;
import net.fabricmc.fabric.api.networking.v1.*;
import net.minecraft.client.*;
import net.minecraft.client.multiplayer.ClientCommonPacketListenerImpl;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.server.network.ConfigurationTask;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.*;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import org.projectcardinal.neuron.*;

// Separate test mod for a fresh integrated world. Never installed on a player's profile.
public final class FloorCheck implements ClientModInitializer {
    private Gateway gateway;
    private Process node;
    private PackHost host;
    private VirtualPad pad;
    private volatile boolean offered, loaded, actionAccepted;
    private volatile Throwable failure;
    private BufferedReader output;
    private PrintWriter input;
    private int ticks, playing;
    private boolean started;
    private byte[] hello;

    private synchronized JsonElement request(String op, byte[] payload) {
        input.println(op + " " + Base64.getEncoder().encodeToString(payload));
        try {
            return JsonParser.parseString(Objects.requireNonNull(output.readLine()));
        } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }

    // Integrated worlds have no ServerData. Supply only the ephemeral test identity.
    private void local(ClientCommonPacketListenerImpl listener) {
        if (!Minecraft.getInstance().hasSingleplayerServer()) throw new AssertionError("Local test only");
        try {
            var field = ClientCommonPacketListenerImpl.class.getDeclaredField("serverData");
            field.setAccessible(true);
            field.set(listener, gateway);
        } catch (Exception ex) { throw new AssertionError(ex); }
    }

    private static CustomPacketPayload scene(byte[] frame) {
        try {
            var type = Class.forName("org.projectcardinal.neuron.ScenePlayer$Packet");
            var key = type.getDeclaredField("V2");
            var ctor = type.getDeclaredConstructors()[0];
            ctor.setAccessible(true);
            key.setAccessible(true);
            return (CustomPacketPayload) ctor.newInstance(key.get(null),frame);
        } catch (Exception ex) { throw new AssertionError(ex); }
    }

    public void onInitializeClient() {
        ClientLifecycleEvents.CLIENT_STARTED.register(mc -> register());
    }

    private void register() {
        var task = new ConfigurationTask.Type("floorcheck:link");
        ClientLifecycleEvents.CLIENT_STOPPING.register(client -> { if (node != null) node.destroy(); if (host!=null) host.close(); if(pad!=null) pad.close(); });
        ClientConfigurationConnectionEvents.INIT.register((listener,client) -> {
            local(listener);
            gateway.setLink(new Link(gateway.getEntry(),client.getUser().getProfileId(),Path.of("test.txt")));
        });
        ClientPlayConnectionEvents.INIT.register((listener,client) -> local(listener));
        ServerConfigurationConnectionEvents.CONFIGURE.register((listener,server) ->
            listener.addTask(new ConfigurationTask() {
                public Type type() { return task; }
                public void start(Consumer<Packet<?>> send) {
                    ServerConfigurationNetworking.send(listener,new Neuron.Frame(hello));
                }
            })
        );
        ServerConfigurationNetworking.registerGlobalReceiver(Neuron.Frame.TYPE,(packet,ctx) -> {
            var proof = request("link",packet.body()).getAsString();
            ctx.responseSender().sendPacket(new Neuron.Frame(Base64.getDecoder().decode(proof)));
        });
        ServerConfigurationNetworking.registerGlobalReceiver(ModReport.TYPE,(packet,ctx) -> {
            if (request("mods",packet.bytes()).getAsBoolean()) {
                System.out.println("FLOORCHECK signed link and mod policy passed");
                ctx.server().execute(() -> ctx.packetListener().completeTask(task));
            }
        });
        ServerPlayNetworking.registerGlobalReceiver(Stage.INSTANCE.getACTION(), (packet,ctx) -> {
            var result = request("action",packet.getBytes()).getAsJsonObject();
            System.out.println("FLOORCHECK action " + result.get("action"));
            actionAccepted="examine".equals(result.get("action").getAsString());
        });
        ClientTickEvents.END_CLIENT_TICK.register(this::tick);
    }

    private void tick(Minecraft mc) {
        if (++ticks>2400 || (started && mc.gui.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen)) { mc.stop(); throw new AssertionError("FLOORCHECK timeout " + mc.gui.screen()); }
        if (!started && mc.gui.overlay()==null && mc.gui.screen() instanceof LinkScreen) {
            started=true;
            try {
                host = new PackHost();
                if (Boolean.getBoolean("check.pad")) pad=new VirtualPad();
                node = new ProcessBuilder("node","../fixture.cjs").redirectError(ProcessBuilder.Redirect.INHERIT).start();
                output = node.inputReader();
                input = new PrintWriter(node.outputWriter(),true);
                hello=Base64.getDecoder().decode(request("init "+mc.getUser().getProfileId(),new byte[0]).getAsString());
                var key=KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(Arrays.copyOfRange(hello,2,hello.length)));
                gateway=new Gateway(new Directory("FloorTest","localhost",25565,key));
            } catch(Exception ex) { throw new AssertionError(ex); }
            var settings = new LevelSettings("Floor test",GameType.CREATIVE,
                new LevelSettings.DifficultySettings(Difficulty.NORMAL,false,false),true,WorldDataConfiguration.DEFAULT);
            mc.createWorldOpenFlows().createFreshLevel("floor-"+System.currentTimeMillis(),settings,new WorldOptions(1234L,false,false),
                lookup -> lookup.lookupOrThrow(Registries.WORLD_PRESET).getOrThrow(WorldPresets.FLAT).value().createWorldDimensions(),mc.gui.screen());
        }
        if (playing==230 && mc.gui.screen() instanceof SystemPanel menu) {
            Screenshot.grab(mc.gameDirectory,"system.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            mc.gui.setScreen(new SystemPanel("mastery"));
        }
        if (mc.player==null || mc.level==null || (mc.gui.screen()!=null && !(mc.gui.screen() instanceof SystemPanel)) || !mc.hasSingleplayerServer()) return;
        var server = mc.getSingleplayerServer();
        if (!offered) {
            offered=true;
            var id=UUID.randomUUID();
            var source=mc.getDownloadedPackSource();
            source.allowServerPacks();
            source.waitForPackFeedback(id).whenComplete((v,e)->{ failure=e; loaded=true; });
            server.execute(()->server.getPlayerList().getPlayers().getFirst().connection.send(
                new net.minecraft.network.protocol.common.ClientboundResourcePackPushPacket(id,host.url,host.hash,true,Optional.empty())));
        }
        if (failure!=null) throw new AssertionError(failure);
        if (!loaded || mc.gui.overlay()!=null) return;
        // Count the cinematic and input checks from delivery, not from world generation.
        if (playing==1 && (!Stage.INSTANCE.getStatus().equals("Revision 1") || Stage.INSTANCE.getMastery()==null)) return;
        if (playing>=124 && playing<134 && (!mc.isWindowActive() || Stage.INSTANCE.getFilming())) return;
        if (++playing==1) {
            if (ConnectionState.INSTANCE.cached().isEmpty()) throw new AssertionError("Pack missing from cache");
            System.out.println("FLOORCHECK pack applied, controller "+DualSense.INSTANCE.getStatus());
            server.execute(() -> {
                var player=server.getPlayerList().getPlayers().getFirst();
                for(int x=384;x<=424;x++) for(int z=285;z<=321;z++)
                    player.level().setBlockAndUpdate(new net.minecraft.core.BlockPos(x,3,z),
                            net.minecraft.world.level.block.Blocks.POLISHED_DEEPSLATE.defaultBlockState());
                player.teleportTo(400.5,4,294.5);
                var mob=new net.minecraft.world.entity.monster.zombie.Husk(net.minecraft.world.entity.EntityTypes.HUSK, player.level());
                mob.setNoAi(true);
                mob.snapTo(403,4,301);
                player.level().addFreshEntity(mob);
                for(var frame:request("scene",new byte[0]).getAsJsonArray())
                    ServerPlayNetworking.send(player,scene(Base64.getDecoder().decode(frame.getAsString())));
                ServerPlayNetworking.send(player,new Stage.Progress(Base64.getDecoder().decode(request("mastery",new byte[0]).getAsString())));
                ServerPlayNetworking.send(player,new Stage.Message(Base64.getDecoder().decode(request("stage",new byte[0]).getAsString())));
            });
        }
        if (playing==65) Screenshot.grab(mc.gameDirectory,"intro.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
        if (playing==125 || playing==202) {
            if (!Stage.INSTANCE.getStatus().equals("Revision 1")) throw new AssertionError(Stage.INSTANCE.getStatus());
            String expected=playing==125?"red":"ice";
            if (!("projectcardinal:"+expected).equals(String.valueOf(ScenePlayer.activeEffect())))
                throw new AssertionError("Expected "+expected+" at "+mc.player.position()+" got "+ScenePlayer.activeEffect());
            boolean model=false;
            for(var e:mc.level.entitiesForRendering()) if(e instanceof net.minecraft.world.entity.Display.ItemDisplay && e.getId()<0) model=true;
            if(!model) throw new AssertionError("Missing floor model");
            Screenshot.grab(mc.gameDirectory,expected+".png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            System.out.println("FLOORCHECK "+expected+" + model at "+mc.player.position());
        }
        if (playing==126 && pad!=null) pad.lock(true);
        if (playing==128 && pad!=null) pad.lock(false);
        if (playing==129) {
            if(pad==null) TargetLock.INSTANCE.toggle(mc,false);
            if (TargetLock.INSTANCE.getTarget()==null) throw new AssertionError("No hostile target at age "+Stage.INSTANCE.getAge()+", focus="+mc.isWindowActive());
            System.out.println("FLOORCHECK acquired hostile target");
        }
        if (playing==134) {
            Screenshot.grab(mc.gameDirectory,"lock.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            TargetLock.INSTANCE.clear();
            mc.player.setYRot(0);
        }
        if (playing==135) server.execute(() -> server.getPlayerList().getPlayers().getFirst().teleportTo(412,4,303));
        if (playing==205) {
            if(pad!=null) {
                System.out.println("FLOORCHECK adaptive="+pad.force+" reset="+pad.reset+" LED="+pad.led+" rumble="+pad.rumble);
                if (!pad.force || !pad.reset || !pad.led || !pad.rumble) throw new AssertionError("Missing device output");
            }
            Play.INSTANCE.open(mc);
        }
        if (playing==240) {
            var progress=Stage.INSTANCE.getMastery();
            if (progress==null || progress.getTrees().size()!=3) throw new AssertionError("Missing trees");
            var lines=progress.getTrees().stream().map(t->t.getId()+"="+t.getLevel()+"+"+t.getXp()).toList();
            if (!lines.equals(List.of("sword=1+20","archery=2+10","claymore=0+60"))) throw new AssertionError(lines);
            System.out.println("FLOORCHECK one player "+lines);
            Screenshot.grab(mc.gameDirectory,"mastery.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            mc.gui.setScreen(new SystemPanel("tree/archery"));
        }
        if (playing==250) {
            Screenshot.grab(mc.gameDirectory,"archery.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            mc.gui.setScreen(null);
        }
        if (playing==251 && !Stage.INSTANCE.send("examine")) throw new AssertionError("Action not sent");
        if (playing==265) {
            if (!actionAccepted || !Stage.INSTANCE.getStatus().equals("Revision 1"))
                throw new AssertionError("Mastery or panel action reset the stage");
            System.out.println("FLOORCHECK PASS");
            mc.stop();
        }
    }
}
