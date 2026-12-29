import copy
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "src")
if SRC not in sys.path:
    sys.path.insert(0, SRC)

from cryotask.persistence import storage


class TestStorage(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.schedule_file = os.path.join(self.tmpdir.name, "scheduled_actions.json")
        self.savings_file = os.path.join(self.tmpdir.name, "savings_history.json")
        self._defaults_snapshot = copy.deepcopy(storage.DEFAULT_RULES)

    def tearDown(self):
        self.tmpdir.cleanup()
        self.assertEqual(storage.DEFAULT_RULES, self._defaults_snapshot)

    def test_load_rules_missing_file_returns_defaults_copy(self):
        with patch.object(storage, "SCHEDULE_FILE", self.schedule_file):
            rules = storage.load_rules()
        self.assertEqual(rules, storage.DEFAULT_RULES)
        rules["auto_trim"]["enabled"] = True
        rules["auto_trim"]["areas"].append("modified")
        rules["exclusions"].append("game.exe")
        self.assertEqual(storage.DEFAULT_RULES, self._defaults_snapshot)

    def test_load_rules_legacy_migration(self):
        legacy = {
            "periodic_trim": {"chrome.exe": 15},
            "ram_threshold": {"enabled": True, "threshold": 75, "apps": ["chrome.exe"]},
        }
        with open(self.schedule_file, "w", encoding="utf-8") as f:
            json.dump(legacy, f)

        with patch.object(storage, "SCHEDULE_FILE", self.schedule_file):
            rules = storage.load_rules()

        self.assertEqual(rules["periodic_trim"], {"chrome.exe": 15})
        self.assertEqual(
            rules["ram_threshold"],
            {"enabled": True, "threshold": 75, "apps": ["chrome.exe"]},
        )
        self.assertEqual(rules["auto_trim"], storage.DEFAULT_RULES["auto_trim"])
        self.assertEqual(rules["memory_areas"], storage.DEFAULT_RULES["memory_areas"])
        self.assertEqual(rules["exclusions"], [])
        self.assertEqual(rules["safety"], storage.DEFAULT_RULES["safety"])
        self.assertEqual(rules["hotkey"], storage.DEFAULT_RULES["hotkey"])
        self.assertFalse(rules["run_at_startup"])

    def test_load_rules_partial_nested_dict_merge(self):
        partial = {
            "auto_trim": {"enabled": True, "threshold": 90},
            "memory_areas": {"modified": True},
            "safety": {"game_mode_pause_trim": False},
            "hotkey": {"enabled": True},
            "custom_legacy_key": {"keep": True},
        }
        with open(self.schedule_file, "w", encoding="utf-8") as f:
            json.dump(partial, f)

        with patch.object(storage, "SCHEDULE_FILE", self.schedule_file):
            rules = storage.load_rules()

        self.assertEqual(
            rules["auto_trim"],
            {
                "enabled": True,
                "threshold": 90,
                "cooldown_minutes": 5,
                "areas": ["standby_low"],
                "last_run": 0,
            },
        )
        self.assertTrue(rules["memory_areas"]["modified"])
        self.assertTrue(rules["memory_areas"]["standby_low"])
        self.assertFalse(rules["memory_areas"]["working_sets"])
        self.assertFalse(rules["safety"]["game_mode_pause_trim"])
        self.assertTrue(rules["safety"]["auto_resume_on_exit"])
        self.assertTrue(rules["safety"]["skip_foreground_on_trim_all"])
        self.assertTrue(rules["hotkey"]["enabled"])
        self.assertEqual(rules["hotkey"]["combo"], "Ctrl+Alt+M")
        self.assertEqual(rules["custom_legacy_key"], {"keep": True})

    def test_load_rules_corrupt_or_non_dict_json_returns_defaults(self):
        with open(self.schedule_file, "w", encoding="utf-8") as f:
            f.write("{invalid json")
        with patch.object(storage, "SCHEDULE_FILE", self.schedule_file):
            self.assertEqual(storage.load_rules(), storage.DEFAULT_RULES)

        with open(self.schedule_file, "w", encoding="utf-8") as f:
            json.dump(["not", "a", "dict"], f)
        with patch.object(storage, "SCHEDULE_FILE", self.schedule_file):
            self.assertEqual(storage.load_rules(), storage.DEFAULT_RULES)

    def test_merge_defaults_does_not_mutate_defaults(self):
        merged = storage._merge_defaults({"auto_trim": {"threshold": 70}}, storage.DEFAULT_RULES)
        merged["auto_trim"]["areas"].append("file_cache")
        merged["safety"]["auto_resume_on_exit"] = False
        self.assertEqual(storage.DEFAULT_RULES, self._defaults_snapshot)
        self.assertEqual(merged["auto_trim"]["threshold"], 70)
        self.assertEqual(merged["auto_trim"]["cooldown_minutes"], 5)

    def test_savings_history_roundtrip_and_truncation(self):
        with patch.object(storage, "SAVINGS_FILE", self.savings_file):
            self.assertEqual(storage.load_savings_history(), [])

            entries = [{"ts": i, "mb": i * 1.5} for i in range(250)]
            storage.save_savings_history(entries)
            loaded = storage.load_savings_history()

            self.assertEqual(len(loaded), 200)
            self.assertEqual(loaded[0], {"ts": 50, "mb": 75.0})
            self.assertEqual(loaded[-1], {"ts": 249, "mb": 373.5})

            storage.save_savings_history(entries, max_entries=5)
            loaded_small = storage.load_savings_history()
            self.assertEqual(len(loaded_small), 5)
            self.assertEqual(loaded_small[0]["ts"], 245)

    def test_savings_history_invalid_file_returns_empty_list(self):
        with open(self.savings_file, "w", encoding="utf-8") as f:
            json.dump({"not": "a list"}, f)
        with patch.object(storage, "SAVINGS_FILE", self.savings_file):
            self.assertEqual(storage.load_savings_history(), [])


if __name__ == "__main__":
    unittest.main()
