import ctypes
import unittest
from unittest.mock import patch

from src.cryotask.core import win_memory


class TestWinMemoryStructures(unittest.TestCase):
    def test_memory_list_struct_size_matches_pointer_width(self):
        ptr_size = ctypes.sizeof(ctypes.c_size_t)
        self.assertEqual(
            ctypes.sizeof(win_memory.SYSTEM_MEMORY_LIST_INFORMATION),
            22 * ptr_size,
        )

    def test_unknown_area_rejected(self):
        res = win_memory.purge_memory_area("not_a_real_area")
        self.assertFalse(res["ok"])
        self.assertIn("Unknown", res["error"])
        self.assertEqual(res["area"], "not_a_real_area")
        self.assertEqual(res["pages_combined"], 0)

    def test_standby_sum_from_page_counts(self):
        info = win_memory.SYSTEM_MEMORY_LIST_INFORMATION()
        info.PageCountByPriority[0] = 256  # 1 MB at 4 KB/page
        info.PageCountByPriority[1] = 256  # 1 MB
        info.PageCountByPriority[5] = 512  # 2 MB
        info.ModifiedPageCount = 128       # 0.5 MB
        info.ZeroPageCount = 256
        info.FreePageCount = 256
        info.ModifiedNoWritePageCount = 64  # 0.25 MB -> rounds to 0.2 or 0.3
        info.BadPageCount = 0
        parsed = win_memory._breakdown_from_struct(info, page_size=4096)
        self.assertEqual(parsed["standby_low_priority_mb"], 1.0)
        self.assertEqual(parsed["standby_mb"], 4.0)
        self.assertEqual(parsed["modified_mb"], 0.5)
        self.assertEqual(parsed["free_mb"], 1.0)
        self.assertEqual(parsed["zero_mb"], 1.0)
        self.assertEqual(parsed["bad_mb"], 0.0)
        self.assertIn("modified_no_write_mb", parsed)

    def test_purge_areas_computes_reclaimed_delta(self):
        before = {
            "standby_mb": 2000.0,
            "modified_mb": 200.0,
            "free_mb": 500.0,
            "zero_mb": 500.0,
            "standby_low_priority_mb": 800.0,
            "modified_no_write_mb": 0.0,
            "bad_mb": 0.0,
        }
        after = {
            "standby_mb": 1100.0,
            "modified_mb": 200.0,
            "free_mb": 1400.0,
            "zero_mb": 500.0,
            "standby_low_priority_mb": 0.0,
            "modified_no_write_mb": 0.0,
            "bad_mb": 0.0,
        }
        with patch.object(
            win_memory, "get_memory_list_breakdown", side_effect=[before, after]
        ), patch.object(
            win_memory,
            "purge_memory_area",
            return_value={
                "ok": True,
                "area": "standby_low",
                "status": 0,
                "error": None,
                "pages_combined": 0,
            },
        ):
            res = win_memory.purge_memory_areas(["standby_low"])
        self.assertEqual(res["reclaimed_mb"], 900.0)
        self.assertTrue(res["results"][0]["ok"])
        self.assertEqual(res["before"], before)
        self.assertEqual(res["after"], after)

    def test_purge_areas_clamps_negative_delta_to_zero(self):
        before = {
            "standby_mb": 1000.0,
            "modified_mb": 100.0,
            "free_mb": 800.0,
            "zero_mb": 200.0,
            "standby_low_priority_mb": 300.0,
            "modified_no_write_mb": 0.0,
            "bad_mb": 0.0,
        }
        after = {
            "standby_mb": 1000.0,
            "modified_mb": 100.0,
            "free_mb": 600.0,
            "zero_mb": 200.0,
            "standby_low_priority_mb": 300.0,
            "modified_no_write_mb": 0.0,
            "bad_mb": 0.0,
        }
        with patch.object(
            win_memory, "get_memory_list_breakdown", side_effect=[before, after]
        ), patch.object(
            win_memory,
            "purge_memory_area",
            return_value={
                "ok": True,
                "area": "standby_low",
                "status": 0,
                "error": None,
                "pages_combined": 0,
            },
        ):
            res = win_memory.purge_memory_areas(["standby_low"])
        self.assertEqual(res["reclaimed_mb"], 0.0)

    def test_status_privilege_not_held_formatting(self):
        with patch.object(
            win_memory.ntdll,
            "NtSetSystemInformation",
            return_value=win_memory.STATUS_PRIVILEGE_NOT_HELD,
        ):
            res = win_memory.purge_memory_area("standby_low")
        self.assertFalse(res["ok"])
        self.assertEqual(res["status"], win_memory.STATUS_PRIVILEGE_NOT_HELD)
        self.assertIn("STATUS_PRIVILEGE_NOT_HELD", res["error"])
        self.assertIn("0xC0000061", res["error"])
        self.assertEqual(res["pages_combined"], 0)

    def test_combine_pages_reports_pages_combined(self):
        def fake_set(info_class, buf, size):
            self.assertEqual(
                info_class,
                win_memory.SYSTEM_COMBINE_PHYSICAL_MEMORY_INFORMATION_CLASS,
            )
            ptr = ctypes.cast(
                buf, ctypes.POINTER(win_memory.MEMORY_COMBINE_INFORMATION_EX)
            )
            ptr.contents.PagesCombined = 42
            return 0

        with patch.object(
            win_memory.ntdll, "NtSetSystemInformation", side_effect=fake_set
        ):
            res = win_memory.purge_memory_area("combine_pages")
        self.assertTrue(res["ok"])
        self.assertEqual(res["pages_combined"], 42)
        self.assertIsNone(res["error"])

    def test_file_cache_calls_set_system_file_cache_size(self):
        with patch.object(
            win_memory.kernel32, "SetSystemFileCacheSize", return_value=1
        ) as mock_fn:
            res = win_memory.purge_memory_area("file_cache")
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], 0)
        self.assertIsNone(res["error"])
        mock_fn.assert_called_once()


if __name__ == "__main__":
    unittest.main()
