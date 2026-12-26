package org.projectcardinal.neuron.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.TransferState;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import org.projectcardinal.neuron.Gateway;
import org.projectcardinal.neuron.LinkScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ConnectScreen.class)
abstract class ConnectMixin {
    @Inject(method = "startConnecting", at = @At("HEAD"), cancellable = true)
    private static void neuron$onlyDirectory(Screen parent, Minecraft client, ServerAddress address,
                                            ServerData data, boolean quick, TransferState transfer, CallbackInfo ci) {
        if (!(data instanceof Gateway server) || !server.matches(address)
                || quick || transfer != null || !client.allowsMultiplayer()) {
            ci.cancel();
            client.gui.setScreen(new LinkScreen());
        }
    }
}
