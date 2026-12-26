package org.projectcardinal.neuron.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen;
import net.minecraft.client.gui.screens.worldselection.SelectWorldScreen;
import org.projectcardinal.neuron.LinkScreen;
import org.projectcardinal.neuron.ServersScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

@Mixin(Gui.class)
abstract class MenuMixin {
    @ModifyVariable(method = "setScreen", at = @At("HEAD"), argsOnly = true)
    private Screen neuron$menu(Screen screen) {
        if (screen instanceof TitleScreen || screen instanceof SelectWorldScreen
                || (screen == null && Minecraft.getInstance().level == null)) return new LinkScreen();
        // Includes the destination of vanilla's first-use multiplayer warning.
        if (screen instanceof JoinMultiplayerScreen) return new ServersScreen();
        return screen;
    }
}
