"""Safe, scan-first transient disk cleanup for CryoTask.

Strictly limited to temporary caches, crash dumps, shader caches, Windows Update
downloads, and the Recycle Bin. Never touches the registry, WinSxS, or user
documents.
"""

from __future__ import annotations

import ctypes
import glob
import os
import time
from ctypes import wintypes
from typing import Callable

FILE_ATTRIBUTE_REPARSE_POINT = 0x0400

SHERB_NOCONFIRMATION = 0x00000001
SHERB_NOPROGRESSUI = 0x00000002
SHERB_NOSOUND = 0x00000004
SHERB_SILENT_FLAGS = SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND  # 0x7

# Returned by SHEmptyRecycleBinW when the Recycle Bin is already empty.
_E_UNEXPECTED = -2147418113


class SHQUERYRBINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("i64Size", ctypes.c_longlong),
        ("i64NumItems", ctypes.c_longlong),
    ]


_shell32 = None
if os.name == "nt":
    try:
        _shell32 = ctypes.WinDLL("shell32.dll")
        _shell32.SHQueryRecycleBinW.argtypes = [
            wintypes.LPCWSTR,
            ctypes.POINTER(SHQUERYRBINFO),
        ]
        _shell32.SHQueryRecycleBinW.restype = ctypes.c_long
        _shell32.SHEmptyRecycleBinW.argtypes = [
            wintypes.HWND,
            wintypes.LPCWSTR,
            wintypes.DWORD,
        ]
        _shell32.SHEmptyRecycleBinW.restype = ctypes.c_long
    except Exception:
        _shell32 = None


def _bytes_to_mb(num_bytes: int) -> float:
    return round(num_bytes / (1024 * 1024), 2)


def _is_reparse_or_symlink(path: str) -> bool:
    """Return True if path is a symlink or Windows reparse point (junction, etc.)."""
    if os.path.islink(path):
        return True
    try:
        st = os.lstat(path)
        attrs = getattr(st, "st_file_attributes", 0)
        if attrs & FILE_ATTRIBUTE_REPARSE_POINT:
            return True
    except OSError:
        return True
    return False


def _is_contained(root_real: str, candidate: str) -> bool:
    """Return True if candidate's resolved real path stays strictly inside root_real."""
    try:
        candidate_real = os.path.realpath(candidate)
        return os.path.commonpath([root_real, candidate_real]) == root_real
    except (ValueError, OSError):
        return False


def _safe_expand_dirs(patterns: list[str]) -> list[str]:
    """Expand environment/glob patterns into unique, existing, non-reparse directories."""
    seen: set[str] = set()
    dirs: list[str] = []
    for pattern in patterns:
        expanded = os.path.expandvars(pattern)
        if not expanded or "%" in expanded:
            continue
        matches = glob.glob(expanded) if any(ch in expanded for ch in "*?[") else [expanded]
        for match in matches:
            if not os.path.isdir(match):
                continue
            if _is_reparse_or_symlink(match):
                continue
            real = os.path.normcase(os.path.realpath(match))
            if real in seen:
                continue
            seen.add(real)
            dirs.append(match)
    return dirs


def _scan_directory(root_dir: str) -> tuple[int, int]:
    """Recursively scan root_dir without following symlinks or reparse points.

    Returns ``(total_bytes, file_count)``.
    """
    if not root_dir or not os.path.isdir(root_dir):
        return 0, 0
    if _is_reparse_or_symlink(root_dir):
        return 0, 0

    root_real = os.path.realpath(root_dir)
    total_bytes = 0
    file_count = 0

    for dirpath, dirnames, filenames in os.walk(root_dir, topdown=True, followlinks=False):
        # Prune symlinks, junctions/reparse points, and anything outside root_real.
        safe_dirs: list[str] = []
        for dname in dirnames:
            dpath = os.path.join(dirpath, dname)
            if _is_reparse_or_symlink(dpath):
                continue
            if not _is_contained(root_real, dpath):
                continue
            safe_dirs.append(dname)
        dirnames[:] = safe_dirs

        for fname in filenames:
            fpath = os.path.join(dirpath, fname)
            if _is_reparse_or_symlink(fpath):
                continue
            if not _is_contained(root_real, fpath):
                continue
            try:
                total_bytes += os.lstat(fpath).st_size
                file_count += 1
            except OSError:
                continue

    return total_bytes, file_count


