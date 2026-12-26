package org.projectcardinal.neuron;

import java.nio.file.Path;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

abstract class DeckScreen extends Screen {
    static final Path FILE = FabricLoader.getInstance().getConfigDir().resolve("neuron-servers.txt");
    static final int WHITE = 0xffe5fcff, CYAN = 0xff68f3ff, MUTED = 0xff8eaec6, ERROR = 0xffffb194;

    DeckScreen(String title) {
        super(Component.literal(title));
    }

    Button button(String label, int x, int y, int w, boolean primary, Runnable action) {
        return addRenderableWidget(new Button(x, y, w, 20, Component.literal(label),
                ignored -> action.run(), text -> text.get()) {
            @Override
            protected void extractContents(GuiGraphicsExtractor g) {
                boolean hot = active && (isHovered() || isFocused());
                int bg = !active ? 0xff132335 : hot ? WHITE : primary ? CYAN : 0xff112b40;
                int ink = !active ? MUTED : hot || primary ? 0xff061421 : WHITE;
                g.fill(x, y, x + w, y + 20, bg);
                g.outline(x, y, w, 20, hot || primary ? WHITE : 0xff33526c);
                g.text(font, getMessage(), x + (w - font.width(getMessage())) / 2, y + 6, ink, false);
            }
        });
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor g) {
        g.fillGradient(0, 0, width, height, 0xff050d19, 0xff0e2237);
        g.fill(15, 28, width - 15, 29, 0xff22425b);
        for (int i = 0; i < 3; i++) g.fill(16 + 4*i, 12, 18 + 4*i, 20, CYAN);
        g.text(font, title, 33, 12, WHITE, false);
    }
}
