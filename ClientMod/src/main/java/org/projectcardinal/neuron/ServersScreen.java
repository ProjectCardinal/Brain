package org.projectcardinal.neuron;

import com.mojang.blaze3d.platform.InputConstants;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import net.minecraft.network.chat.Component;

public final class ServersScreen extends DeckScreen {
    private List<Directory> entries = List.of();
    private Button previous, next, open;
    private int selected;
    private String selectAddress;
    private String error;
    private double from;
    private long slideStart;
    private final long start = System.nanoTime();

    public ServersScreen() {
        super("CARTRIDGES");
    }

    @Override
    protected void init() {
        try {
            entries = Directory.load(FILE);
            error = null;
        } catch (IOException | GeneralSecurityException | IllegalArgumentException invalid) {
            entries = List.of();
            error = "Check config/neuron-servers.txt";
        }
        for (int i = 0; i < entries.size(); i++) {
            if (entries.get(i).address().equals(selectAddress)) selected = i;
        }
        selectAddress = null;
        selected = Math.clamp(selected, 0, Math.max(0, entries.size() - 1));
        slideStart = 0;
        int cx = width / 2, y = height - 36;
        if (entries.isEmpty()) {
            button("Back", cx - 98, y, 66, false, this::onClose);
            open = button("+ Add Server", cx - 27, y, 125, true, () -> edit(null));
            open.active = error == null;
            return;
        }

        int offset = Math.round(spacing() * .54f);
        previous = button("<", cx - offset - 10, (int) centerY() - 10, 20, false, () -> move(-1));
        next = button(">", cx + offset - 10, (int) centerY() - 10, 20, false, () -> move(1));
        button("Back", cx - 145, y, 48, false, this::onClose);
        button("Edit", cx - 93, y, 47, false, () -> edit(current()));
        open = button("Connect", cx - 42, y, 92, true, this::activate);
        button("+ Add Server", cx + 54, y, 91, false, () -> edit(null));
        updateControls();
    }

    @Override
    protected void setInitialFocus() {
        if (open.active) setInitialFocus(open);
        else super.setInitialFocus();
    }

    private Directory current() {
        return entries.get(selected);
    }

    private void updateControls() {
        previous.active = selected > 0;
        next.active = selected + 1 < entries.size();
        open.setMessage(Component.literal(current().pinned() ? "Connect" : "Set key"));
        open.active = minecraft.allowsMultiplayer();
        scheduleNarration();
    }

    @Override
    public Component getNarrationMessage() {
        if (entries.isEmpty()) return title;
        return Component.literal("Cartridges. " + current().label() + ", " + (selected + 1) + " of " + entries.size());
    }

    private void edit(Directory entry) {
        minecraft.gui.setScreen(new ServerEditor(this, entry));
    }

    void saved(Directory entry) {
        selectAddress = entry == null ? null : entry.address();
        minecraft.gui.setScreen(this);
    }

    private void activate() {
        if (!minecraft.allowsMultiplayer() || error != null) return;
        if (entries.isEmpty()) {
            edit(null);
        } else if (!current().pinned()) {
            edit(current());
        } else {
            ConnectScreen.startConnecting(this, minecraft, ServerAddress.parseString(current().address()),
                    new Gateway(current()), false, null);
        }
    }

    private double position() {
        if (slideStart == 0 || minecraft.options.screenEffectScale().get() == 0) return selected;
        double t = LinkFlight.smooth(0, .32, (System.nanoTime() - slideStart) / 1e9);
        return from + (selected - from) * t;
    }

    private void move(int step) {
        int target = selected + step;
        if (target < 0 || target >= entries.size()) return;
        from = position();
        slideStart = System.nanoTime();
        selected = target;
        updateControls();
    }

    @Override public void onClose() { minecraft.gui.setScreen(new LinkScreen()); }

    @Override
    public boolean keyPressed(KeyEvent event) {
        boolean left = event.isLeft() || event.input() == InputConstants.KEY_A || event.input() == InputConstants.KEY_NUMPAD4;
        boolean right = event.isRight() || event.input() == InputConstants.KEY_D || event.input() == InputConstants.KEY_NUMPAD6;
        if (left || right) {
            move(left ? -1 : 1);
            setInitialFocus();
            return true;
        }
        if (event.isConfirmation() && getFocused() == null) {
            activate();
            return true;
        }
        return super.keyPressed(event);
    }

    @Override
    public boolean mouseScrolled(double x, double y, double horizontal, double vertical) {
        double delta = Math.abs(horizontal) > Math.abs(vertical) ? horizontal : vertical;
        if (delta != 0) move(delta > 0 ? -1 : 1);
        return true;
    }

    private float spacing() { return Math.min(width * .33f, height * .65f); }
    private float centerY() { return (height - 54) * .5f; }
    private float size() { return Math.min((height - 119) / 114f, width / 338f); }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        if (super.mouseClicked(event, doubleClick)) return true;
        if (event.isLeftMouse() && Math.abs(event.y() - centerY()) < 48 * size()) {
            double pos = position();
            double hit = pos + (event.x() - width * .5) / spacing();
            int slot = (int) Math.round(hit);
            if (Math.abs(hit - slot) < .44 && slot >= 0 && slot < Math.max(1, entries.size())) {
                if (slot != selected) move(slot - selected);
                else if (Math.abs(pos - selected) < .01 && !doubleClick) activate();
                return true;
            }
        }
        return false;
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor g) {
        int cx = width / 2;
        boolean animate = minecraft.options.screenEffectScale().get() != 0;
        double time = animate ? (System.nanoTime() - start) / 1e9 : 0;
        double position = position();
        double angle = time * .57;
        double yaw = -.55 + angle - .22 * Math.sin(2 * angle);
        for (int i = 0; i < Math.max(1, entries.size()); i++) {
            float dx = (float) (i - position);
            if (Math.abs(dx) > 1.55) continue;
            float focus = 1 - Math.min(1, Math.abs(dx));
            float x = cx + dx * spacing();
            float scale = size() * (.65f + .35f * focus);
            double rotation = animate || dx == 0 ? yaw - dx * .78 : -dx * .62;
            Cartridge.draw(g, x, centerY(), scale, rotation, i, focus);
            if (Math.abs(dx) >= .95 && !entries.isEmpty()) {
                String name = font.plainSubstrByWidth(entries.get(i).label(), (int) (spacing() * .76));
                g.centeredText(font, name, Math.round(x), Math.round(centerY() + scale * 67), MUTED);
            }
        }
        if (entries.isEmpty()) {
            g.centeredText(font, error == null ? "Add your first server" : error, cx, height - 64,
                    error == null ? WHITE : ERROR);
        } else {
            String count = (selected + 1) + " / " + entries.size();
            g.text(font, count, width - 16 - font.width(count), 12, CYAN, false);
            g.centeredText(font, current().label(), cx, height - 69, WHITE);
            g.centeredText(font, font.plainSubstrByWidth(current().address(), width - 40), cx, height - 51, MUTED);
        }
        super.extractRenderState(g);
    }
}
