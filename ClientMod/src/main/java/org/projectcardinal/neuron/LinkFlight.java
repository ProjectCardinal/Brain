package org.projectcardinal.neuron;

import java.util.Random;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.GuiPipeline;
import net.minecraft.resources.Identifier;

/** Camera flight and simulated sense checks, timed in seconds. */
final class LinkFlight {
    private static final String[] SENSES = {"TOUCH", "SIGHT", "HEARING", "SMELL", "TASTE"};
    private static final double FIRST_OK = 4.55;
    private static final double STEP = .35;
    private static final double LAST_OK = FIRST_OK + (SENSES.length - 1) * STEP;
    static final double COMPASS_START = LAST_OK + .65;
    static final double DURATION = COMPASS_START + 1;
    private static final Identifier HALO = texture("halo");
    private static final Identifier ORBIT = texture("orbit");
    private static final Identifier BEAM = texture("beam");
    private static final int[] COLORS = {0x00b9ff, 0x1cf6ff, 0x00e6f2, 0x4afcfa, 0xb2ffff, 0x108ceb};
    private static final Ray[] RAYS = rays();

    private record Ray(float angle, double phase, double radius, double length, double width, int color) {}

    private static Ray[] rays() {
        Random random = new Random(264);
        Ray[] rays = new Ray[240];
        for (int i = 0; i < rays.length; i++) {
            double width = i < 100 ? .022 : .12 + random.nextDouble() * .48;
            rays[i] = new Ray((float) (i * 2.399963), random.nextDouble(),
                    .034 + random.nextDouble() * .085, .09 + random.nextDouble() * .28,
                    width, COLORS[random.nextInt(COLORS.length)]);
        }
        return rays;
    }

    private static Identifier texture(String name) {
        return Identifier.fromNamespaceAndPath("neuron", "textures/gui/" + name + ".png");
    }

    static double smooth(double start, double end, double time) {
        double t = Math.clamp((time - start) / (end - start), 0, 1);
        return t * t * (3 - 2 * t);
    }

    private static int tint(int rgb, double alpha) {
        return (int) (255 * Math.clamp(alpha, 0, 1)) << 24 | rgb;
    }

    // The three textures are just opacity masks. All motion and projection happen here.
    private static void sprite(GuiGraphicsExtractor g, Identifier id, double w, double h, int color) {
        if ((color >>> 24) == 0 || w <= 0 || h <= 0) return;
        g.pose().pushMatrix().scale((float) (w / 128), (float) (h / 128));
        g.blit(GuiPipeline.TEXTURED, id, -64, -64, 0, 0, 128, 128, 128, 128, color);
        g.pose().popMatrix();
    }

    static void draw(GuiGraphicsExtractor g, Font font, int width, int height, double time) {
        double launch = smooth(.65, 1.42, time);
        double flight = launch * (1 - smooth(3.02, 3.66, time));
        double pulse = smooth(2.65, 3.27, time) * (1 - smooth(3.27, 3.92, time));
        double drift = Math.sin(Math.PI * smooth(1, 3.3, time));
        float x = (float) (width * (.5 + .058 * drift * Math.sin(time * 2.6)));
        float y = (float) (height * (.5 + .043 * drift * Math.cos(time * 3.2)));
        g.pose().pushMatrix().translate(x, y);
        if (flight > 0) {
            sprite(g, HALO, width * 1.55, height * 1.9, tint(0x0083af, .68 * flight));
            tunnel(g, width, height, time, flight);
            sprite(g, HALO, height * .84, height * .84, tint(0x00eeff, flight));
            sprite(g, HALO, height * .32, height * .32, tint(0xf3ffff, flight));
            sprite(g, HALO, width * .96, height * .027, tint(0xd3ffff, .9 * flight));
        }
        if (launch < 1) ignition(g, font, height, time, launch);
        if (pulse > 0) {
            double size = height * (.18 + 3.6 * pulse * pulse);
            sprite(g, HALO, size, size, tint(0x67faff, pulse));
            sprite(g, HALO, size * .6, size * .6, tint(0xe3ffff, pulse));
        }
        if (time > 3.5 && time < COMPASS_START + .24) {
            senses(g, font, width, height, time);
        }
        g.pose().popMatrix();
    }

    private static void senses(GuiGraphicsExtractor g, Font font, int width, int height, double time) {
        // Keep all five indicators in frame even at the minimum GUI size.
        float scale = Math.min(width / 410f, height / 205f);
        double collapse = smooth(COMPASS_START - .2, COMPASS_START + .24, time);
        double spread = smooth(3.5, 3.96, time) * (1 - collapse);
        g.pose().pushMatrix().scale(scale);
        sprite(g, HALO, 480, 152, tint(0x006e98, .48 * spread));
        for (int i = 0; i < SENSES.length; i++) {
            double age = time - (FIRST_OK + STEP * i);
            double reveal = smooth(3.55, 3.93, time) * (1 - collapse);
            float x = (float) ((i - 2) * 78 * spread);
            g.pose().pushMatrix().translate(x, 0);
            indicator(g, font, SENSES[i], age, reveal);
            g.pose().popMatrix();
        }
        g.pose().popMatrix();
    }

