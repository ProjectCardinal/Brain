import json
import unittest
from pathlib import Path
from balance import analyze


class Lab(unittest.TestCase):
    def test_weighted_ranking(self):
        sample = {"weights": {"clears": 4, "saves": 2}, "competitors": [
            ["alpha", 10, {"clears": 1, "saves": 1}], ["beta", 2, {"clears": 0, "saves": 4}]
        ]}
        self.assertEqual(analyze({"B245": sample})["B245"][0]["placesGained"], 1)
        del sample["competitors"][0][2]["clears"]
        with self.assertRaises(ValueError):
            analyze({"B245": sample})

    def setUp(self):
        self.sample = json.loads(Path(__file__).with_name("balance.example.json").read_bytes())
        self.r = analyze(self.sample)

    def test_economy_and_loot(self):
        self.assertEqual(self.r["B241"]["proposed"][-1]["circulation"], 510)
        self.assertEqual(self.r["B241"]["current"][-1]["circulation"], 1050)
        self.assertEqual(self.r["B242"]["without"], 2)
        self.assertEqual(self.r["B242"]["observed"], 3)
        self.assertEqual([d["price"] for d in self.r["B248"]], [40, 80, None, 40])
        self.assertTrue(self.r["B250"]["quarry"]["majority"])

    def test_privacy(self):
        self.assertEqual(self.r["B243"], [{"skills": ("focus", "parry"), "wins": 2}])
        self.assertEqual(self.r["B251"]["pad"]["completion"], .8)
        self.assertEqual(self.r["B251"]["keys"]["completion"], .6)
        self.assertNotIn("rare", json.dumps(self.r))
        self.assertNotIn("unlisted", json.dumps(self.r))
        participants = self.sample["B251"]["players"]
        participants.append(participants[0])
        with self.assertRaises(ValueError):
            analyze(self.sample)

    def test_progression_and_opportunity(self):
        self.assertEqual(self.r["B247"], {"guildLocked":["tax"], "unreachableEvenWithGuild":["loop"]})
        self.assertEqual(self.r["B249"]["bridge"]["pending"], 1)
        self.assertTrue(self.r["B249"]["bridge"]["alert"])
        self.assertEqual(self.r["B246"]["miner"]["foregone"], 60)
        self.assertEqual(self.r["B253"]["medianCompletedFloors"], 5)
        self.assertEqual(self.r["B253"]["stillHeld"], 1)

    def test_matched_outcomes(self):
        self.assertEqual(self.r["B244"]["first"]["completion"], .5)
        self.assertEqual(self.r["B244"]["guide"]["completion"], 1)
        self.assertEqual([r["current"] for r in self.r["B245"]], [3,1,1])
        self.assertEqual(self.r["B252"]["afterRaw"], .42)
        self.assertEqual(self.r["B252"]["adjustedDelta"], 0)
        self.assertEqual(self.r["B254"]["startAdvantage"], 0)
        self.assertEqual(self.r["B254"]["firstTurnAdvantage"], 1)
        self.assertEqual(self.r["B254"]["excludedPairs"], 1)

    def test_invalid_and_missing_evidence(self):
        for bad in [{"B253":[[9,8]]},{"B252":{"before":[["a",3,0]],"after":[["b",3,1]]}},
                    {"B251":{"minimum":1,"players":[["a",True,"pad",1]]}}, {"unknown":{}}]:
            with self.assertRaises(ValueError):
                analyze(bad)
        self.assertIsNone(analyze({"B254":[["A",1,1,1]]})["B254"]["startAdvantage"])


if __name__ == "__main__":
    unittest.main()
