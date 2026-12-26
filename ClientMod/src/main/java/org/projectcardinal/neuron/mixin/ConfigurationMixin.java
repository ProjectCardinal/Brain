package org.projectcardinal.neuron.mixin;

import net.minecraft.client.multiplayer.ClientConfigurationPacketListenerImpl;
import net.minecraft.network.chat.Component;
import org.projectcardinal.neuron.Gateway;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ClientConfigurationPacketListenerImpl.class)
abstract class ConfigurationMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void neuron$timeout(CallbackInfo ci) {
        ServerAccess access = (ServerAccess) this;
        if (!(access.neuron$server() instanceof Gateway server) || server.expired()) {
            access.neuron$connection().disconnect(Component.literal("ProjectCardinal link timed out."));
        }
    }

    @Inject(method = "handleConfigurationFinished", cancellable = true, at = @At(value = "INVOKE",
            target = "Lnet/minecraft/network/protocol/PacketUtils;ensureRunningOnSameThread(Lnet/minecraft/network/protocol/Packet;Lnet/minecraft/network/PacketListener;Lnet/minecraft/network/PacketProcessor;)V",
            shift = At.Shift.AFTER))
    private void neuron$requireProof(CallbackInfo ci) {
        ServerAccess access = (ServerAccess) this;
        if (!(access.neuron$server() instanceof Gateway server) || !server.verified()) {
            ci.cancel();
            access.neuron$connection().disconnect(Component.literal("Missing ProjectCardinal server proof."));
        }
    }
}
