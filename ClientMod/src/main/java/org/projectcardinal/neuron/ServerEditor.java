package org.projectcardinal.neuron;

import java.io.IOException;
import java.security.GeneralSecurityException;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.ConfirmScreen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.network.chat.Component;

/** Saving a server without an operator pin creates a cartridge, never a trusted connection. */
final class ServerEditor extends DeckScreen {
    private final ServersScreen parent;
    private final Directory original;
    private EditBox name, address, pin;
    private String error;

    ServerEditor(ServersScreen parent, Directory original) {
        super(original == null ? "ADD SERVER" : "EDIT SERVER");
        this.parent = parent;
        this.original = original;
    }

    private int left() { return width / 2 - 129; }
    private int top() { return height / 2 - 70; }

    @Override
    protected void init() {
        name = field(name, "Server name", original == null ? "" : original.label(), 0, 24);
        address = field(address, "Server address", original == null ? "" : original.address(), 38, 259);
        pin = field(pin, "Operator public key", original == null ? "" : original.pin(), 76, 128);
        address.setHint(Component.literal("play.example.org"));
        pin.setHint(Component.literal("Optional until you connect"));
        int x = left(), y = top() + 148;
        button("Cancel", x, y, 72, false, this::onClose);
        if (original != null) button("Remove", x + 77, y, 73, false, this::confirmRemove);
        button("Save", x + 155, y, 103, true, this::save);
    }

    @Override
    protected void setInitialFocus() {
        setInitialFocus(original != null && !original.pinned() ? pin : name);
    }

    private EditBox field(EditBox previous, String label, String initial, int offset, int length) {
        EditBox box = new EditBox(font, left(), top() + offset, 258, 19, Component.literal(label));
        box.setMaxLength(length);
        box.setValue(previous == null ? initial : previous.getValue());
        box.setResponder(value -> error = null);
        return addRenderableWidget(box);
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        if (event.isConfirmation() && getFocused() instanceof EditBox) {
            save();
            return true;
        }
        return super.keyPressed(event);
    }

    private void save() {
        try {
            Directory entry = Directory.fromForm(name.getValue(), address.getValue(), pin.getValue());
            if (original != null && original.pinned() && !original.address().equals(entry.address())
                    && original.key().equals(entry.key())) {
                error = "Address changed. Clear or replace the key.";
                return;
            }
            write(entry);
        } catch (GeneralSecurityException | IllegalArgumentException invalid) {
            error = "Enter an Ed25519 public key or leave it blank.";
        } catch (IOException invalid) {
            error = invalid.getMessage();
        }
    }

    private void confirmRemove() {
        minecraft.gui.setScreen(new ConfirmScreen(yes -> {
            if (!yes || !write(null)) minecraft.gui.setScreen(this);
        }, Component.literal("Remove " + original.label() + "?"),
                Component.literal("This removes the saved address and key from this profile.")));
    }

    private boolean write(Directory entry) {
        try {
            Directory.update(FILE, original, entry);
            parent.saved(entry);
            return true;
        } catch (GeneralSecurityException | IllegalArgumentException invalid) {
            error = "Check config/neuron-servers.txt";
        } catch (IOException failure) {
            error = failure.getMessage();
        }
        return false;
    }

    @Override public void onClose() { minecraft.gui.setScreen(parent); }

    @Override
    public void extractRenderState(GuiGraphicsExtractor g) {
        int x = left(), y = top();
        g.text(font, "Server name", x, y - 11, WHITE, false);
        g.text(font, "Server address", x, y + 27, WHITE, false);
        g.text(font, "Operator public key", x, y + 65, WHITE, false);
        g.text(font, "Only use a key from the server operator.", x, y + 101, MUTED, false);
        if (error != null) g.text(font, font.plainSubstrByWidth(error, 258), x, y + 119, ERROR, false);
        super.extractRenderState(g);
    }
}
