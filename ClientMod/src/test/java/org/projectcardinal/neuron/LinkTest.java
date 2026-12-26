package org.projectcardinal.neuron;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.*;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class LinkTest {
    private static final String PACK = "https://cdn.example.org/pack.zip";
    private static final String HASH = "ab".repeat(20);
    private final KeyPair keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    private final UUID player = UUID.randomUUID();
    private final Link link = new Link(keys.getPublic(), player);

    LinkTest() throws GeneralSecurityException {}

    private byte[] sign(UUID uuid, byte[] challenge) throws GeneralSecurityException {
        Signature signer = Signature.getInstance("Ed25519");
        signer.initSign(keys.getPrivate());
        String text = "projectcardinal:link/v1/26.4/" + uuid + "/" + HexFormat.of().formatHex(challenge);
        signer.update(text.getBytes(StandardCharsets.US_ASCII));
        return signer.sign();
    }

    @Test void requiresFreshProofAndRejectsReplays() throws Exception {
        assertFalse(link.accept(new byte[64]));
        byte[] challenge = link.begin();
        assertEquals(32, challenge.length);
        assertThrows(IllegalStateException.class, link::begin);
        byte[] proof = sign(player, challenge);
        assertTrue(link.accept(proof));
        assertFalse(link.accept(proof));
        Link next = new Link(keys.getPublic(), player);
        next.begin();
        assertFalse(next.accept(proof));
        assertFalse(next.verified());
        assertTrue(next.expired(System.nanoTime() + Link.TIMEOUT));
    }

    @Test void rejectsWrongKeyWrongPlayerAndTruncatedProof() throws Exception {
        Link other = new Link(KeyPairGenerator.getInstance("Ed25519").generateKeyPair().getPublic(), player);
        assertFalse(other.accept(sign(player, other.begin())));
        assertFalse(link.accept(sign(UUID.randomUUID(), link.begin())));
        assertFalse(link.accept(new byte[5]));
        assertFalse(link.verified());
    }

    @Test void gatesResourcePackOffers() throws Exception {
        assertFalse(link.allowsPack(PACK, HASH));
        assertTrue(link.accept(sign(player, link.begin())));
        assertTrue(link.allowsPack(PACK, HASH));
        assertFalse(link.allowsPack(PACK, ""));
        assertFalse(link.allowsPack(PACK, "g".repeat(40)));
        for (String bad : new String[]{"http://example.org", "file:///test", "https://user@example.org", "bad url"}) {
            assertFalse(link.allowsPack(bad, HASH));
        }
    }

    @Test void validatesEntireDirectory(@TempDir Path temp) throws Exception {
        Path file = temp.resolve("servers");
        assertTrue(Directory.load(file).isEmpty());
        String pin = Base64.getEncoder().encodeToString(keys.getPublic().getEncoded());
        String row = "Local|LOCALHOST:25565|" + pin;
        Files.writeString(file, "# Node\n" + row);
        assertEquals(new Directory("Local", "localhost", 25565, keys.getPublic()), Directory.load(file).getFirst());
        for (String bad : new String[]{row, "B|example.org:65536|" + pin, "C|bad/url:123|" + pin}) {
            Files.writeString(file, row + "\n" + bad);
            assertThrows(IOException.class, () -> Directory.load(file));
        }
        Files.writeString(file, "Bad|localhost:25565|AAAA");
        assertThrows(GeneralSecurityException.class, () -> Directory.load(file));
    }
}
