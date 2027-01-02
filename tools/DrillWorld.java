import java.io.*;
import java.nio.file.*;
import java.util.zip.*;

// Extract into a new temporary working directory only. All paths start at world/.
final class DrillWorld {
    public static void main(String[] args) throws IOException {
        Path root = Files.createDirectory(Path.of("world")).toAbsolutePath();
        long bytes = 0;
        int entries = 0;
        byte[] buffer = new byte[65536];
        try (ZipInputStream zip = new ZipInputStream(Files.newInputStream(Path.of(args[0])))) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null; ) {
                String name = entry.getName();
                if (++entries > 100000 || !name.startsWith("world/") || name.contains("\\")
                    || name.contains(":") || name.contains("..") || name.length() > 512)
                    throw new IOException("Unexpected world path");
                Path destination = root.resolve(name.substring(6)).normalize();
                if (!destination.startsWith(root)) throw new IOException("World path escaped root");
                if (entry.isDirectory()) {
                    Files.createDirectories(destination);
                    continue;
                }
                Files.createDirectories(destination.getParent());
                try (OutputStream output = Files.newOutputStream(destination, StandardOpenOption.CREATE_NEW)) {
                    for (int n; (n = zip.read(buffer)) != -1; ) {
                        bytes += n;
                        if (bytes > 8L * 1024 * 1024 * 1024) throw new IOException("Archive too large");
                        output.write(buffer, 0, n);
                    }
                }
            }
        }
        if (Files.size(root.resolve("level.dat")) == 0) throw new IOException("Missing world metadata");
    }
}
