package org.projectcardinal.neuron.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.quickplay.QuickPlay;
import org.projectcardinal.neuron.LinkScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(QuickPlay.class)
abstract class QuickPlayMixin {
    @Inject(method = "connect", at = @At("HEAD"), cancellable = true)
    private static void neuron$showMenu(CallbackInfo ci) {
        ci.cancel();
        Minecraft.getInstance().gui.setScreen(new LinkScreen());
    }
}
