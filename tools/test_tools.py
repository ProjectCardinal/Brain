import subprocess
import tempfile
import unittest
from fractions import Fraction
from pathlib import Path
from zipfile import ZipFile

from encounters import load, near_misses, probabilities
from seams import overlay
from xml.etree import ElementTree

TOOLS = Path(__file__).resolve().parent


class Encounters(unittest.TestCase):
    def test_seams_reject_misalignment_and_expose_vertical_gaps(self):
        doc = load(TOOLS / "seams.example.json")
        svg, gaps = overlay(doc["existing"], doc["incoming"])
        self.assertEqual(gaps, [7, 8, 9, 10])
        self.assertEqual(len(ElementTree.fromstring(svg).findall(".//{*}polyline")), 2)
        self.assertEqual(overlay([10, 10], [10, 10])[1], [])
        with self.assertRaises(ValueError):
            overlay([1, 2], [3])

    def test_nested_repeated_mob_with_filtered_weights(self):
        tables = load(TOOLS / "encounters.example.json")
        self.assertEqual(probabilities(tables, 8, "hard"), {
            "moth": Fraction(7, 12), "wolf": Fraction(1, 4), "warden": Fraction(1, 6)})
        self.assertEqual(probabilities(tables, 4, "hard"), probabilities(tables, 8, "normal"))
        self.assertEqual(probabilities(tables, 8, "normal")["moth"], Fraction(7, 10))

    def test_reject_invalid_tables(self):
        for row in [{"weight": 1, "table": "loop"}, {"weight": 1, "table": "missing"},
                    {"weight": -3, "mob": "wolf"}, {"weight": 1, "mob": "wolf", "difficulty": "hard"},
                    {"weight": True, "mob": "wolf"}, {"weight": 1, "mob": "wolf", "table": "den"}]:
            with self.assertRaises(ValueError):
                probabilities({"root": "loop", "tables": {"loop": [row]}}, 1, "normal")

    def test_misses_require_two_survived_hits_strictly_below_five_percent(self):
        sample = {"version": 1, "hz": 20, "tracks": [[
            {"t": t, "max": 2000, "hp": hp} for t, hp in enumerate([2000, 100, 90, 80, 0])]],
                  "actions": [{"kind": "hit", "target": 0, "t": t} for t in range(4)]}
        self.assertEqual(list(near_misses(sample)), [{"subject": 0, "hits": [1, 2], "seek": 3,
                                                      "hp": 80, "max": 2000}])
        for action in sample["actions"]:
            action.update(kind="damage", actor=0)
        case = {"recording": sample, "flagTick": 1}
        self.assertEqual(list(near_misses(case))[0]["hits"], [1, 2])
        sample["actions"][1]["t"] = 2
        self.assertEqual(list(near_misses(case)), [])
        case["lostEvents"] = True
        with self.assertRaises(ValueError):
            list(near_misses(case))


class JarTools(unittest.TestCase):
    def test_services_events_and_versions_without_class_loading(self):
        with tempfile.TemporaryDirectory(prefix="cardinal-contracts-") as folder:
            root = Path(folder)
            source = root / "Fixture.java"
            source.write_text("""
                package org.bukkit.event;
                @java.lang.annotation.Retention(java.lang.annotation.RetentionPolicy.RUNTIME)
                @interface EventHandler {}
                public class Fixture {
                    static {
                        try { java.nio.file.Files.createFile(java.nio.file.Path.of("executed")); }
                        catch (Exception e) { throw new RuntimeException(e); }
                    }
                    @EventHandler public void onJoin(String event) {}
                }
            """, encoding="utf8")
            subprocess.run(["javac", "-proc:none", "-d", ".", source.name], cwd=root, check=True)
            with ZipFile(root / "fixture.jar", "w") as jar:
                for f in root.rglob("*.class"):
                    jar.write(f, f.relative_to(root))
                jar.writestr("plugin.yml", "name: Test\nversion: 2\ndepend: [Core]\n")
                jar.writestr("META-INF/services/sample.Loader", "sample.Example # Provider\n")
                jar.writestr("META-INF/maven/test/core/pom.properties",
                             "groupId=test\nartifactId=core\nversion=2.1\n")
            result = subprocess.run(["java", str(TOOLS / "PluginContracts.java"), "fixture.jar"],
                                    cwd=root, check=True, text=True, stdout=subprocess.PIPE)
            self.assertIn("sample.Loader -> sample.Example", result.stdout)
            self.assertIn("Artifact | test:core:2.1", result.stdout)
            self.assertIn("Fixture.onJoin(String) -> void", result.stdout)
            self.assertIn("depend: [Core]", result.stdout)
            self.assertFalse((root / "executed").exists())


if __name__ == "__main__":
    unittest.main()
