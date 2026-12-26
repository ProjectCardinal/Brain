package org.projectcardinal.neuron.mixin;

import net.minecraft.client.multiplayer.ClientCommonPacketListenerImpl;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.common.ClientboundResourcePackPushPacket;
import org.projectcardinal.neuron.Gateway;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ClientCommonPacketListenerImpl.class)
abstract class PackMixin {
    @Inject(method = "handleResourcePackPush", at = @At("HEAD"), cancellable = true)
    private void neuron$checkOffer(ClientboundResourcePackPushPacket offer, CallbackInfo ci) {
        ServerAccess access = (ServerAccess) this;
        if (!(access.neuron$server() instanceof Gateway server) || !server.allowsPack(offer.url(), offer.hash())) {
            ci.cancel();
            access.neuron$connection().disconnect(Component.literal("Unverified server or invalid resource pack offer."));
        }
    }

    @Inject(method = "handleTransfer", at = @At("HEAD"), cancellable = true)
    private void neuron$noRedirect(CallbackInfo ci) {
        ci.cancel();
        ((ServerAccess) this).neuron$connection().disconnect(Component.literal("Reconnect through the ProjectCardinal menu."));
    }
}
