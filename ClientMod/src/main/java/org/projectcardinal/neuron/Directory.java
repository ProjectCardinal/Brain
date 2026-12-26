package org.projectcardinal.neuron;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;

record Directory(String label, String host, int port, PublicKey key) {
    private static final int MAX_BYTES = 16384;

    String address() {
        return host + ":" + port;
    }

    boolean pinned() {
        return key != null;
    }

    String pin() {
        return pinned() ? Base64.getEncoder().encodeToString(key.getEncoded()) : "";
    }

    static Directory fromForm(String label, String endpoint, String pin) throws IOException, GeneralSecurityException {
        endpoint = endpoint.strip();
        if (!endpoint.contains(":")) endpoint += ":25565";
        return parse(label.strip(), endpoint, pin.strip());
    }

    private static Directory parse(String label, String endpoint, String pin) throws IOException, GeneralSecurityException {
        if (!label.matches("[a-zA-Z0-9 ._-]{1,24}") || label.isBlank()) {
            throw new IOException("Use 1-24 letters, numbers, spaces, dots, - or _.");
        }
        if (!endpoint.matches("[A-Za-z0-9.-]{1,253}:[1-9][0-9]{0,4}")) {
            throw new IOException("Use a hostname or IPv4 address and optional port.");
        }
        String[] address = endpoint.split(":");
        String host = address[0].toLowerCase(Locale.ROOT);
        int port = Integer.parseInt(address[1]);
        for (String part : host.split("\\.", -1)) {
            if (part.isEmpty() || part.length() > 63 || part.startsWith("-") || part.endsWith("-")) {
                throw new IOException("Invalid host");
            }
        }
        if (port > 65535) throw new IOException("Port must be between 1 and 65535.");
        PublicKey key = pin.isEmpty() ? null : KeyFactory.getInstance("Ed25519")
                .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(pin)));
        return new Directory(label, host, port, key);
    }

    static List<Directory> load(Path file) throws IOException, GeneralSecurityException {
        return read(file, new ArrayList<>());
    }

    private static List<Directory> read(Path file, List<String> lines) throws IOException, GeneralSecurityException {
        if (Files.notExists(file)) return List.of();
        if (Files.size(file) > MAX_BYTES) throw new IOException("Directory too large");
        lines.addAll(Files.readAllLines(file));
        List<Directory> entries = new ArrayList<>();
        Set<String> addresses = new HashSet<>();
        for (String line : lines) {
            if (line.isBlank() || line.stripLeading().startsWith("#")) continue;
            String[] fields = line.split("\\|", -1);
            if (fields.length != 3) throw new IOException("Invalid server entry");
            Directory entry = parse(fields[0], fields[1], fields[2]);
            if (!addresses.add(entry.address())) throw new IOException("Duplicate server address");
            entries.add(entry);
        }
        return List.copyOf(entries);
    }

    // Preserve operator comments and refuse stale edits. A null replacement removes one row.
    static void update(Path file, Directory original, Directory replacement) throws IOException, GeneralSecurityException {
        List<String> lines = new ArrayList<>();
        List<Directory> entries = read(file, lines);
        if (replacement != null && entries.stream().anyMatch(e ->
                !e.equals(original) && e.address().equals(replacement.address()))) {
            throw new IOException("This server is already in Cartridges.");
        }
        int row = lines.size();
        if (original != null) {
            int index = entries.indexOf(original);
            if (index < 0) throw new IOException("Server changed. Reopen Cartridges.");
            for (row = 0; row < lines.size(); row++) {
                String line = lines.get(row);
                if (!line.isBlank() && !line.stripLeading().startsWith("#") && index-- == 0) break;
            }
            lines.remove(row);
        }
        if (replacement != null) {
            lines.add(row, replacement.label() + "|" + replacement.address() + "|" + replacement.pin());
        }
        Path parent = file.toAbsolutePath().getParent();
        Files.createDirectories(parent);
        Path temp = Files.createTempFile(parent, "neuron-servers-", ".tmp");
        try {
            Files.write(temp, lines);
            if (Files.size(temp) > MAX_BYTES) throw new IOException("Server directory is full.");
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
    }
}
