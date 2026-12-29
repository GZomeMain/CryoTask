import copy
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from src.cryotask.core import engine as engine_mod
from src.cryotask.persistence.storage import DEFAULT_RULES


def _make_engine(rules=None, suspended=None):
    merged_rules = copy.deepcopy(DEFAULT_RULES)
    if rules:
        for k, v in rules.items():
            if isinstance(v, dict) and isinstance(merged_rules.get(k), dict):
                merged_rules[k].update(v)
            else:
                merged_rules[k] = v

    state = {"suspended": list(suspended or []), "pinned": []}
    with (
        patch.object(engine_mod, "load_state", return_value=state),
        patch.object(engine_mod, "load_rules", return_value=merged_rules),
        patch.object(engine_mod, "load_presets", return_value={}),
        patch.object(engine_mod, "load_savings_history", return_value=[]),
        patch.object(
            engine_mod,
            "enable_memory_privileges",
            return_value={"increase_quota": True, "profile_single_process": True},
        ),
        patch.object(engine_mod.psutil, "cpu_percent", return_value=12.5),
        patch.object(engine_mod.psutil, "cpu_count", return_value=8),
    ):
        return engine_mod.CryoEngine()


class TestEngineTrim(unittest.TestCase):
    def test_get_system_stats_includes_memory_fields(self):
        eng = _make_engine()
        eng.session_freed_mb = 42.5
        fake_mem = SimpleNamespace(
            used=4 * 1073741824,
            total=16 * 1073741824,
            available=12 * 1073741824,
            percent=25.0,
        )
        fake_breakdown = {
            "zero_mb": 10.0,
            "free_mb": 500.0,
            "modified_mb": 20.0,
            "modified_no_write_mb": 0.0,
            "standby_mb": 1000.0,
            "standby_low_priority_mb": 300.0,
            "bad_mb": 0.0,
        }
        with (
            patch.object(engine_mod.psutil, "virtual_memory", return_value=fake_mem),
            patch.object(engine_mod.psutil, "cpu_percent", return_value=15.0),
            patch.object(engine_mod.psutil, "pids", return_value=[1, 2, 3]),
            patch.object(engine_mod, "get_memory_list_breakdown", return_value=fake_breakdown),
            patch.object(engine_mod, "is_foreground_fullscreen", return_value=True),
        ):
            stats = eng.get_system_stats()

        self.assertEqual(stats["mem_breakdown"], fake_breakdown)
        self.assertEqual(
            stats["privileges"],
            {"increase_quota": True, "profile_single_process": True},
        )
        self.assertEqual(stats["session_freed_mb"], 42.5)
        self.assertTrue(stats["fullscreen_active"])
        self.assertEqual(stats["total_processes"], 3)

    def test_trim_all_skips_foreground_and_exclusions_case_insensitive(self):
        eng = _make_engine(rules={"exclusions": ["ExcludedApp.exe"]})
        fake_procs = [
            {"name": "ActiveGame.exe", "status": "Running", "is_critical": False},
            {"name": "excludedapp.exe", "status": "Running", "is_critical": False},
            {"name": "Worker.exe", "status": "Running", "is_critical": False},
            {"name": "Paused.exe", "status": "Suspended", "is_critical": False},
        ]
        with (
            patch.object(eng, "get_process_list", return_value=fake_procs),
            patch.object(
                engine_mod.ProcessManager,
                "get_foreground_process_name",
                return_value="activegame.exe",
            ),
            patch.object(engine_mod.ProcessManager, "get_own_pid_tree", return_value={999}),
            patch.object(
                engine_mod.ProcessManager,
                "trim_group_with_savings",
                return_value=(100.0, 50.0),
            ) as mock_trim,
            patch.object(engine_mod, "save_savings_history") as mock_save,
        ):
            res = eng.trim_all(safe_mode=True)

        self.assertEqual(res, {"success": True, "count": 1, "skipped": 3, "freed_mb": 50.0})
        mock_trim.assert_called_once_with("Worker.exe", excluded_pids={999})
        mock_save.assert_called_once()
        self.assertEqual(eng.session_freed_mb, 50.0)

    def test_purge_memory_uses_enabled_areas_from_rules(self):
        eng = _make_engine(
            rules={
                "memory_areas": {
                    "standby_low": True,
                    "standby_full": False,
                    "modified": True,
                    "file_cache": False,
                    "combine_pages": False,
                    "working_sets": False,
                }
            }
        )
        fake_res = {
            "results": [{"ok": True, "area": "standby_low"}],
            "before": None,
            "after": None,
            "reclaimed_mb": 120.5,
        }
        with (
            patch.object(engine_mod, "purge_memory_areas", return_value=fake_res) as mock_purge,
            patch.object(engine_mod, "save_savings_history") as mock_save,
        ):
            res = eng.purge_memory()

        mock_purge.assert_called_once_with(["standby_low", "modified"])
        self.assertEqual(res["reclaimed_mb"], 120.5)
        self.assertEqual(eng.session_freed_mb, 120.5)
        mock_save.assert_called_once()

    def test_boost_combines_working_set_and_standby_reclaimed(self):
        eng = _make_engine()
        with (
            patch.object(
                eng,
                "trim_all",
                return_value={"success": True, "count": 4, "skipped": 2, "freed_mb": 80.3},
            ),
            patch.object(
                eng,
                "purge_memory",
                return_value={"results": [{"ok": True, "area": "standby_low"}], "reclaimed_mb": 150.2},
            ),
        ):
            res = eng.boost(safe_mode=True)

        self.assertEqual(
            res,
            {
                "success": True,
                "trimmed_count": 4,
                "skipped": 2,
                "working_set_freed_mb": 80.3,
                "standby_reclaimed_mb": 150.2,
                "total_freed_mb": 230.5,
                "area_results": [{"ok": True, "area": "standby_low"}],
            },
        )

    def test_auto_trim_enforces_cooldown_and_pauses_in_fullscreen(self):
        eng = _make_engine(
            rules={
                "auto_trim": {
                    "enabled": True,
                    "threshold": 80,
                    "cooldown_minutes": 5,
                    "areas": ["standby_low"],
                    "last_run": 1000.0,
                }
            }
        )
        high_mem = SimpleNamespace(percent=92.0)

        with (
            patch.object(engine_mod.psutil, "virtual_memory", return_value=high_mem),
            patch.object(eng, "boost") as mock_boost,
            patch.object(engine_mod, "save_rules") as mock_save_rules,
        ):
            # Paused due to fullscreen game
            self.assertFalse(eng._run_auto_trim_if_due(2000.0, pause_for_game=True))
            mock_boost.assert_not_called()

            # Still inside 5-minute cooldown (1200 - 1000 = 200s < 300s)
            self.assertFalse(eng._run_auto_trim_if_due(1200.0, pause_for_game=False))
            mock_boost.assert_not_called()

            # Cooldown elapsed and RAM >= threshold -> runs boost and updates last_run
            self.assertTrue(eng._run_auto_trim_if_due(1300.0, pause_for_game=False))
            mock_boost.assert_called_once_with(safe_mode=True, areas=["standby_low"])
            self.assertEqual(eng.rules["auto_trim"]["last_run"], 1300.0)
            mock_save_rules.assert_called_once()

    def test_thrash_detection_flags_high_churn(self):
        eng = _make_engine()
        base_time = 1000.0

        with (
            patch.object(engine_mod.ProcessManager, "get_own_pid_tree", return_value=set()),
            patch.object(
                engine_mod.ProcessManager,
                "trim_group_with_savings",
                return_value=(100.0, 100.0),
            ),
            patch.object(engine_mod, "save_savings_history"),
            patch.object(engine_mod.time, "time", return_value=base_time),
        ):
            eng.trim_process_with_savings("LeakyApp.exe")

        fake_proc = MagicMock()
        fake_proc.info = {"pid": 1234, "name": "LeakyApp.exe", "status": "running"}
        fake_proc.memory_full_info.return_value = SimpleNamespace(uss=185 * 1024 * 1024)
        fake_proc.cpu_percent.return_value = 0.0

        with (
            patch.object(engine_mod.ProcessManager, "get_visible_windows_info", return_value={1234: True}),
            patch.object(engine_mod.ProcessManager, "get_own_pid_tree", return_value=set()),
            patch.object(engine_mod.psutil, "process_iter", return_value=[fake_proc]),
            patch.object(engine_mod.time, "time", return_value=base_time + 30.0),
        ):
            procs = eng.get_process_list(query="", safe_mode=True)

        self.assertEqual(len(procs), 1)
        self.assertTrue(procs[0]["high_churn"])

    def test_shutdown_resumes_only_when_enabled(self):
        eng_resume = _make_engine(
            rules={"safety": {"auto_resume_on_exit": True}},
            suspended=["AppA.exe"],
        )
        with patch.object(eng_resume, "resume_all") as mock_resume:
            eng_resume.shutdown()
        self.assertTrue(eng_resume.scheduler_stop_event.is_set())
        mock_resume.assert_called_once()

        eng_skip = _make_engine(
            rules={"safety": {"auto_resume_on_exit": False}},
            suspended=["AppA.exe"],
        )
        with patch.object(eng_skip, "resume_all") as mock_resume_skip:
            eng_skip.shutdown()
        self.assertTrue(eng_skip.scheduler_stop_event.is_set())
        mock_resume_skip.assert_not_called()


if __name__ == "__main__":
    unittest.main()
