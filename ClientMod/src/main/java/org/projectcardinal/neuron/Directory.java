package org.projectcardinal.neuron;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;

record Directory(String label, String host, int port, PublicKey key) {
    String address() {
        return host + ":" + port;
    }

    static List<Directory> load(Path file) throws IOException, GeneralSecurityException {
        if (Files.notExists(file)) return List.of();
        if (Files.size(file) > 16384) throw new IOException("Directory too large");
        List<Directory> entries = new ArrayList<>();
        Set<String> addresses = new HashSet<>();
        for (String line : Files.readAllLines(file)) {
            if (line.isBlank() || line.stripLeading().startsWith("#")) continue;
            String[] fields = line.split("\\|", -1);
            if (fields.length != 3 || !fields[0].matches("[a-zA-Z0-9 ._-]{1,24}") || fields[0].isBlank()
                    || !fields[1].matches("[A-Za-z0-9.-]{1,253}:[1-9][0-9]{0,4}")) {
                throw new IOException("Invalid server entry");
            }
            String[] address = fields[1].split(":");
            String host = address[0].toLowerCase(Locale.ROOT);
            int port = Integer.parseInt(address[1]);
            for (String part : host.split("\\.", -1)) {
                if (part.isEmpty() || part.length() > 63 || part.startsWith("-") || part.endsWith("-")) {
                    throw new IOException("Invalid host");
                }
            }
            if (port > 65535 || !addresses.add(host + ":" + port)) throw new IOException("Invalid endpoint");
            PublicKey key = KeyFactory.getInstance("Ed25519")
                    .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(fields[2])));
            entries.add(new Directory(fields[0], host, port, key));
        }
        return List.copyOf(entries);
    }
}