    private static void indicator(GuiGraphicsExtractor g, Font font, String sense, double age, double reveal) {
        // A sweep lights the rim, then the confirmation replaces the label in place.
        double scan = smooth(-.42, 0, age);
        double echo = smooth(0, .38, age);
        boolean ok = age >= 0;
        double glow = ok ? .58 + .42 * (1 - echo) : .23 + .25 * scan;
        sprite(g, HALO, 92, 92, tint(ok ? 0x00defc : 0x0086be, glow * reveal));
        sprite(g, ORBIT, 68, 68, tint(ok ? 0x85ffff : 0x1eb8e1, reveal));
        if (ok && echo < 1) {
            double size = 68 + 30 * echo;
            sprite(g, ORBIT, size, size, tint(0x8fffff, reveal * (1 - echo)));
        }
        for (int tick = 0; tick < 32; tick++) {
            boolean lit = tick < scan * 32;
            g.pose().pushMatrix().rotate((float) (tick * Math.PI / 16));
            g.fill(-1, -35, 1, -32, tint(lit ? 0x74ffff : 0x205575, reveal));
            g.pose().popMatrix();
        }
        String label = ok ? "OK" : sense;
        float size = ok ? 1.65f + .25f * (float) (1 - echo) : 1;
        double fade = smooth(.68, 1, reveal) * (ok ? 1 : 1 - smooth(-.09, 0, age));
        if (fade > 0) {
            g.pose().pushMatrix().scale(size);
            g.text(font, label, -font.width(label) / 2, -4, tint(ok ? 0xeaffff : 0xb9ecff, fade), false);
            g.pose().popMatrix();
        }
    }

    private static void ignition(GuiGraphicsExtractor g, Font font, int height, double time, double launch) {
        double intensity = 1 - launch;
        double diameter = height * (.64 + launch * 1.7 - .14 * smooth(0, .68, time));
        sprite(g, HALO, diameter * 1.6, diameter * 1.6, tint(0x008ab8, intensity * .56));
        sprite(g, ORBIT, diameter, diameter, tint(0x36f9ff, intensity));
        sprite(g, ORBIT, diameter * 1.18, diameter * 1.18, tint(0x009edd, intensity * .55));
        for (int i = 0; i < 60; i++) {
            g.pose().pushMatrix().rotate((float) (i * Math.PI / 30 + time * .35 + launch))
                    .translate(0, (float) (diameter * .49));
            g.fill(0, 0, 1, i % 5 == 0 ? 5 : 2, tint(0x9dffff, intensity * (i % 5 == 0 ? 1 : .5)));
            g.pose().popMatrix();
        }
        double alpha = 1 - smooth(.72, 1.07, time);
        float scale = (float) (1.8 + .2 * smooth(0, .62, time) + launch * 1.7);
        if (alpha > 0) {
            g.pose().pushMatrix().scale(scale);
            String title = "LINK START";
            g.text(font, title, -font.width(title) / 2, -4, tint(0xc6ffff, alpha), false);
            g.pose().popMatrix();
        }
    }

    private static void tunnel(GuiGraphicsExtractor g, int width, int height, double time, double opacity) {
        double speed = time - .65;
        double travel = .28 * speed + .31 * speed * speed;
        double limit = Math.hypot(width, height) * .65;
        g.pose().pushMatrix().rotate((float) (speed * .27));
        for (Ray ray : RAYS) {
            double phase = (ray.phase + travel) % 1;
            double z = 1 - 1.4 * phase;
            // Project both ends independently. Clip the tail once it passes the camera.
            if (z + ray.length <= 0) continue;
            double radius = height * ray.radius;
            double tail = radius / (z + ray.length);
            if (tail > limit) continue;
            double head = z <= 0 ? limit * 1.7 : Math.min(limit * 1.7, radius / z);
            double brightness = opacity * smooth(0, .58, phase);
            double thickness = Math.max(1.8, ray.width * Math.min(head, 2.5 * tail));
            g.pose().pushMatrix().rotate(ray.angle).translate(0, (float) ((head + tail) * .5));
            sprite(g, BEAM, thickness, head - tail, tint(ray.color, brightness));
            g.pose().popMatrix();
        }
        for (int i = 0; i < 3; i++) {
            double phase = (travel * .65 + i / 3.0) % 1;
            double d = height * .2 / (1.05 - phase);
            sprite(g, ORBIT, d, d, tint(0x5bffff, .56 * opacity * smooth(0, .4, phase)));
        }
        g.pose().popMatrix();
    }
}
