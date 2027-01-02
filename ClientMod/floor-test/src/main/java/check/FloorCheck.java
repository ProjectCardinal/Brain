package check;

import com.google.gson.*;
import java.io.*;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.core.BlockPos;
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
import org.projectcardinal.protocol.Banner;

// Separate test mod for a fresh integrated world. Never installed on a player's profile.
public final class FloorCheck implements ClientModInitializer {
    private Gateway gateway;
    private Process node;
    private PackHost host;
    private VirtualPad pad;
    private int purchaseWait;
    private volatile boolean offered, loaded, actionAccepted;
    private volatile Throwable failure;
    private BufferedReader output;
    private PrintWriter input;
    private int ticks, playing, skillFrames, settle;
    private float baseYaw, basePitch;
    private boolean started;
    private byte[] hello;

    synchronized JsonElement request(String op, byte[] payload) {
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
        if (Boolean.getBoolean("check.studio")) StudioCheck.register(this);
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
        if(Boolean.getBoolean("check.atlas")) ServerPlayNetworking.registerGlobalReceiver(Atlas.INSTANCE.getREQUEST(), (packet,ctx) -> {
            var frame=Base64.getDecoder().decode(request("atlas",packet.getBytes()).getAsString());
            var snapshot=JsonParser.parseString(new String(frame,java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
            if(snapshot.has("edition")) printed=snapshot.get("level").getAsInt()==100;
            if(snapshot.get("elapsed").getAsInt()==30000) {
                if(snapshot.getAsJsonArray("cells").size()!=625) throw new AssertionError("Incomplete study");
                revealed=true;
            }
            if(snapshot.getAsJsonArray("marks").size()<8) throw new AssertionError("Missing sites");
            ServerPlayNetworking.send(ctx.player(),new Atlas.Result(frame));
        });
        ServerPlayNetworking.registerGlobalReceiver(Stage.INSTANCE.getACTION(), (packet,ctx) -> {
            if (JsonParser.parseString(new String(packet.getBytes(),java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject().has("upgrade")) {
                var frame=request("upgrade",packet.getBytes()).getAsString();
                ServerPlayNetworking.send(ctx.player(),new Stage.Progress(Base64.getDecoder().decode(frame)));
                return;
            }
            var result = request("action",packet.getBytes()).getAsJsonObject();
            System.out.println("FLOORCHECK action " + result.get("action"));
            actionAccepted="examine".equals(result.get("action").getAsString());
        });
        if (Boolean.getBoolean("check.replay")) {
            net.fabricmc.fabric.api.client.rendering.v1.level.LevelExtractionEvents.END_EXTRACTION.register(context -> {
                if (!(Minecraft.getInstance().gui.screen() instanceof ReplayScreen)) return;
                if (context.level().players().size() != 1) throw new AssertionError("Playback joined the level");
                var states = context.levelState().entityRenderStates;
                if (states.stream().filter(state -> state instanceof net.minecraft.client.renderer.entity.state.AvatarRenderState).count() >= 3)
                    seenActors = true;
                if (states.stream().anyMatch(state -> state instanceof net.minecraft.client.renderer.entity.state.FallingBlockRenderState))
                    seenPlacement = true;
            });
        }
        ClientTickEvents.END_CLIENT_TICK.register(this::tick);
    }

    private final JsonArray cursorRoles=new JsonArray();

    // A daylight view makes the four marker colors visible without the dungeon tint.
    private void courtyard(net.minecraft.server.level.ServerPlayer player) {
        var level=player.level();
        for (int x=397;x<=424;x++) for(int z=304;z<=321;z++) {
            var ground=new BlockPos(x,3,z);
            level.setBlockAndUpdate(ground,(Math.abs(x-410)<2 ? Blocks.DIRT_PATH : Blocks.GRASS_BLOCK).defaultBlockState());
            if(z==319 || (Math.abs(x-410)==11 && z>=311))
                level.setBlockAndUpdate(ground.above(),Blocks.STONE_BRICK_WALL.defaultBlockState());
        }
        for(int x:new int[]{402,406,415,419}) {
            int z=x%2==0?317:316;
            for(int y=4;y<9;y++) level.setBlockAndUpdate(new BlockPos(x,y,z),Blocks.OAK_LOG.defaultBlockState());
            for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++) for(int y=7;y<=10;y++)
                if(Math.abs(i)+Math.abs(j)+Math.abs(y-8)<5 && (i!=0 || j!=0 || y>=9))
                    level.setBlockAndUpdate(new BlockPos(x+i,y,z+j),Blocks.OAK_LEAVES.defaultBlockState());
        }
        if (Boolean.getBoolean("check.replay")) {
            player.teleportTo(410,4,305);
            return;
        }
        for(String role:List.of("player","criminal")) {
            boolean normal=role.equals("player");
            var dummy=new net.minecraft.world.entity.decoration.ArmorStand(level,normal?416:412,4,313);
            dummy.setShowArms(true);
            dummy.setYRot(180);
            dummy.setItemSlot(EquipmentSlot.HEAD,new ItemStack(Items.IRON_HELMET));
            dummy.setItemSlot(EquipmentSlot.CHEST,new ItemStack(normal?Items.DIAMOND_CHESTPLATE:Items.GOLDEN_CHESTPLATE));
            dummy.setItemSlot(EquipmentSlot.LEGS,new ItemStack(Items.IRON_LEGGINGS));
            dummy.setItemSlot(EquipmentSlot.FEET,new ItemStack(Items.IRON_BOOTS));
            level.addFreshEntity(dummy);
            var tag=new JsonObject();
            tag.addProperty("uuid",dummy.getUUID().toString());
            tag.addProperty("kind",role);
            cursorRoles.add(tag);
        }
        var vendor=new net.minecraft.world.entity.npc.villager.Villager(EntityTypes.VILLAGER,level);
        vendor.setNoAi(true);
        vendor.snapTo(408,4,313,180,0);
        level.addFreshEntity(vendor);
        var enemy=new net.minecraft.world.entity.monster.zombie.Husk(EntityTypes.HUSK,level);
        enemy.setNoAi(true);
        enemy.snapTo(404,4,313,180,0);
        level.addFreshEntity(enemy);
        player.teleportTo(410,4,305);
        var frames=request("outdoors",new byte[0]).getAsJsonObject();
        ServerPlayNetworking.send(player,scene(Base64.getDecoder().decode(frames.get("clear").getAsString())));
        ServerPlayNetworking.send(player,new Stage.Message(Base64.getDecoder().decode(frames.get("stage").getAsString())));
    }

    private void vitals(Minecraft mc, int hp, boolean party) {
        var server=mc.getSingleplayerServer();
        var definition=new JsonObject();
        definition.addProperty("level",16);
        definition.addProperty("xp",playing>=145 ? 55 : 40);
        // Wait until the courtyard has loaded before timing the controller pulse.
        if (playing==291) {
            definition.add("feedback",JsonParser.parseString(
                "{\"id\":1,\"left\":90,\"right\":0,\"ticks\":12,\"pulseMs\":80}"));
        }
        definition.addProperty("hp",hp);
        definition.addProperty("maxHp",4000);
        definition.addProperty("clock",17000);
        if (party && hp==1850) definition.addProperty("stunTicks",12);
        if (party) {
            var group=new JsonArray();
            for (String name : List.of("Reed","Lumen")) {
                var member=new JsonObject();
                member.addProperty("name",name);
                member.addProperty("hp",name.equals("Reed") ? 0.82 : 0.46);
                group.add(member);
            }
            definition.add("party",group);
        }
        server.execute(()->{
            definition.add("cursors",cursorRoles);
            var raw=request("vitals",definition.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            ServerPlayNetworking.send(server.getPlayerList().getPlayers().getFirst(),
                new Stage.Status(Base64.getDecoder().decode(raw.getAsString())));
        });
    }

    private void menuClick(Minecraft mc, String label) {
        if (!(mc.gui.screen() instanceof FieldMenu menu)) throw new AssertionError("Expected field menu");
        var button = menu.children().stream()
            .filter(c -> c instanceof net.minecraft.client.gui.components.Button b && label.equals(b.getMessage().getString()))
            .map(c -> (net.minecraft.client.gui.components.Button)c).findFirst().orElseThrow();
        var click = new net.minecraft.client.input.MouseButtonEvent(button.getX()+8,button.getY()+8,
            new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0));
        if (!menu.mouseClicked(click,false)) throw new AssertionError(label);
        menu.mouseReleased(click);
    }

    private void fieldMenuCheck(Minecraft mc) {
        var screen = mc.gui.screen();
        switch (++playing) {
            case 382 -> {
                if (!(screen instanceof FieldMenu menu) || mc.mouseHandler.isMouseGrabbed() || menu.isPauseScreen())
                    throw new AssertionError("Field menu did not release the cursor");
                if (mc.player.getYRot()!=baseYaw || mc.player.getXRot()!=basePitch)
                    throw new AssertionError("Menu changed player aim");
                var camera=mc.gameRenderer.mainCamera();
                float yaw=camera.yRot()-baseYaw, pitch=camera.xRot()-basePitch;
                if (Math.abs(yaw)>.15f || Math.abs(pitch)>.10f)
                    throw new AssertionError("Unbounded menu camera offset");
                System.out.println("FLOORCHECK camera offset "+yaw+" / "+pitch+" degrees, player aim unchanged");
                Screenshot.grab(mc.gameDirectory,"field-settings.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            }
            case 385 -> menuClick(mc,"Sound");
            case 388 -> {
                if (!(screen instanceof InputPanel)) throw new AssertionError("Sound shortcut");
                screen.onClose();
            }
            case 392 -> menuClick(mc,"Skills");
            case 402 -> Screenshot.grab(mc.gameDirectory,"field-skills.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            case 404 -> menuClick(mc,"Skill trees");
            case 407 -> {
                if (!(screen instanceof SkillMap)) throw new AssertionError("Skill shortcut");
                screen.onClose();
            }
            case 410 -> {
                if (!(screen instanceof FieldMenu)) throw new AssertionError("Menu return");
                screen.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_E,0,0,false));
            }
            case 413 -> {
                if (screen!=null || !mc.mouseHandler.isMouseGrabbed()) throw new AssertionError("E did not restore gameplay");
                KeyMapping.click(mc.options.keyInventory.getDefaultKey());
            }
            case 419 -> menuClick(mc,"Inventory");
            case 422 -> {
                if (!(screen instanceof net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen))
                    throw new AssertionError("Missing creative inventory");
                screen.onClose();
                System.out.println("FLOORCHECK E menu, cursor, sound, trees, inventory and return passed");
                showStage(mc,"wardrobe");
            }
        }
    }

    private void gate(net.minecraft.server.level.ServerLevel world) {
        for (int dx=-13; dx<=13; dx++) {
            int column=Math.abs(dx);
            boolean tower=column>=5 && column<=9;
            int top=tower?15:8;
            for (int dz=0; dz<=(tower?4:1); dz++) for (int h=0; h<=top; h++) {
                if(column<3 && h<6-column/2 || h==top && (dx+dz)%2!=0) continue;
                var block=h>=top-1 || h==1 || tower && (column==5 || column==9) ? Blocks.DEEPSLATE_TILES :
                    tower && column==7 && (h==10 || h==11 || h==5) ? Blocks.OCHRE_FROGLIGHT :
                    column<4 ? Blocks.POLISHED_ANDESITE : Blocks.STONE_BRICKS;
                world.setBlockAndUpdate(new BlockPos(410+dx,4+h,308+dz),block.defaultBlockState());
            }
        }
        for(int z=280;z<308;z++) for(int x=407;x<=413;x++)
            world.setBlockAndUpdate(new BlockPos(x,3,z),(x==407||x==413?Blocks.DEEPSLATE_TILES:Blocks.STONE).defaultBlockState());
    }
    private void showStage(Minecraft mc,String name) {
        var server=mc.getSingleplayerServer();
        server.execute(()->{
            var player=server.getPlayerList().getPlayers().getFirst();
            player.setItemSlot(EquipmentSlot.MAINHAND,new ItemStack(Items.DIAMOND_SWORD));
            var packet=Base64.getDecoder().decode(request(name,new byte[0]).getAsString());
            if(name.equals("citadel")) {
                gate(player.level());
                var stage=JsonParser.parseString(new String(packet,java.nio.charset.StandardCharsets.UTF_8)).getAsJsonObject();
                stage.addProperty("startGameTick",player.level().getGameTime()+20);
                packet=stage.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
            }
            ServerPlayNetworking.send(player,new Stage.Message(packet));
        });
    }
    private boolean replayStarted, seenActors, seenPlacement, studioDone;
    private int replayTicks;

    private boolean pressReplayButton(ReplayScreen screen, String label) {
        for (var control : screen.children()) {
            if (control instanceof net.minecraft.client.gui.components.Button button && label.equals(button.getMessage().getString())) {
                var click = new net.minecraft.client.input.MouseButtonEvent(button.getX()+8,button.getY()+8,
                    new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0));
                screen.mouseClicked(click,false);
                screen.mouseReleased(click);
                return true;
            }
        }
        return false;
    }

    private void replayDemo(Minecraft mc) {
        if (Boolean.getBoolean("check.studio") && !studioDone) {
            if (StudioCheck.step(mc,this)) {
                mc.gui.setScreen(null);
                studioDone = true;
            }
            return;
        }
        int n = replayTicks++;
        if (n == 0) {
            var server = Objects.requireNonNull(mc.getSingleplayerServer());
            server.execute(() -> {
                var player=server.getPlayerList().getPlayers().getFirst();
                courtyard(player);
                if(Boolean.getBoolean("check.workbench")) {
                    for (var item: List.of(Items.DIAMOND_SWORD,Items.BOW,Items.CROSSBOW,Items.IRON_AXE,
                         Items.IRON_PICKAXE,Items.SHIELD,Items.COMPASS,Items.BOOK,Items.ENDER_PEARL,
                         Items.LEATHER_CHESTPLATE,Items.DIAMOND_HELMET,Items.CHAINMAIL_LEGGINGS,Items.GOLDEN_BOOTS,
                         Items.LAPIS_LAZULI,Items.EMERALD,Items.AMETHYST_SHARD,Items.RABBIT_FOOT,Items.MAP))
                        player.getInventory().add(new ItemStack(item));
                    player.inventoryMenu.broadcastChanges();
                }
            });
        }
        if(Boolean.getBoolean("check.arrival")) {
            mc.player.setYRot(0);
            mc.player.setXRot(6);
            int elapsed=n-155;
            if(elapsed<0) return;
            int page=elapsed/94, frame=elapsed%94;
            var labels=List.of("below","equal","above","hidden","floor","announcement");
            if(page>=labels.size()) {
                System.out.println("FLOORCHECK PASS six arrival packets, level rules and rendering");
                mc.stop();
                return;
            }
            int level=List.of(94,100,105,110,110,110).get(page);
            if(frame==0) {
                var server=Objects.requireNonNull(mc.getSingleplayerServer());
                var banner=switch(page) {
                    case 4 -> new Banner("floor","The Terraced Uplands",null,2);
                    case 5 -> Banner.announcement("The western gate has opened");
                    default -> Banner.area("Aether Keep",100);
                };
                var stats=new JsonObject();
                stats.addProperty("level",level);
                server.execute(()->{
                    var player=server.getPlayerList().getPlayers().getFirst();
                    var data=request("vitals",stats.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    ServerPlayNetworking.send(player,new Stage.Status(Base64.getDecoder().decode(data.getAsString())));
                    if(page==4) ServerPlayNetworking.send(player,new ArrivalOverlay.Message(Banner.gate().bytes()));
                    ServerPlayNetworking.send(player,new ArrivalOverlay.Message(banner.bytes()));
                });
            }
            if(frame==34) {
                if(!Objects.equals(StatusOverlay.INSTANCE.getServerLevel(),level)) throw new AssertionError("Missing RPG level");
                capture(mc,"arrival-"+labels.get(page));
                System.out.println("FLOORCHECK banner "+labels.get(page)+" level "+level);
            }
            if(page==4 && frame%4==0) capture(mc,"entry-"+(frame/4));
            return;
        }
        if(Boolean.getBoolean("check.floor88")) {
            mc.player.setYRot(0);
            mc.player.setXRot(6);
            // Allow chunk uploads to settle on slower renderers before the first comparison frame.
            n-=140;
            if(n==36) {
                if(!Atlas.INSTANCE.available()) throw new AssertionError("Missing atlas channel");
                capture(mc,"floor88-before");
            }
            if(n==42 || n==75 || n==108) {
                var command=n==42?"backrooms":n==75?"binary":"leave";
                var bytes=Base64.getDecoder().decode(request(command,new byte[0]).getAsString());
                var server=Objects.requireNonNull(mc.getSingleplayerServer());
                server.execute(()->ServerPlayNetworking.send(server.getPlayerList().getPlayers().getFirst(),new FloorPolicy.Message(bytes)));
            }
            if(n==68 || n==101 || n==134) {
                var access=FloorPolicy.INSTANCE.getCurrent();
                boolean open=n==134;
                var effects=mc.gameRenderer.getAppliedPostEffects();
                String expected=n==68?"greyscale":n==101?"black_white":"none";
                if(Atlas.INSTANCE.available()!=open || access.getSocial()!=open || access.getChat()!=open ||
                   access.getPublishing()!=open || !expected.equals(access.getShader()) ||
                   (open ? effects.stream().anyMatch(id->id.toString().matches("neuron:(greyscale|black_white)")) :
                    effects.isEmpty() || !effects.getLast().toString().equals("neuron:"+expected)))
                    throw new AssertionError("Floor policy mismatch "+access+" "+effects);
                System.out.println("FLOORCHECK "+access+" post effects "+effects);
                capture(mc,"floor88-"+expected);
            }
            if(n==150) {
                System.out.println("FLOORCHECK PASS floor restrictions, greyscale, binary and exit");
                mc.stop();
            }
            return;
        }
        if (n < 75) {
            mc.player.setYRot(0);
            mc.player.setXRot(6);
            return;
        }
        if (n == 75) {
            KeyMapping.click(com.mojang.blaze3d.platform.InputConstants.Type.KEYBOARD.getOrCreate(
                com.mojang.blaze3d.platform.InputConstants.KEY_F8));
            return;
        }
        if (Boolean.getBoolean("check.workbench") && n >= 218) {
            var parent=new SettingsScreen(new LinkScreen());
            switch(n) {
                case 218 -> mc.gui.setScreen(new EffectsScreen(parent));
                case 233 -> {
                    var targets=Set.of(net.minecraft.client.renderer.PostChain.MAIN_TARGET_ID);
                    for(int i=1;i<=8;i++) {
                        var name=net.minecraft.resources.Identifier.fromNamespaceAndPath("neuron",i==8?"polished":"polished_"+i);
                        if(mc.getShaderManager().getPostChain(name,targets)==null) throw new AssertionError("Missing "+name);
                    }
                    capture(mc,"neuron-mix");
                }
                case 235 -> mc.gui.setScreen(new LoreBench(parent));
                case 250 -> capture(mc,"neuron-lore");
                case 252 -> mc.gui.setScreen(new JournalScreen(parent));
                case 270 -> {
                    if(mc.player.getInventory().isEmpty()) throw new AssertionError("Test inventory empty");
                    capture(mc,"neuron-gear");
                }
                case 272 -> mc.gui.setScreen(new FittingRoom(parent,null));
                case 295 -> capture(mc,"neuron-fitting");
                case 300 -> {
                    System.out.println("FLOORCHECK PASS workbench: effects, lore, gear and fitting");
                    mc.stop();
                }
            }
            return;
        }
        if (n >= 218) {
            mc.stop();
            return;
        }
        if (!(mc.gui.screen() instanceof ReplayScreen screen)) throw new AssertionError("F8 did not open local replay");
        if (n >= 85 && n < 105 && n%5 == 0) pressReplayButton(screen,"Open");
        if (n == 105 && !pressReplayButton(screen,"Play")) throw new AssertionError("Could not load Rust track");
        if (n == 111) {
            screen.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_HOME,0,0,false));
        }
        if (n >= 112 && n <= 212) {
            if (Boolean.getBoolean("check.workbench") && n%20 == 0)
                screen.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_L,0,0,false));
            if (n == 145) capture(mc,"replay-hit");
            if (n == 212) capture(mc,"replay-place");
            if (n >= 122 && n <= 172) capture(mc,"replay-frame-"+n);
            screen.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_RIGHT,0,0,false));
        }
        if (n == 217) {
            if (!seenActors || !seenPlacement) throw new AssertionError("Missing replay actors or projected block");
            screen.onClose();
            System.out.println("FLOORCHECK PASS replay: native avatars and placement, only one level player");
        }
    }

    private boolean atlasStarted;
    private volatile boolean printed,revealed;
    private int atlasTicks;
    private void atlasDemo(Minecraft mc) {
        int n=atlasTicks++;
        if(n==0) { mc.gui.setScreen(new AtlasScreen(null)); return; }
        if(!(mc.gui.screen() instanceof AtlasScreen a)) throw new AssertionError("Atlas closed");
        if(n==30 || n==80) {
            if(n==80 && !printed) throw new AssertionError("Chart did not publish");
            int pitch=Math.min((a.width-174)/25,(a.height-64)/25);
            int y=(a.height-25*pitch)/2;
            int x=(a.width-25*pitch)/2+25*pitch+28;
            a.mouseClicked(new net.minecraft.client.input.MouseButtonEvent(x,y+(n==30?1:7)*Math.clamp((25*pitch-4)/10,13,24)+6,
                new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0)),false);
        }
        if(n>=12 && n<72 && n%2==0) capture(mc,"field-"+(100+n/2));
        if(n>=80 && n<740 && n%10==0) capture(mc,"study-"+(100+n/10));
        if(n==755) {
            if(!revealed) throw new AssertionError("Study did not complete");
            capture(mc,"revealed");
        }
        if(n==775) {
            System.out.println("FLOORCHECK PASS atlas");
            mc.stop();
        }
    }
    private void capture(Minecraft mc,String name) {
        Screenshot.grab(mc.gameDirectory,name+".png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
    }
    private net.minecraft.world.entity.monster.zombie.Husk victim;
    private int tour;
    private void showcase(Minecraft mc) {
        if(playing==422 && !Stage.INSTANCE.getStatus().equals("Revision 3")) return;
        var server=mc.getSingleplayerServer();
        int n=++playing-423;
        if(n==0) {
            mc.options.setCameraType(CameraType.THIRD_PERSON_BACK);
            mc.player.setYRot(0); mc.player.setXRot(0);
            System.out.println("FLOORCHECK wardrobe received");
        }
        if(n<68) {
            mc.player.setYRot(0);
            mc.player.setXRot(0);
            mc.player.yBodyRot=0;
            if(n==20 || n==42) mc.player.swing(net.minecraft.world.InteractionHand.MAIN_HAND,net.minecraft.world.item.component.SwingAnimation.DEFAULT,false);
            if(n>=3) capture(mc,"look-"+(100+n));
        }
        if(n==68) {
            mc.options.setCameraType(CameraType.FIRST_PERSON);
            Stage.INSTANCE.skip();
            mc.player.setXRot(0); mc.player.setYRot(0);
        }
        if(n==73 || n==85) mc.player.swing(net.minecraft.world.InteractionHand.MAIN_HAND,net.minecraft.world.item.component.SwingAnimation.DEFAULT,false);
        if(n>=70 && n<94) capture(mc,"swing-"+(100+n));
        if(n==95) mc.gui.setScreen(new SystemPanel("wayfarers"));
        if(n==104) capture(mc,"shop");
        if(n==109) {
            mc.gui.setScreen(null);
            PlayOptions.INSTANCE.setMovies(false);
            server.execute(()->{
                var world=server.getPlayerList().getPlayers().getFirst().level();
                // Leave the memory shot clear of test mannequins and villagers.
                for(var entity:world.getEntitiesOfClass(net.minecraft.world.entity.LivingEntity.class,
                        new net.minecraft.world.phys.AABB(396,3,305,424,12,322)))
                    if(!(entity instanceof net.minecraft.world.entity.player.Player)) entity.discard();
                victim=new net.minecraft.world.entity.monster.zombie.Husk(EntityTypes.HUSK,world);
                victim.setNoAi(true);
                victim.snapTo(410,4,309,0,0);
                world.addFreshEntity(victim);
            });
            showStage(mc,"finale");
        }
        if(n==110 && !Stage.INSTANCE.getStatus().equals("Revision 4")) {playing--; return;}
        if(n==114) {
            if (!Stage.INSTANCE.getFilming() || Stage.INSTANCE.getCanSkip() || Stage.INSTANCE.skip())
                throw new AssertionError("Ultimate bypassed with optional cinematics off");
            KeyMapping.click(KeyMapping.get("key.neuron.system").getDefaultKey());
        }
        if(n==118) KeyMapping.click(KeyMapping.get("key.neuron.interact").getDefaultKey());
        if(n==122) Play.INSTANCE.open(mc);
        if(pad!=null && (n==127 || n==131)) pad.circle(n==127);
        if(n>=115 && n<=198 && (!Stage.INSTANCE.getFilming() || mc.gui.screen()!=null))
            throw new AssertionError("Ultimate interrupted at "+n);
        if(n==198) {
            PlayOptions.INSTANCE.setMovies(true);
            System.out.println("FLOORCHECK ultimate resisted M, G, panel open, optional movies off"+(pad==null?"":" and virtual Circle"));
        }
        if(n>=110 && n<212) capture(mc,"finale-"+n);
        if(n==185) server.execute(()->victim.kill(server.overworld()));
        if(n==212) {
            if(Stage.INSTANCE.getFilming()) throw new AssertionError("Camera did not return");
            System.out.println("FLOORCHECK finisher returned to gameplay");
            showStage(mc,"citadel");
        }
        if(n==213) {
            if(tour==0 && !Stage.INSTANCE.getFilming()) {playing--;return;}
            if(Stage.INSTANCE.getFilming()) {
                if(Stage.INSTANCE.skip()) throw new AssertionError("Skipped mandatory first viewing");
                if(tour==2) {
                    var pos=Stage.camera(0);
                    if(pos==null || mc.player.distanceToSqr(pos[0],pos[1],pos[2])<=1024) throw new AssertionError("Short camera");
                }
                if(tour%2==0) capture(mc,"citadel-"+(100+tour/2));
                tour++;
                playing--;
                return;
            }
            if(tour<225) throw new AssertionError("Early camera return");
            System.out.println("FLOORCHECK scheduled citadel first viewing "+tour+" ticks, beyond 32 blocks, returned");
            server.execute(()->{
                var player=server.getPlayerList().getPlayers().getFirst();
                player.setGameMode(GameType.SURVIVAL);
                player.kill(player.level());
            });
        }
        if(n==215 && !(mc.gui.screen() instanceof FractureScreen)) {playing--;return;}
        if(n>=215 && n<246) capture(mc,"crack-"+n);
        if(n==246) {
            if(mc.gui.screen().children().stream().noneMatch(c->c instanceof net.minecraft.client.gui.components.Button b &&
                b.active && b.getMessage().getString().equals("Respawn"))) throw new AssertionError("Respawn missing");
            server.execute(()->ServerPlayNetworking.send(server.getPlayerList().getPlayers().getFirst(),new Stage.Install(new byte[]{1,1,1,1})));
        }
        if(n==251) mc.gui.setScreen(new net.minecraft.client.gui.screens.DeathScreen(null,false,mc.player));
        if(n==262) {
            if(!(mc.gui.screen() instanceof FractureScreen) || mc.gui.screen().children().size()!=1) throw new AssertionError("Canon respawn enabled");
            capture(mc,"canon");
            System.out.println("FLOORCHECK normal and canon death controls passed");
        }
        if(n==273) {System.out.println("FLOORCHECK PASS"); mc.stop();}
    }
    private int installTicks;
    private int shaderMenu;
    private LinkScreen home;
    private void shaderShortcut(Minecraft mc) {
        var screen=mc.gui.screen();
        switch(++shaderMenu) {
            case 1 -> {
                home=(LinkScreen)screen;
                mc.gui.setScreen(new SettingsScreen(home));
            }
            case 10 -> capture(mc,"shader-settings");
            case 12 -> {
                var button=screen.children().stream().filter(c->c instanceof net.minecraft.client.gui.components.Button b &&
                    "Shaders".equals(b.getMessage().getString())).map(c->(net.minecraft.client.gui.components.Button)c)
                    .findFirst().orElseThrow();
                var click=new net.minecraft.client.input.MouseButtonEvent(button.getX()+8,button.getY()+8,
                    new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0));
                if(!screen.mouseClicked(click,false)) throw new AssertionError("Shader shortcut did not respond");
            }
            case 24 -> {
                if(!screen.getClass().getName().startsWith("net.irisshaders.iris.")) throw new AssertionError("Iris menu unavailable");
                capture(mc,"shader-packs");
                System.out.println("FLOORCHECK settings opened Iris");
            }
            case 26 -> mc.gui.setScreen(home);
        }
    }
    private void tick(Minecraft mc) {
        if (++ticks>2400 || (started && mc.gui.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen)) { mc.stop(); throw new AssertionError("FLOORCHECK timeout " + mc.gui.screen()); }
        if (!started && mc.gui.overlay()==null && Boolean.getBoolean("check.profile") && shaderMenu<26 &&
            (shaderMenu!=0 || mc.gui.screen() instanceof LinkScreen)) {
            shaderShortcut(mc);
            return;
        }
        if (!started && mc.gui.overlay()==null && mc.gui.screen() instanceof LinkScreen) {
            if(Boolean.getBoolean("check.profile")) for(String id:List.of("sodium","lithium","distanthorizons","ferritecore","entityculling","ixeris","iris"))
                if(!net.fabricmc.loader.api.FabricLoader.getInstance().isModLoaded(id)) throw new AssertionError(id);
            started=true;
            try {
                host = new PackHost();
                if (Boolean.getBoolean("check.pad")) pad=new VirtualPad();
                node = new ProcessBuilder("node","../fixture.cjs",Boolean.getBoolean("check.studio") ? "--studio" : "--ordinary")
                    .redirectError(ProcessBuilder.Redirect.INHERIT).start();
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
        if(replayStarted) { replayDemo(mc); return; }
        if(atlasStarted) { atlasDemo(mc); return; }
        if (playing>=422) { showcase(mc); return; }
        if (playing>=370) { fieldMenuCheck(mc); return; }
        if (playing==230 && mc.gui.screen() instanceof SystemPanel menu) {
            Screenshot.grab(mc.gameDirectory,"system.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            mc.getWindow().setWindowed(1080,720);
            mc.gui.setScreen(new SkillMap(menu));
        }
        if (mc.player==null || mc.level==null || (mc.gui.screen()!=null && !(mc.gui.screen() instanceof SystemPanel) && !(mc.gui.screen() instanceof SkillMap) && !(mc.gui.screen() instanceof InstallScreen)) || !mc.hasSingleplayerServer()) return;
        var server = mc.getSingleplayerServer();
        if (!offered) {
            if (++installTicks==1) server.execute(()->ServerPlayNetworking.send(server.getPlayerList().getPlayers().getFirst(),new Stage.Install(new byte[]{1,1,0,0})));
            if (installTicks==140) {
                if(!(mc.gui.screen() instanceof InstallScreen)) throw new AssertionError("Install gate missing");
                capture(mc,"install");
            }
            if(installTicks<145) return;
            offered=true;
            var id=UUID.randomUUID();
            var source=mc.getDownloadedPackSource();
            source.allowServerPacks();
            source.waitForPackFeedback(id).whenComplete((v,e)->{
                failure=e; loaded=true;
                if(e==null) server.execute(()->ServerPlayNetworking.send(server.getPlayerList().getPlayers().getFirst(),new Stage.Install(new byte[]{1,1,1,0})));
            });
            server.execute(()->server.getPlayerList().getPlayers().getFirst().connection.send(
                new net.minecraft.network.protocol.common.ClientboundResourcePackPushPacket(id,host.url,host.hash,true,Optional.empty())));
        }
        if (failure!=null) throw new AssertionError(failure);
        if (!loaded || Stage.INSTANCE.getInstalling() || mc.gui.overlay()!=null) return;
        if(Boolean.getBoolean("check.replay")) { replayStarted=true; return; }
        if(Boolean.getBoolean("check.atlas")) { atlasStarted=true; return; }
        // Count the cinematic and input checks from delivery, not from world generation.
        if (playing==1 && (!Stage.INSTANCE.getStatus().equals("Revision 1") || Stage.INSTANCE.getMastery()==null)) return;
        if (playing>=124 && playing<134 && (!mc.isWindowActive() || Stage.INSTANCE.getFilming())) return;
        if (pad!=null && playing==290 && !mc.isWindowActive()) return;
        if (playing==238 && mc.gui.screen() instanceof SkillMap map && skillFrames<168) {
            int split=map.width-Math.clamp(map.width/3,115,178);
            int row=Math.clamp((map.height-67)/8,18,26);
            int n=skillFrames++;
            var general=Stage.INSTANCE.getMastery().getGeneral();
            if (general==null || general.getPicks().size()!=60) throw new AssertionError("General missing");
            if (n==1) {
                var visual=general.getPicks().get("agility_1").getSlot().getStyle();
                if (!"minecraft:rabbit_foot".equals(visual.getItem()) || !"agility".equals(visual.getTexture()) ||
                    mc.getResourceManager().getResource(net.minecraft.resources.Identifier.fromNamespaceAndPath(
                        "projectcardinal","textures/gui/skills/agility.png")).isEmpty())
                    throw new AssertionError("Missing server skill art");
                System.out.println("FLOORCHECK pack agility icon and fallback received");
            }
            if (n==10) Screenshot.grab(mc.gameDirectory,"general.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            if (n==16) {
                if(!general.canBuy("agility",1)) throw new AssertionError("Agility not available");
                map.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_RIGHT,0,0,false));
            }
            if (n==25) Screenshot.grab(mc.gameDirectory,"agility.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            if (n==28) {
                var click=new net.minecraft.client.input.MouseButtonEvent(104,map.height-19,new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0));
                map.mouseClicked(click,false);
                map.mouseReleased(click);
            }
            if (n==45) {
                // Wait for the server acknowledgement independently of render speed.
                if (!general.getPicks().get("agility_1").getSlot().getOwned() && ++purchaseWait<=100) {
                    skillFrames--;
                    return;
                }
                if (!general.getPicks().get("agility_1").getSlot().getOwned() || !general.canBuy("agility",2) ||
                    !Boolean.TRUE.equals(general.getAccepted())) throw new AssertionError("Spend did not round-trip");
                System.out.println("FLOORCHECK General purchase and prerequisite passed");
                if (!map.mouseScrolled(split/2.0,100,0,1)) throw new AssertionError("Cannot zoom map");
            }
            if (n==53) map.mouseScrolled(split/2.0,100,0,-1);
            if (n==61 || n==94 || n==141) {
                boolean archery=n==94;
                double y=33+row*(archery ? 2.5 : 1.5);
                var click=new net.minecraft.client.input.MouseButtonEvent(split+32,y,new net.minecraft.client.input.MouseButtonInfo(org.lwjgl.sdl.SDLMouse.SDL_BUTTON_LEFT,0));
                map.mouseClicked(click,false);
                map.mouseReleased(click);
                if (!map.getFocusedTreeId().equals(archery?"archery":"sword")) throw new AssertionError("Weapon selection");
            }
            if (n==121) {
                map.onClose();
                if (!map.getFocusedTreeId().isEmpty() || mc.gui.screen()!=map) throw new AssertionError("Cannot return to General");
            }
            Screenshot.grab(mc.gameDirectory,"tracks-"+(100+n)+".png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            return;
        }
        // Let the zoom finish before capturing the weapon track.
        if (playing==247 || playing==257) {
            if (++settle<10) return;
            settle=0;
        }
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
        // The fixture owns the camera during playback. Ignore desktop mouse movement before R3.
        if (playing>=116 && playing<=127) { mc.player.setYRot(0); mc.player.setXRot(0); }
        if (playing==72 && (!Stage.INSTANCE.getCanSkip() || !Stage.INSTANCE.skip() || Stage.INSTANCE.getFilming()))
            throw new AssertionError("Optional intro cannot be skipped");
        if (playing==90) vitals(mc,4000,false);
        if (playing==145) vitals(mc,4000,false);
        if (playing==166) Screenshot.grab(mc.gameDirectory,"xp-pulse.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
        if (playing==65) Screenshot.grab(mc.gameDirectory,"intro.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
        if (playing==166) server.execute(()->{
            var player=server.getPlayerList().getPlayers().getFirst();
            player.setItemSlot(EquipmentSlot.MAINHAND,new ItemStack(Items.GOLDEN_SWORD));
            player.setItemSlot(EquipmentSlot.OFFHAND,new ItemStack(Items.APPLE));
        });
        if (playing>=167 && playing<=204) mc.gui.toastManager().clear();
        if (playing==184) mc.player.swing(net.minecraft.world.InteractionHand.MAIN_HAND,net.minecraft.world.item.component.SwingAnimation.DEFAULT,false);
        if (playing==205) server.execute(()->{
            var player=server.getPlayerList().getPlayers().getFirst();
            player.setItemSlot(EquipmentSlot.MAINHAND,ItemStack.EMPTY);
            player.setItemSlot(EquipmentSlot.OFFHAND,ItemStack.EMPTY);
        });
        if (playing>=116 && playing<=204) capture(mc,(Boolean.getBoolean("check.profile")?"layers-":"vanilla-")+playing);
        if (playing==125 || playing==202) {
            if (!Stage.INSTANCE.getStatus().equals("Revision 1")) throw new AssertionError(Stage.INSTANCE.getStatus());
            String expected=playing==125?"red":"ice";
            if (!("projectcardinal:"+expected).equals(String.valueOf(ScenePlayer.activeEffect())))
                throw new AssertionError("Expected "+expected+" at "+mc.player.position()+" got "+ScenePlayer.activeEffect());
            var applied=mc.gameRenderer.getAppliedPostEffects();
            if(applied.isEmpty() || !applied.getLast().equals(ScenePlayer.activeEffect()) ||
                Collections.frequency(applied,ScenePlayer.activeEffect())!=1) throw new AssertionError("Effect order "+applied);
            if(Boolean.getBoolean("check.profile")) {
                try {
                    var api=Class.forName("net.irisshaders.iris.api.v0.IrisApi");
                    if(!Boolean.TRUE.equals(api.getMethod("isShaderPackInUse").invoke(api.getMethod("getInstance").invoke(null))))
                        throw new AssertionError("Iris test pack inactive");
                    System.out.println("FLOORCHECK active Iris pack, final effect "+applied.getLast());
                } catch(ReflectiveOperationException e) {throw new AssertionError(e);}
            }
            boolean model=false;
            for(var e:mc.level.entitiesForRendering()) if(e instanceof net.minecraft.world.entity.Display.ItemDisplay && e.getId()<0) model=true;
            if(!model) throw new AssertionError("Missing floor model");
            Screenshot.grab(mc.gameDirectory,expected+".png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            System.out.println("FLOORCHECK "+expected+" + model at "+mc.player.position());
        }
        if (playing==126 && pad!=null) pad.lock(true);
        if (playing==131 && pad!=null) pad.lock(false);
        if (playing==132) {
            if(pad==null) TargetLock.INSTANCE.toggle(mc,false);
            if (TargetLock.INSTANCE.getTarget()==null) throw new AssertionError("No hostile target at age "+Stage.INSTANCE.getAge()+", focus="+mc.isWindowActive()+", yaw="+mc.player.getYRot()+", paused="+mc.isPaused());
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
            if (!lines.equals(List.of("sword=541+20","archery=702+10","claymore=350+60"))) throw new AssertionError(lines);
            System.out.println("FLOORCHECK one player "+lines);
            Screenshot.grab(mc.gameDirectory,"mastery.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            if (!(mc.gui.screen() instanceof SkillMap map)) throw new AssertionError("Skill map missing");
            var archer=progress.getTrees().get(1);
            if (archer.getNodes().stream().noneMatch(n->n.getUnique() && n.getId().equals("horizon_pin")) ||
                archer.getNodes().stream().filter(n->n.getUnique()).count()!=1 ||
                archer.getNodes().stream().noneMatch(n->n.getRequires().size()==2))
                throw new AssertionError("Missing branch or wrong secret");
            System.out.println("FLOORCHECK connected tree and one discovered unique");
            map.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_E,0,0,false));
        }
        if (playing==250) {
            Screenshot.grab(mc.gameDirectory,"archery.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            if (!(mc.gui.screen() instanceof SkillMap map)) throw new AssertionError("Map closed");
            map.keyPressed(new net.minecraft.client.input.KeyEvent(com.mojang.blaze3d.platform.InputConstants.KEY_E,0,0,false));
        }
        if (playing==260) {
            Screenshot.grab(mc.gameDirectory,"claymore.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            mc.gui.setScreen(null);
        }
        if (playing==261 && !Stage.INSTANCE.send("examine")) throw new AssertionError("Action not sent");
        if (playing==270) {
            if (!actionAccepted || !Stage.INSTANCE.getStatus().equals("Revision 1")) throw new AssertionError("Stage reset");
            server.execute(()->courtyard(server.getPlayerList().getPlayers().getFirst()));
            vitals(mc,3595,true);
        }
        if (playing>=271 && playing<=370) { mc.player.setYRot(0); mc.player.setXRot(0); }
        if (playing==285 && !Stage.INSTANCE.getStatus().equals("Revision 2")) { playing--; return; }
        if (playing==302 && Boolean.getBoolean("check.profile")) {
            if(mc.gameRenderer.getAppliedPostEffects().stream().anyMatch(i->i.getNamespace().equals("projectcardinal")))
                throw new AssertionError("Server shader lingered after exit");
            capture(mc,"layers-clear");
        }
        if (playing==291) vitals(mc,1850,true);
        if (playing==310) vitals(mc,420,true);
        if (playing==326) Screenshot.grab(mc.gameDirectory,"critical.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
        if (playing==329) vitals(mc,3595,true);
        if (playing>=286 && playing<360) {
            String frame="health-"+(playing-286+100)+".png";
            Screenshot.grab(mc.gameDirectory,frame,mc.gameRenderer.mainRenderTarget(),1,msg->{});
        }
        if (playing==370) {
            if (pad!=null && !pad.leftOnly) throw new AssertionError("Missing left-only resistance");
            if (pad!=null) System.out.println("FLOORCHECK server-directed L2 resistance with R2 released passed");
            if (!Stage.INSTANCE.getStatus().equals("Revision 2")) throw new AssertionError("Vitals reset the stage");
            System.out.println("FLOORCHECK courtyard and party status updates received");
            baseYaw=mc.player.getYRot();
            basePitch=mc.player.getXRot();
            KeyMapping.click(mc.options.keyInventory.getDefaultKey());
        }
    }
}
