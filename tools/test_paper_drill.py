"""Exercise private rehearsal orchestration with a fixture JVM, without starting Minecraft."""
import json
import os
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

TOOLS = Path(__file__).resolve().parent


class TestPaperDrill(unittest.TestCase):
    def test_world_and_probe(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            runtime = root / "runtime"
            runtime.mkdir()
            (runtime / "Fixture.java").write_text("""
import java.util.*;
import java.nio.file.*;
class Fixture {
    public static void main(String[] args) throws Exception {
        Properties p = new Properties();
        try (var in = Files.newInputStream(Path.of("server.properties"))) { p.load(in); }
        if (!"127.0.0.1".equals(p.getProperty("server-ip")) ||
            !"true".equals(p.getProperty("white-list")) ||
            !Files.readString(Path.of("world/level.dat")).equals("fixture")) System.exit(1);
        System.out.println("Starting Minecraft server on 127.0.0.1:"+p.getProperty("server-port"));
        System.out.println("Done (0.2s)! For help, type help");
        Scanner input = new Scanner(System.in);
        if (!input.nextLine().equals("list")) System.exit(2);
        System.out.println("There are 0 of a max of 1 players online");
        if (!input.nextLine().equals("stop")) System.exit(3);
    }
}
""", encoding="utf8")
            subprocess.run(["javac", "Fixture.java"], cwd=runtime, check=True)
            subprocess.run(["jar", "-cfe", "server.jar", "Fixture", "Fixture.class"], cwd=runtime, check=True)
            (runtime / "eula.txt").write_text("eula=true", encoding="utf8")  # local test double
            archive = root / "world.snapshot"
            env = dict(os.environ, CARDINAL_DRILL_RUNTIME=str(runtime))
            def probe():
                return subprocess.run(["node", str(TOOLS / "paper-drill.cjs"), str(archive)],
                                      cwd=root, capture_output=True, env=env, timeout=60)
            with zipfile.ZipFile(archive, "w") as world:
                world.writestr("world/level.dat", "fixture")
            result = probe()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue(json.loads(result.stdout)["playable"])
            with zipfile.ZipFile(archive, "w") as world:
                world.writestr("world/../../unexpected", "escape")
            self.assertNotEqual(probe().returncode, 0)
            self.assertFalse((root / "unexpected").exists())
