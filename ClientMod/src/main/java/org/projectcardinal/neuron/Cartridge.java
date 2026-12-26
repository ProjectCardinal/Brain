package org.projectcardinal.neuron;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.GuiPipeline;
import net.minecraft.resources.Identifier;
import org.joml.Matrix3x2f;

/** Orthographic projection of a double-sided cartridge, rotating about its vertical axis. */
final class Cartridge {
    private static final Identifier HALO = Identifier.fromNamespaceAndPath("neuron", "textures/gui/halo.png");
    private static final Identifier ORBIT = Identifier.fromNamespaceAndPath("neuron", "textures/gui/orbit.png");
    private static final int[] ACCENTS = {0xff4aeaf3, 0xffbf98ff, 0xffffae57, 0xff7ff0ac, 0xffff7d98};
    private static final String[] PCO = {
            "11110 01111 01110",
            "10001 10000 10001",
            "10001 10000 10001",
            "11110 10000 10001",
            "10000 10000 10001",
            "10000 10000 10001",
            "10000 01111 01110"
    };
    private static final float TILT = .39f;
    private static final float DOWN = (float) Math.sqrt(1 - TILT * TILT);

    static void draw(GuiGraphicsExtractor g, float x, float y, float scale, double yaw, int index, float focus) {
        int accent = ACCENTS[index % ACCENTS.length];
        g.pose().pushMatrix().translate(x, y).scale(scale);
        light(g, HALO, 0, 0, 188, 160, accent, .08f + .16f * focus);
        light(g, HALO, 0, 54, 148, 26, accent, .24f + .26f * focus);
        light(g, ORBIT, 0, 54, 120, 18, accent, .25f + .57f * focus);

        // Project local X, Y and Z onto the GUI. Draw just the three camera-facing planes.
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float front = Math.copySign(1, c), side = Math.copySign(1, -s);
        if (Math.abs(s) > .001) {
            g.pose().pushMatrix().mul(new Matrix3x2f(-side * s, -side * c * TILT, 0, DOWN,
                    44 * side * c, -44 * side * s * TILT)).translate(-8, -45);
            edge(g, accent);
            g.pose().popMatrix();
        }
        g.pose().pushMatrix().mul(new Matrix3x2f(c, -s * TILT, s, c * TILT, 0, -45 * DOWN))
                .translate(-44, -8);
        top(g, accent);
        g.pose().popMatrix();
        if (Math.abs(c) > .001) {
            g.pose().pushMatrix().mul(new Matrix3x2f(front * c, -front * s * TILT, 0, DOWN,
                    8 * front * s, 8 * front * c * TILT)).translate(-44, -45);
            face(g, accent, c < 0);
            int shade = (int) (92 * (1 - focus) + 65 * (1 - Math.abs(c)));
            g.fill(0, 0, 88, 90, (shade << 24) | 0x030c1a);
            g.pose().popMatrix();
        }
        g.pose().popMatrix();
    }

    private static void light(GuiGraphicsExtractor g, Identifier id, int x, int y, int w, int h, int rgb, float opacity) {
        int tint = (rgb & 0xffffff) | ((int) (opacity * 255) << 24);
        g.blit(GuiPipeline.TEXTURED, id, x - w / 2, y - h / 2, 0, 0, w, h, w, h, tint);
    }

    private static void top(GuiGraphicsExtractor g, int accent) {
        g.fill(0, 0, 88, 16, 0xff667f91);
        g.fill(1, 1, 87, 15, 0xff45576a);
        g.fill(0, 7, 88, 9, 0xff19293c);
        g.fill(20, 3, 68, 13, 0xff172536);
        g.fill(22, 5, 66, 11, accent);
        for (int i = 3; i < 17; i += 4) {
            g.fill(i, 2, i + 2, 14, 0xff243245);
            g.fill(86 - i, 2, 88 - i, 14, 0xff243245);
        }
    }

    private static void edge(GuiGraphicsExtractor g, int accent) {
        g.fill(0, 0, 16, 90, 0xff273849);
        g.fill(2, 1, 14, 89, 0xff1c293a);
        g.fill(7, 0, 9, 90, 0xff0a1221);
        g.fill(3, 12, 13, 15, accent);
        for (int y = 48; y < 81; y += 4) {
            g.fill(2, y, 14, y + 2, 0xff0b1421);
            g.fill(2, y + 2, 14, y + 3, 0xff45576a);
        }
    }

    private static void face(GuiGraphicsExtractor g, int accent, boolean reverse) {
        g.fill(0, 0, 88, 90, 0xff101928);
        g.fill(0, 0, 87, 88, 0xff657c8e);
        g.fill(2, 2, 86, 87, 0xff304156);
        g.fill(4, 3, 84, 85, 0xff263648);
        for (int y = 5; y < 15; y += 3) {
            g.fill(4, y, 84, y + 2, 0xff111e30);
            g.fill(4, y + 2, 84, y + 3, 0xff526579);
        }
        g.fill(28, 3, 60, 17, 0xff263648);
        for (int i = 0; i < 4; i++) g.fill(37 + 2*i, 7 + 2*i, 51 - 2*i, 9 + 2*i, accent);
        g.fill(7, 18, 81, 74, 0xff526579);
        g.fill(7, 17, 81, 73, 0xff0a1426);
        g.fillGradient(10, 20, 78, 70, 0xff101a36, accent);
        // Stepped horizon and foil stripes behind the raised pixel lettering.
        for (int i = 0; i < 34; i++) {
            int y = 61 - Math.max(0, Math.max(11 - Math.abs(i - 6) * 2, 14 - Math.abs(i - 26) * 2));
            g.fill(10 + 2*i, y, 12 + 2*i, 70, 0xff122139);
        }
        g.fill(10, 63, 78, 64, accent);
        g.fill(10, 66, 78, 67, accent);
        if (reverse) {
            g.fill(19, 52, 69, 66, 0xffe8eff5);
            for (int i = 21; i < 66; i += 3) g.fill(i, 54, i + 1 + (i % 5) % 2, 64, 0xff122139);
        }
        for (int row = 0; row < PCO.length; row++) {
            for (int col = 0; col < PCO[row].length(); col++) {
                if (PCO[row].charAt(col) != '1') continue;
                int x = 19 + col * 3, y = 27 + row * 3;
                g.fill(x, y + 2, x + 4, y + 5, 0xff071527);
                g.fill(x, y, x + 3, y + 3, 0xfff2ffff);
            }
        }
        for (int x = 5; x <= 77; x += 72) {
            g.fill(x, 78, x + 6, 84, 0xff102032);
            g.fill(x + 1, 79, x + 5, 83, 0xff889bab);
            g.fill(x + 1, 80, x + 5, 81, 0xff1c2634);
        }
        g.fill(15, 77, 73, 90, 0xff0a1120);
        for (int x = 18; x < 72; x += 5) {
            g.fill(x, 80, x + 3, 89, 0xffb77b32);
            g.fill(x, 81, x + 3, 86, 0xffffd87d);
        }
    }
}
