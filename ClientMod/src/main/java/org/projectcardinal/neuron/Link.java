package org.projectcardinal.neuron;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** One handshake per configuration phase, including backend reconfiguration. */
final class Link {
    static final long TIMEOUT = TimeUnit.SECONDS.toNanos(15);
    private static final SecureRandom RANDOM = new SecureRandom();
    private final long started = System.nanoTime();
    private final PublicKey key;
    private final UUID player;
    private byte[] challenge;
    private volatile boolean verified;

    Link(PublicKey key, UUID player) {
        this.key = key;
        this.player = player;
    }

    boolean expired(long now) {
        return !verified && now - started >= TIMEOUT;
    }

    boolean verified() {
        return verified;
    }

    synchronized byte[] begin() {
        if (challenge != null || verified || expired(System.nanoTime())) {
            throw new IllegalStateException("Unexpected link request");
        }
        challenge = new byte[32];
        RANDOM.nextBytes(challenge);
        return challenge.clone();
    }

    synchronized boolean accept(byte[] proof) {
        if (challenge == null || verified || expired(System.nanoTime())) return false;
        String message = "projectcardinal:link/v1/26.4/" + player + "/" + HexFormat.of().formatHex(challenge);
        try {
            Signature verifier = Signature.getInstance("Ed25519");
            verifier.initVerify(key);
            verifier.update(message.getBytes(StandardCharsets.US_ASCII));
            verified = verifier.verify(proof);
            return verified;
        } catch (GeneralSecurityException invalid) {
            return false;
        }
    }

    boolean allowsPack(String url, String hash) {
        if (!verified || !hash.matches("[0-9a-f]{40}")) return false;
        try {
            URI uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && uri.getRawUserInfo() == null && uri.getFragment() == null;
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }
}
