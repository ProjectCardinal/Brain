package org.projectcardinal.neuron;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.List;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import net.minecraft.network.chat.Component;

public final class ServersScreen extends Screen {
    private static final int PER_PAGE = 4;
    private int page;
    private String notice;

    public ServersScreen() {
        super(Component.literal("ProjectCardinal Cartridges"));
    }

    @Override
    protected void init() {
        List<Directory> entries;
        try {
            entries = Directory.load(FabricLoader.getInstance().getConfigDir().resolve("neuron-servers.txt"));
            notice = entries.isEmpty() ? "No servers configured" : null;
        } catch (IOException | GeneralSecurityException | IllegalArgumentException invalid) {
            entries = List.of();
            notice = "Invalid server directory";
        }
        int cx = width / 2, y = height / 2 - 53;
        int last = Math.max(0, (entries.size() - 1) / PER_PAGE);
        page = Math.min(last, page);
        for (int i = page * PER_PAGE; i < Math.min(entries.size(), (page + 1) * PER_PAGE); i++) {
            Directory entry = entries.get(i);
            addRenderableWidget(Button.builder(Component.literal(entry.label()), button ->
                    ConnectScreen.startConnecting(this, minecraft, ServerAddress.parseString(entry.address()),
                            new Gateway(entry), false, null)).bounds(cx - 100, y, 200, 20).build())
                    .active = minecraft.allowsMultiplayer();
            y += 24;
        }
        int bottom = height / 2 + 55;
        if (last > 0) {
            addRenderableWidget(Button.builder(Component.literal("<"), b -> { page--; rebuildWidgets(); })
                    .bounds(cx - 100, bottom, 32, 20).build()).active = page > 0;
            addRenderableWidget(Button.builder(Component.literal(">"), b -> { page++; rebuildWidgets(); })
                    .bounds(cx + 68, bottom, 32, 20).build()).active = page < last;
        }
        addRenderableWidget(Button.builder(Component.translatable("gui.back"), b -> onClose())
                .bounds(cx - 64, bottom, 128, 20).build());
    }

    @Override public void onClose() { minecraft.gui.setScreen(new LinkScreen()); }

    @Override
    public void extractBackground(GuiGraphicsExtractor g) {
        g.fillGradient(0, 0, width, height, 0xff06101e, 0xff0d283b);
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor g) {
        g.centeredText(font, title, width / 2, height / 2 - 77, 0xffbafaff);
        if (notice != null) {
            g.centeredText(font, notice, width / 2, height / 2 - 13, 0xffffffff);
            g.centeredText(font, "config/neuron-servers.txt", width / 2, height / 2 + 5, 0xff80abbf);
        }
        super.extractRenderState(g);
    }
}
