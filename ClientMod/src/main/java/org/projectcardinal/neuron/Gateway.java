package org.projectcardinal.neuron;

import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.resolver.ServerAddress;

public final class Gateway extends ServerData {
    final Directory entry;
    volatile Link link;

    public boolean verified() { return link != null && link.verified(); }

    public boolean expired() { return link == null || link.expired(System.nanoTime()); }

    public boolean allowsPack(String url, String hash) { return link != null && link.allowsPack(url, hash); }

    Gateway(Directory entry) {
        super(entry.label(), entry.address(), Type.OTHER);
        if (!entry.pinned()) throw new IllegalArgumentException("Missing ProjectCardinal public key");
        this.entry = entry;
        setResourcePackStatus(ServerPackStatus.PROMPT);
    }

    public boolean matches(ServerAddress address) {
        return entry.host().equalsIgnoreCase(address.getHost()) && entry.port() == address.getPort()
                && entry.address().equals(ip);
    }
}
