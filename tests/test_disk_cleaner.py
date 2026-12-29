import os
import tempfile
import time
import unittest
from unittest.mock import patch

from src.cryotask.core import disk_cleaner


class TestDiskCleaner(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = self._tmp.name

    def tearDown(self):
        self._tmp.cleanup()

    def _write_file(self, rel_path: str, content: bytes, age_hours: float = 0) -> str:
        full_path = os.path.join(self.root, rel_path)
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        with open(full_path, "wb") as f:
            f.write(content)
        if age_hours > 0:
            old_ts = time.time() - (age_hours * 3600)
            os.utime(full_path, (old_ts, old_ts))
        return full_path

    def test_scan_directory_exact_bytes_and_count(self):
        self._write_file("a.tmp", b"12345")
        self._write_file(os.path.join("sub", "b.tmp"), b"abcdefg")
        total_bytes, file_count = disk_cleaner._scan_directory(self.root)
        self.assertEqual(total_bytes, 12)
        self.assertEqual(file_count, 2)

    def test_clean_directory_age_filtering(self):
        old_file = self._write_file("old.tmp", b"old-data", age_hours=48)
        new_file = self._write_file("new.tmp", b"new-data", age_hours=1)

        res = disk_cleaner._clean_directory(self.root, min_age_hours=24)

        self.assertFalse(os.path.exists(old_file))
        self.assertTrue(os.path.exists(new_file))
        self.assertEqual(res["deleted_count"], 1)
        self.assertEqual(res["freed_bytes"], len(b"old-data"))
        self.assertEqual(res["skipped_locked_count"], 0)

    def test_clean_directory_skips_locked_files(self):
        locked_file = self._write_file("locked.tmp", b"busy", age_hours=48)

        with patch("src.cryotask.core.disk_cleaner.os.unlink", side_effect=PermissionError("in use")):
            res = disk_cleaner._clean_directory(self.root, min_age_hours=0)

        self.assertTrue(os.path.exists(locked_file))
        self.assertEqual(res["deleted_count"], 0)
        self.assertEqual(res["freed_bytes"], 0)
        self.assertEqual(res["skipped_locked_count"], 1)

    def test_clean_directory_rejects_symlink_and_path_escape(self):
        with tempfile.TemporaryDirectory() as outside_dir:
            outside_file = os.path.join(outside_dir, "secret.txt")
            with open(outside_file, "wb") as f:
                f.write(b"do-not-delete")

            inside_file = self._write_file("safe.tmp", b"ok", age_hours=48)
            link_path = os.path.join(self.root, "escape_link")

            # Simulate a symlink pointing outside root (also works without symlink privileges).
            real_realpath = os.path.realpath

            def fake_realpath(p):
                if os.path.normcase(os.path.abspath(p)) == os.path.normcase(os.path.abspath(link_path)):
                    return real_realpath(outside_file)
                return real_realpath(p)

            with open(link_path, "wb") as f:
                f.write(b"link-placeholder")

            with patch("src.cryotask.core.disk_cleaner.os.path.realpath", side_effect=fake_realpath):
                res = disk_cleaner._clean_directory(self.root, min_age_hours=0)

            self.assertTrue(os.path.exists(outside_file))
            self.assertTrue(os.path.exists(link_path))
            self.assertFalse(os.path.exists(inside_file))
            self.assertEqual(res["deleted_count"], 1)

    def test_clean_directory_skips_explicit_symlink(self):
        inside_link = self._write_file("fake_symlink.tmp", b"sym", age_hours=48)
        real_islink = os.path.islink

        def fake_islink(p):
            if os.path.normcase(os.path.abspath(p)) == os.path.normcase(os.path.abspath(inside_link)):
                return True
            return real_islink(p)

        with patch("src.cryotask.core.disk_cleaner.os.path.islink", side_effect=fake_islink):
            res = disk_cleaner._clean_directory(self.root, min_age_hours=0)

        self.assertTrue(os.path.exists(inside_link))
        self.assertEqual(res["deleted_count"], 0)

    def test_clean_directory_preserves_root_and_removes_empty_subdirs(self):
        nested_file = self._write_file(os.path.join("empty_me", "deep", "old.tmp"), b"xyz", age_hours=48)

        res = disk_cleaner._clean_directory(self.root, min_age_hours=0)

        self.assertEqual(res["deleted_count"], 1)
        self.assertFalse(os.path.exists(nested_file))
        self.assertFalse(os.path.exists(os.path.join(self.root, "empty_me", "deep")))
        self.assertFalse(os.path.exists(os.path.join(self.root, "empty_me")))
        self.assertTrue(os.path.isdir(self.root))

    def test_clean_targets_unknown_id_reports_error(self):
        res = disk_cleaner.clean_targets(["nonexistent_target"])
        self.assertEqual(res["total_freed_bytes"], 0)
        self.assertEqual(res["total_freed_mb"], 0.0)
        self.assertEqual(len(res["results"]), 1)
        self.assertIn("Unknown", res["results"][0]["error"])

    def test_categories_metadata_and_defaults(self):
        cats = {c["id"]: c for c in disk_cleaner.CLEANUP_CATEGORIES}
        expected_ids = {
            "user_temp",
            "windows_temp",
            "browser_cache",
            "crash_dumps",
            "recycle_bin",
            "windows_update",
            "shader_cache",
        }
        self.assertEqual(set(cats.keys()), expected_ids)
        self.assertTrue(cats["user_temp"]["default_selected"])
        self.assertEqual(cats["user_temp"]["default_min_age_hours"], 24)
        self.assertTrue(cats["windows_temp"]["requires_admin"])
        self.assertTrue(cats["windows_update"]["requires_admin"])
        self.assertFalse(cats["recycle_bin"]["default_selected"])
        self.assertFalse(cats["windows_update"]["default_selected"])
        self.assertFalse(cats["shader_cache"]["default_selected"])


if __name__ == "__main__":
    unittest.main()
