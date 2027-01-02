package check;

import java.nio.charset.StandardCharsets;
import net.fabricmc.fabric.api.networking.v1.ServerPlayNetworking;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.server.level.ServerPlayer;
import org.projectcardinal.neuron.Studio;
import org.projectcardinal.neuron.StudioScreen;
import org.projectcardinal.neuron.SystemPanel;

/** Integrated world only. Routes the real Neuron payloads through the authenticated fixture. */
final class StudioCheck {
    private static int tick, opened, saved;
    private static volatile Throwable failure;
    private static void respond(FloorCheck check, ServerPlayer player, byte[] request) {
        try {
            var result = check.request("studio",request).getAsJsonObject();
            if (!result.get("ok").getAsBoolean()) throw new AssertionError(result);
            var ctor = Class.forName("org.projectcardinal.neuron.Studio$Response").getDeclaredConstructor(byte[].class);
            ctor.setAccessible(true);
            ServerPlayNetworking.send(player,(CustomPacketPayload)ctor.newInstance(result.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (Throwable error) { failure=error; }
    }

    @SuppressWarnings("unchecked")
    static void register(FloorCheck check) {
        try {
            var key = Studio.class.getDeclaredField("REQUEST");
            key.setAccessible(true);
            var type = (CustomPacketPayload.Type<CustomPacketPayload>)key.get(null);
            ServerPlayNetworking.registerGlobalReceiver(type,(packet,ctx) -> {
                try {
                    var bytes = packet.getClass().getDeclaredMethod("getBytes");
                    bytes.setAccessible(true);
                    respond(check,ctx.player(),(byte[])bytes.invoke(packet));
                } catch (ReflectiveOperationException e) { failure=e; }
            });
        } catch (ReflectiveOperationException e) { throw new AssertionError(e); }
    }

    static boolean step(Minecraft mc, FloorCheck check) {
        if (!mc.hasSingleplayerServer()) throw new AssertionError("Requires integrated test world");
        if (failure!=null) throw new AssertionError(failure);
        if (++tick>500) throw new AssertionError("Studio offer or save timed out");
        if (tick==1) {
            var server=mc.getSingleplayerServer();
            server.execute(() -> respond(check,server.getPlayerList().getPlayers().getFirst(),
                "{\"v\":1,\"op\":\"open\"}".getBytes(StandardCharsets.UTF_8)));
        }
        if (opened==0 && Studio.INSTANCE.available(mc)) {
            mc.gui.setScreen(new StudioScreen(new SystemPanel("system")));
            opened=tick;
        }
        if (opened==0 || !(mc.gui.screen() instanceof StudioScreen screen)) return false;
        if (tick-opened==15) {
            var boxes=screen.children().stream().filter(EditBox.class::isInstance).map(EditBox.class::cast).toList();
            boxes.get(0).setValue("Rimeglass Blade");
            boxes.get(1).setValue("rimeglass_blade");
            boxes.get(2).setValue("diamond_sword");
            boxes.get(3).setValue("17");
            screen.children().stream().filter(Button.class::isInstance).map(Button.class::cast)
                .filter(b -> b.active && b.getMessage().getString().equals("Create")).findFirst().orElseThrow().onPress(null);
        }
        if (saved==0 && Studio.INSTANCE.getEntries().stream().anyMatch(e ->
            e.getId().equals("rimeglass_blade") && e.getRevision()==1)) saved=tick;
        if (saved==0) return false;
        if (tick-saved==15) {
            Screenshot.grab(mc.gameDirectory,"studio.png",mc.gameRenderer.mainRenderTarget(),1,msg->{});
            System.out.println("FLOORCHECK Studio saved rimeglass_blade revision 1 via Brain");
        }
        return tick-saved>=42;
    }
}
