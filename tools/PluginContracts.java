import java.io.*;
import java.lang.classfile.*;
import java.lang.classfile.instruction.InvokeInstruction;
import java.lang.constant.ClassDesc;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.jar.JarFile;
import java.util.stream.Collectors;

/** Read selected JARs as data. No class loader, extraction, plugins, server or network required. */
public final class PluginContracts {
    private static final int ENTRY_LIMIT = 2 * 1024 * 1024;
    private static final Set<String> YAML_FIELDS = Set.of(
        "name", "version", "api-version", "main", "depend", "softdepend", "loadbefore",
        "libraries", "dependencies", "provides"
    );

    private static String signature(ClassModel owner, MethodModel method) {
        return owner.thisClass().asInternalName().replace('/', '.') + "." + method.methodName().stringValue()
            + method.methodTypeSymbol().parameterList().stream().map(ClassDesc::displayName)
                  .collect(Collectors.joining(", ", "(", ")"))
            + " -> " + method.methodTypeSymbol().returnType().displayName();
    }

    private static void describeClass(byte[] bytes, Set<String> lines) {
        var model = ClassFile.of().parse(bytes);
        for (var method : model.methods()) {
            method.findAttribute(Attributes.runtimeVisibleAnnotations()).ifPresent(metadata -> {
                for (var annotation : metadata.annotations()) {
                    String platform = switch (annotation.className().stringValue()) {
                        case "Lorg/bukkit/event/EventHandler;" -> "Paper";
                        case "Lcom/velocitypowered/api/event/Subscribe;" -> "Velocity";
                        case "Lnet/md_5/bungee/event/EventHandler;" -> "Bungee";
                        default -> null;
                    };
                    if (platform != null) lines.add("Event | " + platform + " | " + signature(model, method));
                }
            });
            method.code().ifPresent(code -> {
                for (var op : code) {
                    if (!(op instanceof InvokeInstruction invoke)) continue;
                    var target = invoke.owner().asInternalName();
                    var call = invoke.name().stringValue();
                    if (target.equals("org/bukkit/plugin/ServicesManager") && call.equals("register"))
                        lines.add("Service registration site | " + signature(model, method));
                    if (target.equals("org/bukkit/plugin/PluginManager") && call.equals("registerEvents"))
                        lines.add("Listener registration site | " + signature(model, method));
                }
            });
        }
    }

    // Keep the exact selected YAML text, including library coordinates, rather than guessing versions.
    private static void descriptor(String text, Set<String> lines) {
        String field = "";
        for (String line : text.lines().toList()) {
            if (line.isBlank() || line.stripLeading().startsWith("#")) continue;
            if (!Character.isWhitespace(line.charAt(0)) && !line.startsWith("- ")) {
                field = line.split(":", 2)[0];
                if (YAML_FIELDS.contains(field)) lines.add("Descriptor | " + line);
            } else if (YAML_FIELDS.contains(field)) {
                lines.add("Descriptor | " + field + " | " + line.strip());
            }
        }
    }

    static SortedSet<String> inspect(Path jar) throws IOException {
        if (!Files.isRegularFile(jar) || Files.size(jar) > 128L * 1024 * 1024)
            throw new IOException("Select a regular JAR up to 128 MiB");
        var lines = new TreeSet<String>();
        try (JarFile archive = new JarFile(jar.toFile(), false)) {
            if (archive.size() > 32_768) throw new IOException("Too many entries");
            long total = 0;
            for (var entries = archive.entries(); entries.hasMoreElements();) {
                var entry = entries.nextElement();
                String name = entry.getName();
                boolean isClass = name.endsWith(".class");
                boolean isService = name.startsWith("META-INF/services/");
                boolean pom = name.startsWith("META-INF/maven/") && name.endsWith("/pom.properties");
                if (entry.isDirectory() || !(isClass || isService || pom || name.equals("plugin.yml")
                        || name.equals("paper-plugin.yml"))) continue;
                if (entry.getSize() > ENTRY_LIMIT || entry.getSize() < 0 ||
                        (total += entry.getSize()) > 128L * 1024 * 1024)
                    throw new IOException("Contract scan exceeds size budget");
                byte[] bytes;
                try (var in = archive.getInputStream(entry)) {
                    bytes = in.readNBytes((int)entry.getSize() + 1);
                    if (bytes.length != entry.getSize()) throw new IOException("Invalid JAR entry");
                }
                if (isClass) {
                    describeClass(bytes, lines);
                } else if (pom) {
                    Properties meta = new Properties();
                    meta.load(new ByteArrayInputStream(bytes));
                    lines.add("Artifact | " + meta.getProperty("groupId") + ":" +
                              meta.getProperty("artifactId") + ":" + meta.getProperty("version"));
                } else if (isService) {
                    for (String line : new String(bytes, StandardCharsets.UTF_8).lines().toList()) {
                        var service = line.split("#", 2)[0].strip();
                        if (!service.isEmpty()) lines.add("Service | " + name.substring(18) + " -> " + service);
                    }
                } else {
                    descriptor(new String(bytes, StandardCharsets.UTF_8), lines);
                }
                if (lines.size() > 20_000) throw new IOException("Too many contract entries");
            }
        }
        return lines;
    }

    public static void main(String[] args) throws IOException {
        if (args.length == 0) throw new IllegalArgumentException("Supply one or more local plugin JAR paths");
        for (String arg : args) {
            Path path = Path.of(arg);
            System.out.println("=== " + path.getFileName().toString().replaceAll("\\p{Cntrl}", "") + " ===");
            for (String line : inspect(path))
                System.out.println(line.replaceAll("\\p{Cntrl}", " "));
        }
    }
}