def _clean_directory(root_dir: str, min_age_hours: int = 0) -> dict:
    """Safely delete eligible files inside root_dir and remove empty subdirs.

    Never deletes ``root_dir`` itself, never follows symlinks or reparse points,
    and verifies ``os.path.commonpath`` containment before every deletion.
    """
    result = {
        "freed_bytes": 0,
        "deleted_count": 0,
        "skipped_locked_count": 0,
    }
    if not root_dir or not os.path.isdir(root_dir):
        return result
    if _is_reparse_or_symlink(root_dir):
        return result

    root_real = os.path.realpath(root_dir)
    cutoff = time.time() - (max(0, min_age_hours) * 3600) if min_age_hours and min_age_hours > 0 else None

    for dirpath, dirnames, filenames in os.walk(root_dir, topdown=False, followlinks=False):
        # Delete eligible files in this directory.
        for fname in filenames:
            fpath = os.path.join(dirpath, fname)
            if _is_reparse_or_symlink(fpath):
                continue
            if not _is_contained(root_real, fpath):
                continue
            try:
                st = os.lstat(fpath)
            except OSError:
                result["skipped_locked_count"] += 1
                continue

            if cutoff is not None and st.st_mtime > cutoff:
                continue

            file_size = st.st_size
            try:
                os.unlink(fpath)
                result["freed_bytes"] += file_size
                result["deleted_count"] += 1
            except (PermissionError, OSError):
                result["skipped_locked_count"] += 1

        # Attempt to remove empty subdirectories, never the root itself.
        for dname in dirnames:
            dpath = os.path.join(dirpath, dname)
            if _is_reparse_or_symlink(dpath):
                continue
            if not _is_contained(root_real, dpath):
                continue
            if os.path.realpath(dpath) == root_real:
                continue
            try:
                os.rmdir(dpath)
            except OSError:
                # Directory not empty or locked; safe to leave in place.
                pass

    return result


def _query_recycle_bin() -> tuple[int, int]:
    """Return ``(size_bytes, item_count)`` for the Windows Recycle Bin."""
    if _shell32 is None:
        return 0, 0
    info = SHQUERYRBINFO()
    info.cbSize = ctypes.sizeof(SHQUERYRBINFO)
    hr = _shell32.SHQueryRecycleBinW(None, ctypes.byref(info))
    if hr != 0:
        return 0, 0
    return max(0, int(info.i64Size)), max(0, int(info.i64NumItems))


def _empty_recycle_bin() -> dict:
    """Empty the Windows Recycle Bin silently and report reclaimed bytes."""
    if _shell32 is None:
        return {
            "freed_bytes": 0,
            "deleted_count": 0,
            "skipped_locked_count": 0,
            "error": "Recycle Bin API unavailable on this platform.",
        }

    size_before, count_before = _query_recycle_bin()
    if size_before == 0 and count_before == 0:
        return {
            "freed_bytes": 0,
            "deleted_count": 0,
            "skipped_locked_count": 0,
            "error": None,
        }

    hr = _shell32.SHEmptyRecycleBinW(None, None, SHERB_SILENT_FLAGS)
    if hr == 0 or hr == _E_UNEXPECTED:
        size_after, count_after = _query_recycle_bin()
        freed_bytes = max(0, size_before - size_after)
        deleted_count = max(0, count_before - count_after)
        return {
            "freed_bytes": freed_bytes,
            "deleted_count": deleted_count,
            "skipped_locked_count": 0,
            "error": None,
        }

    return {
        "freed_bytes": 0,
        "deleted_count": 0,
        "skipped_locked_count": 0,
        "error": f"SHEmptyRecycleBinW failed (HRESULT 0x{hr & 0xFFFFFFFF:08X})",
    }


def _browser_cache_dirs() -> list[str]:
    patterns = [
        r"%LOCALAPPDATA%\Microsoft\Edge\User Data\*\Cache\Cache_Data",
        r"%LOCALAPPDATA%\Microsoft\Edge\User Data\*\Code Cache",
        r"%LOCALAPPDATA%\Google\Chrome\User Data\*\Cache\Cache_Data",
        r"%LOCALAPPDATA%\Google\Chrome\User Data\*\Code Cache",
        r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\*\Cache\Cache_Data",
        r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\*\Code Cache",
        r"%APPDATA%\Mozilla\Firefox\Profiles\*\cache2\entries",
    ]
    return _safe_expand_dirs(patterns)


