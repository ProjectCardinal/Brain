package org.projectcardinal.bridge;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;

/** Velocity's BungeeCord-compatible Connect message. No credentials go on this channel. */
final class ProxySwitch {
    static byte[] encode(String target) {
        if (!"main".equals(target) && !"dungeon".equals(target))
            throw new IllegalArgumentException("Unknown game node");
        var bytes = new ByteArrayOutputStream();
        try (var out = new DataOutputStream(bytes)) {
            out.writeUTF("Connect");
            out.writeUTF(target);
        } catch (IOException impossible) {
            throw new AssertionError(impossible);
        }
        return bytes.toByteArray();
    }
}