def _get_categories() -> list[dict]:
    """Return ordered cleanup category definitions."""
    return [
        {
            "id": "user_temp",
            "label": "User Temp Files",
            "description": "Temporary files in %TEMP%.",
            "default_selected": True,
            "requires_admin": False,
            "default_min_age_hours": 24,
            "dirs": lambda: _safe_expand_dirs([r"%TEMP%"]),
        },
        {
            "id": "windows_temp",
            "label": "Windows Temp Files",
            "description": "System temporary files in %WINDIR%\\Temp.",
            "default_selected": True,
            "requires_admin": True,
            "default_min_age_hours": 24,
            "dirs": lambda: _safe_expand_dirs([r"%WINDIR%\Temp"]),
        },
        {
            "id": "browser_cache",
            "label": "Browser Cache",
            "description": "Disk and code caches for Edge, Chrome, Brave, and Firefox.",
            "default_selected": True,
            "requires_admin": False,
            "default_min_age_hours": 0,
            "dirs": _browser_cache_dirs,
        },
        {
            "id": "crash_dumps",
            "label": "Crash Dumps",
            "description": "Application CrashDumps and Windows Minidump files.",
            "default_selected": True,
            "requires_admin": False,
            "default_min_age_hours": 0,
            "dirs": lambda: _safe_expand_dirs([
                r"%LOCALAPPDATA%\CrashDumps",
                r"%WINDIR%\Minidump",
            ]),
        },
        {
            "id": "recycle_bin",
            "label": "Recycle Bin",
            "description": "Deleted files waiting in the Windows Recycle Bin.",
            "default_selected": False,
            "requires_admin": False,
            "default_min_age_hours": 0,
            "special": "recycle_bin",
        },
        {
            "id": "windows_update",
            "label": "Windows Update Cache",
            "description": "Downloaded update packages in SoftwareDistribution\\Download.",
            "default_selected": False,
            "requires_admin": True,
            "default_min_age_hours": 24,
            "dirs": lambda: _safe_expand_dirs([
                r"%WINDIR%\SoftwareDistribution\Download",
            ]),
        },
        {
            "id": "shader_cache",
            "label": "GPU Shader Cache",
            "description": "Direct3D, NVIDIA, and AMD compiled shader caches.",
            "default_selected": False,
            "requires_admin": False,
            "default_min_age_hours": 0,
            "dirs": lambda: _safe_expand_dirs([
                r"%LOCALAPPDATA%\D3DSCache",
                r"%LOCALAPPDATA%\NVIDIA\DXCache",
                r"%LOCALAPPDATA%\AMD\DxCache",
            ]),
        },
    ]


CLEANUP_CATEGORIES: list[dict] = _get_categories()


def _category_map() -> dict[str, dict]:
    return {cat["id"]: cat for cat in CLEANUP_CATEGORIES}


def scan_cleanup_targets() -> list[dict]:
    """Scan all cleanup categories without deleting any files."""
    items: list[dict] = []
    for cat in CLEANUP_CATEGORIES:
        if cat.get("special") == "recycle_bin":
            total_bytes, file_count = _query_recycle_bin()
        else:
            total_bytes = 0
            file_count = 0
            dir_loader: Callable[[], list[str]] = cat["dirs"]
            for target_dir in dir_loader():
                b, c = _scan_directory(target_dir)
                total_bytes += b
                file_count += c

        items.append({
            "id": cat["id"],
            "label": cat["label"],
            "description": cat["description"],
            "default_selected": cat["default_selected"],
            "requires_admin": cat["requires_admin"],
            "bytes": total_bytes,
            "file_count": file_count,
            "mb": _bytes_to_mb(total_bytes),
        })
    return items


def clean_targets(target_ids: list[str], min_age_hours: int | None = None) -> dict:
    """Clean the selected cleanup category IDs and report reclaimed space."""
    cats = _category_map()
    results: list[dict] = []
    total_freed_bytes = 0
    seen: set[str] = set()

    for tid in target_ids:
        if tid in seen:
            continue
        seen.add(tid)

        cat = cats.get(tid)
        if cat is None:
            results.append({
                "id": tid,
                "label": tid,
                "freed_bytes": 0,
                "freed_mb": 0.0,
                "deleted_count": 0,
                "skipped_locked_count": 0,
                "error": f"Unknown cleanup target: {tid}",
            })
            continue

        if cat.get("special") == "recycle_bin":
            rb_res = _empty_recycle_bin()
            freed_bytes = rb_res["freed_bytes"]
            total_freed_bytes += freed_bytes
            results.append({
                "id": cat["id"],
                "label": cat["label"],
                "freed_bytes": freed_bytes,
                "freed_mb": _bytes_to_mb(freed_bytes),
                "deleted_count": rb_res["deleted_count"],
                "skipped_locked_count": rb_res["skipped_locked_count"],
                "error": rb_res["error"],
            })
            continue

        effective_age = (
            cat["default_min_age_hours"] if min_age_hours is None else max(0, int(min_age_hours))
        )
        freed_bytes = 0
        deleted_count = 0
        skipped_locked_count = 0
        error: str | None = None

        try:
            dir_loader: Callable[[], list[str]] = cat["dirs"]
            for target_dir in dir_loader():
                res = _clean_directory(target_dir, min_age_hours=effective_age)
                freed_bytes += res["freed_bytes"]
                deleted_count += res["deleted_count"]
                skipped_locked_count += res["skipped_locked_count"]
        except Exception as exc:
            error = str(exc)

        total_freed_bytes += freed_bytes
        results.append({
            "id": cat["id"],
            "label": cat["label"],
            "freed_bytes": freed_bytes,
            "freed_mb": _bytes_to_mb(freed_bytes),
            "deleted_count": deleted_count,
            "skipped_locked_count": skipped_locked_count,
            "error": error,
        })

    return {
        "results": results,
        "total_freed_bytes": total_freed_bytes,
        "total_freed_mb": _bytes_to_mb(total_freed_bytes),
    }
