# CryoTask Cleanup & Memory Trimming Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade CryoTask from a single-API (`EmptyWorkingSet`) app trimmer/freezer into a safe, transparent, Mem Reduct + Microsoft PC Manager-class Windows memory optimizer and scan-first temp cleaner without adding external pip dependencies.

**Architecture:** Isolate low-level Windows NT memory calls and token privileges in a dedicated `core/win_memory.py` module, safe disk scanning/deletion in `core/disk_cleaner.py`, and global hotkeys in `core/hotkeys.py`. Extend `CryoEngine` (`core/engine.py`) and `storage.py` with backwards-compatible schema migrations, expose new methods through `WebWindowAPI` (`ui/web_window.py`), and surface them inside the existing multi-theme WebView UI (`ui/web/`).

**Tech Stack:** Python 3.10+ (verified 3.13.15), `ctypes` (`ntdll.dll`, `kernel32.dll`, `advapi32.dll`, `shell32.dll`, `user32.dll`, `psapi.dll`), `psutil`, `pywin32`, `pillow`, `pywebview`, `pystray`, vanilla HTML/CSS/JS, stdlib `unittest`, PyInstaller.

## Global Constraints

- **Platform:** Windows 10/11 (x64 primary; `ctypes.c_size_t` used so struct widths stay pointer-safe).
- **Zero new pip dependencies:** Only stdlib and packages already in `requirements.txt` (`psutil>=5.9.0`, `pywin32>=306`, `pillow>=10.0.0`, `pywebview>=5.0`, `pystray>=0.19.0`).
- **Backwards-compatible storage:** Keep existing `%APPDATA%\CryoTask\` JSON files (`suspended_apps.json`, `scheduled_actions.json`, `presets.json`) and existing keys (`periodic_trim`, `ram_threshold`) intact; add new keys with defaults via merge-on-load.
- **Safety rules:** No registry cleaners, no touching WinSxS, no deleting user documents, no suspending critical system processes or CryoTask's own WebView2 PID tree.
- **Privilege model:** `main.py` already enforces UAC elevation via `is_admin()` / `run_as_admin()` and `build.py` / `CryoTask.spec` set `--uac-admin`; new code enables token privileges (`SeIncreaseQuotaPrivilege`, `SeProfileSingleProcessPrivilege`) inside the elevated process and degrades gracefully if any call returns `STATUS_PRIVILEGE_NOT_HELD` (`0xC0000061`).
- **UI parity:** Preserve all 4 themes (`graphite`, `amber`, `sage`, `light`), stroke-only inline SVG icons (no OS emojis), and `setupMockApi()` browser preview mode in `app.js`.
- **Testing:** `pytest` is not installed in the workspace environment; use stdlib `unittest` (`python -m unittest discover -s tests -v`).
- **Build target:** Keep `CryoTask.spec` / `build.py` working (`python build.py` automatically includes all `.py` modules under `src/cryotask/`).

---

## Verified Baseline Audit (Current Codebase)

| Area | Already Exists | Verified Gap to Address |
| :--- | :--- | :--- |
| **Elevation** | `main.py:19-30` prompts UAC relaunch; `build.py:17` & `CryoTask.spec:38` set `--uac-admin`. | Token privileges `SeIncreaseQuotaPrivilege` & `SeProfileSingleProcessPrivilege` are never enabled via `AdjustTokenPrivileges`. |
| **RAM Trimming** | `core/process_manager.py:39-50` calls `psapi.EmptyWorkingSet(handle)` with explicit x64 `argtypes`/`restype`; `trim_group_with_savings` returns `(after_mb, freed_mb)`. | No `NtSetSystemInformation` calls (Standby, Low-Priority Standby, Modified List, File Cache, Page Combining, Kernel Working Set). |
| **RAM Telemetry** | `core/engine.py:48-63` returns `psutil.virtual_memory()` totals/used/available/%. | No breakdown of Standby Cache, Modified, Free/Zero, or Compressed pages. |
| **Auto-Rules** | `core/engine.py:322-389` runs `periodic_trim` and `ram_threshold` (auto-suspend only, with foreground skip). | `trim_all()` (`engine.py:217-227`) does **not** skip foreground PID or a user whitelist; no global auto-trim threshold or cooldown; no thrash detection. |
| **Tray & Exit** | `ui/web_window.py:111-175` creates static icon tray with Restore/Exit only. | No live RAM% badge icon, no tray Boost/Purge/Resume shortcuts, no global hotkey, no auto-resume on exit option. |
| **Disk Cleanup** | None. | No scan-first temp/cache/dump/Recycle Bin cleanup. |
| **Tests** | `tests/` does not exist yet. | No automated unit tests for storage, engine logic, ctypes structs, or cleaner safety filters. |

### Verified Windows API Constants & Struct Layouts (x64)

- `SystemMemoryListInformation = 80` (`0x50`)
- `SYSTEM_MEMORY_LIST_COMMAND`:
  - `MemoryEmptyWorkingSets = 2`
  - `MemoryFlushModifiedList = 3`
  - `MemoryPurgeStandbyList = 4`
  - `MemoryPurgeLowPriorityStandbyList = 5`
- `SystemCombinePhysicalMemoryInformation = 130` (`0x82`) with `MEMORY_COMBINE_INFORMATION_EX` (`Handle: HANDLE`, `PagesCombined: c_size_t`, `Flags: DWORD`).
- `SYSTEM_MEMORY_LIST_INFORMATION` (176 bytes / `0xB0` on x64): 5 × `c_size_t` scalars (`ZeroPageCount`, `FreePageCount`, `ModifiedPageCount`, `ModifiedNoWritePageCount`, `BadPageCount`), `PageCountByPriority[8]`, `RepurposedPagesByPriority[8]`, `ModifiedPageCountPageFile`.
- System File Cache flush: documented `kernel32.SetSystemFileCacheSize(c_size_t(-1), c_size_t(-1), 0)` (internally invokes `NtSetSystemInformation(SystemFileCacheInformation)` and requires `SeIncreaseQuotaPrivilege`).
- `NTSTATUS` check: `status >= 0` (success) on signed `ctypes.c_long`; common privilege error is `STATUS_PRIVILEGE_NOT_HELD = -1073741727` (`0xC0000061` unsigned).

---

## File Structure Map

- **Create** `src/cryotask/core/win_memory.py` — Token privilege enabler, `NtQuerySystemInformation` memory-list reader, `NtSetSystemInformation` / `SetSystemFileCacheSize` purge wrappers, fullscreen foreground detector.
- **Create** `src/cryotask/core/disk_cleaner.py` — Safe scan-first target definitions, path-boundary validator, size scanner, and deletion executor (plus `SHEmptyRecycleBinW`).
- **Create** `src/cryotask/core/hotkeys.py` — Background `user32.RegisterHotKey` loop with clean unregister on exit.
- **Modify** `src/cryotask/persistence/storage.py` — Merge-on-load defaults for new rule/setting keys and `load_savings_history()` / `save_savings_history()`.
- **Modify** `src/cryotask/core/process_manager.py` — Add `get_foreground_process_name()` helper and allow `trim_all` callers to pass PID/name exclusion sets.
- **Modify** `src/cryotask/core/engine.py` — Add memory breakdown telemetry, `purge_memory_areas()`, `boost()`, foreground/whitelist-safe `trim_all()`, global auto-trim + cooldown, game/focus mode pause, savings history + thrash detection, and `shutdown()`.
- **Modify** `src/cryotask/ui/web_window.py` — Expose new `WebWindowAPI` methods, live RAM% tray icon + quick menu, hotkey registration, startup Task Scheduler toggle, and auto-resume-on-exit hook.
- **Modify** `src/cryotask/ui/web/index.html`, `app.js`, `style.css` — Add RAM breakdown strip, one-click **Boost** button & Memory Areas controls, **Cleanup** tab, expanded **Rules & Safety** panel (exclusions, auto-trim, cooldown, game mode, hotkey, startup, auto-resume), thrash badge in Processes, and `setupMockApi()` parity.
- **Create** `tests/test_win_memory.py`, `tests/test_storage.py`, `tests/test_engine_trim.py`, `tests/test_disk_cleaner.py` — Stdlib `unittest` suites with hardware-safe mocking for destructive calls.

---

## Phase 1: NT Native Memory Engine & Privilege Elevation

**Deliverable:** CryoTask enables required NT token privileges at startup, reads real Standby/Modified/Free memory breakdown, and executes individual Mem Reduct-grade purge commands with exact `NTSTATUS` reporting and reclaimed-MB deltas.

### Task 1.1: Create `src/cryotask/core/win_memory.py`

**Files:**
- Create: `src/cryotask/core/win_memory.py`
- Test: `tests/test_win_memory.py`

**Interfaces:**
- Produces:
  - `enable_memory_privileges() -> dict[str, bool]` (keys: `"increase_quota"`, `"profile_single_process"`)
  - `get_memory_list_breakdown() -> dict[str, float] | None` (keys: `zero_mb`, `free_mb`, `modified_mb`, `modified_no_write_mb`, `standby_mb`, `standby_low_priority_mb`, `bad_mb`)
  - `purge_memory_area(area: str) -> dict` where `area` is one of `"working_sets"`, `"standby_low"`, `"standby_full"`, `"modified"`, `"file_cache"`, `"combine_pages"`; returns `{"ok": bool, "area": str, "status": int, "error": str | None, "pages_combined": int}`
  - `purge_memory_areas(areas: list[str]) -> dict` returning `{"results": list[dict], "before": dict | None, "after": dict | None, "reclaimed_mb": float}`
  - `is_foreground_fullscreen() -> bool`

- [ ] **Step 1: Write failing unit tests in `tests/test_win_memory.py`**

```python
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

    def test_standby_sum_from_page_counts(self):
        info = win_memory.SYSTEM_MEMORY_LIST_INFORMATION()
        info.PageCountByPriority[0] = 256  # 1 MB at 4 KB/page
        info.PageCountByPriority[1] = 256  # 1 MB
        info.PageCountByPriority[5] = 512  # 2 MB
        info.ModifiedPageCount = 128       # 0.5 MB
        info.ZeroPageCount = 256
        info.FreePageCount = 256
        parsed = win_memory._breakdown_from_struct(info, page_size=4096)
        self.assertEqual(parsed["standby_low_priority_mb"], 1.0)
        self.assertEqual(parsed["standby_mb"], 4.0)
        self.assertEqual(parsed["modified_mb"], 0.5)
        self.assertEqual(parsed["free_mb"], 1.0)
        self.assertEqual(parsed["zero_mb"], 1.0)

    def test_purge_areas_computes_reclaimed_delta(self):
        before = {"standby_mb": 2000.0, "modified_mb": 200.0, "free_mb": 500.0, "zero_mb": 500.0, "standby_low_priority_mb": 800.0, "modified_no_write_mb": 0.0, "bad_mb": 0.0}
        after = {"standby_mb": 1100.0, "modified_mb": 200.0, "free_mb": 1400.0, "zero_mb": 500.0, "standby_low_priority_mb": 0.0, "modified_no_write_mb": 0.0, "bad_mb": 0.0}
        with patch.object(win_memory, "get_memory_list_breakdown", side_effect=[before, after]), \
             patch.object(win_memory, "purge_memory_area", return_value={"ok": True, "area": "standby_low", "status": 0, "error": None, "pages_combined": 0}):
            res = win_memory.purge_memory_areas(["standby_low"])
        self.assertEqual(res["reclaimed_mb"], 900.0)
        self.assertTrue(res["results"][0]["ok"])


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify failure**
Run: `python -m unittest tests/test_win_memory.py -v`
Expected: `ImportError` (`win_memory` does not exist).

- [ ] **Step 3: Implement `src/cryotask/core/win_memory.py`**
  - Define explicit `argtypes`/`restype` for:
    - `advapi32.OpenProcessToken`, `LookupPrivilegeValueW`, `AdjustTokenPrivileges`
    - `ntdll.NtQuerySystemInformation`, `ntdll.NtSetSystemInformation`
    - `kernel32.GetCurrentProcess`, `CloseHandle`, `GetSystemInfo`, `SetSystemFileCacheSize`
    - `user32.GetForegroundWindow`, `GetWindowRect`, `MonitorFromWindow`, `GetMonitorInfoW`, `GetDesktopWindow`, `GetShellWindow`
  - Define `LUID`, `LUID_AND_ATTRIBUTES`, `TOKEN_PRIVILEGES`, `SYSTEM_MEMORY_LIST_INFORMATION`, `MEMORY_COMBINE_INFORMATION_EX`.
  - Check `ctypes.get_last_error() == 1300` (`ERROR_NOT_ALL_ASSIGNED`) after `AdjustTokenPrivileges` so partial privilege grants are reported accurately (note: `AdjustTokenPrivileges` returns `TRUE` even when it fails to assign a privilege).
  - Read `dwPageSize` from `GetSystemInfo` (default 4096) for `_breakdown_from_struct`.
  - Compute `reclaimed_mb` as `max(0.0, (after_free_zero - before_free_zero))` when both snapshots succeed.
  - Note: in `is_foreground_fullscreen()`, ignore `GetDesktopWindow()`, `GetShellWindow()`, minimized windows, and `WorkerW`/`Progman`; compare window rect against `MONITORINFO.rcMonitor`.

- [ ] **Step 4: Run test to verify pass**
Run: `python -m unittest tests/test_win_memory.py -v`
Expected: `OK` (4 tests passed).

- [ ] **Step 5: Commit**
`git add src/cryotask/core/win_memory.py tests/test_win_memory.py && git commit -m "feat: add NT native memory engine and privilege helper"`

---

### Task 1.2: Extend `storage.py` Schema (Backwards-Compatible)

**Files:**
- Modify: `src/cryotask/persistence/storage.py:72-108`
- Test: `tests/test_storage.py`

**Interfaces:**
- Produces:
  - `DEFAULT_RULES` dict containing existing `periodic_trim`, `ram_threshold` plus:
    - `"auto_trim": {"enabled": False, "threshold": 85, "cooldown_minutes": 5, "areas": ["standby_low"], "last_run": 0}`
    - `"memory_areas": {"standby_low": True, "standby_full": False, "modified": False, "file_cache": False, "combine_pages": False, "working_sets": False}`
    - `"exclusions": []`
    - `"safety": {"auto_resume_on_exit": True, "game_mode_pause_trim": True, "skip_foreground_on_trim_all": True}`
    - `"hotkey": {"enabled": False, "combo": "Ctrl+Alt+M"}`
    - `"run_at_startup": False`
  - `load_savings_history() -> list[dict]` and `save_savings_history(entries: list[dict]) -> None` (capped at last 200 entries in `%APPDATA%\CryoTask\savings_history.json`).

- [ ] **Step 1: Write failing tests in `tests/test_storage.py`**
  - Verify legacy `scheduled_actions.json` containing only `{"periodic_trim": {...}, "ram_threshold": {...}}` loads cleanly with all new keys filled from defaults and original values preserved.
  - Verify `savings_history` round-trips and truncates to 200 items.

- [ ] **Step 2: Run test to verify failure**
Run: `python -m unittest tests/test_storage.py -v`

- [ ] **Step 3: Implement deep-merge defaults and savings history helpers in `src/cryotask/persistence/storage.py`**
  - Use a small `_merge_defaults(data, defaults)` helper so partial dicts (e.g., an existing `auto_trim` missing `cooldown_minutes`) are filled without overwriting user values.
  - Reuse `_atomic_write_json` for `SAVINGS_FILE`.

- [ ] **Step 4: Run test to verify pass**
Run: `python -m unittest tests/test_storage.py -v`

- [ ] **Step 5: Commit**
`git add src/cryotask/persistence/storage.py tests/test_storage.py && git commit -m "feat: extend rules schema and add savings history storage"`

---

### Task 1.3: Wire Privilege Status & Memory Breakdown into `CryoEngine`

**Files:**
- Modify: `src/cryotask/core/engine.py:13-63`
- Test: `tests/test_engine_trim.py`

**Interfaces:**
- Consumes: `win_memory.enable_memory_privileges`, `win_memory.get_memory_list_breakdown`, `win_memory.purge_memory_areas`
- Produces:
  - `engine.privileges` (`dict[str, bool]`) initialized in `CryoEngine.__init__()`
  - `engine.get_system_stats()` adds `"mem_breakdown": dict | None` and `"privileges": dict[str, bool]`
  - `engine.purge_memory(areas: list[str] | None = None) -> dict` (uses `rules["memory_areas"]` enabled keys when `areas` is `None`)

- [ ] **Step 1: Write failing tests in `tests/test_engine_trim.py`** for `get_system_stats()` including `mem_breakdown`/`privileges` and `purge_memory()` respecting enabled areas in `rules["memory_areas"]`.
- [ ] **Step 2: Run test** (`python -m unittest tests/test_engine_trim.py -v`) and verify failure.
- [ ] **Step 3: Update `CryoEngine.__init__`, `get_system_stats`, and add `purge_memory`** (record reclaimed MB to savings history if `> 0`).
- [ ] **Step 4: Run tests** (`python -m unittest discover -s tests -v`) and verify pass.
- [ ] **Step 5: Smoke-test live on Windows (read-only breakdown)**
Run: `python -c "from src.cryotask.core.win_memory import enable_memory_privileges, get_memory_list_breakdown; print(enable_memory_privileges()); print(get_memory_list_breakdown())"`
Expected: prints privilege booleans and non-negative MB values (note: full privileges require an elevated shell; non-elevated should return `False` without crashing).
- [ ] **Step 6: Commit**
`git add src/cryotask/core/engine.py tests/test_engine_trim.py && git commit -m "feat: integrate NT memory breakdown and area purge in engine"`

---

## Phase 2: Smart Trimming, Anti-Thrashing, Boost & UI Telemetry

**Deliverable:** Foreground-safe and whitelist-safe `trim_all()`, one-click **Boost** combining working-set trim + NT standby purge, global auto-trim with cooldown, RAM breakdown telemetry strip, and Memory Areas controls in the UI.

### Task 2.1: Foreground Guard, Exclusions & `boost()` in `CryoEngine`

**Files:**
- Modify: `src/cryotask/core/process_manager.py:72-82` (add `get_foreground_process_name()`)
- Modify: `src/cryotask/core/engine.py:217-227` and `322-389`
- Test: `tests/test_engine_trim.py`

**Interfaces:**
- Produces:
  - `ProcessManager.get_foreground_process_name() -> str | None`
  - `engine.trim_all(safe_mode=True, skip_foreground=None) -> dict` returning `{"success": True, "count": int, "skipped": int, "freed_mb": float}`
  - `engine.boost(safe_mode=True, areas=None) -> dict` returning `{"success": True, "trimmed_count": int, "skipped": int, "working_set_freed_mb": float, "standby_reclaimed_mb": float, "total_freed_mb": float, "area_results": list[dict]}`
  - Global `auto_trim` block in `_scheduler_loop()` honoring `enabled`, `threshold`, `cooldown_minutes`, `areas`, and `game_mode_pause_trim`.

- [ ] **Step 1: Write failing tests in `tests/test_engine_trim.py`**
  - `trim_all()` skips the active foreground process when `safety.skip_foreground_on_trim_all` is `True`.
  - `trim_all()` skips names in `rules["exclusions"]` (case-insensitive).
  - `boost()` calls `trim_all()` then `purge_memory()` and sums both freed values.
  - `_scheduler_loop()` auto-trim respects `cooldown_minutes` and skips when `is_foreground_fullscreen()` returns `True` and `game_mode_pause_trim` is enabled.

- [ ] **Step 2: Run test to verify failure** (`python -m unittest tests/test_engine_trim.py -v`).
- [ ] **Step 3: Implement changes** in `process_manager.py` and `engine.py`.
  - Keep `periodic_trim` also honoring `game_mode_pause_trim` (skip when fullscreen game active) and `exclusions`.
  - Reuse a single `_run_auto_trim_if_due(current_time)` helper called from `_scheduler_loop()`.
- [ ] **Step 4: Run tests** (`python -m unittest discover -s tests -v`) and verify pass.
- [ ] **Step 5: Commit**
`git add src/cryotask/core/process_manager.py src/cryotask/core/engine.py tests/test_engine_trim.py && git commit -m "feat: add foreground-safe trim, exclusions, boost, and auto-trim cooldown"`

---

### Task 2.2: Expose Phase 1–2 Methods in `WebWindowAPI`

**Files:**
- Modify: `src/cryotask/ui/web_window.py:16-108`

**Interfaces:**
- Produces on `WebWindowAPI`:
  - `boost(safe_mode=True, areas=None)`
  - `purge_memory(areas=None)`
  - `get_memory_breakdown()`
  - `get_savings_history()`

- [ ] **Step 1: Add the 4 thin `try/except` wrappers** matching the existing `trim_all()` pattern in `web_window.py`.
- [ ] **Step 2: Verify import & signature check**
Run: `python -c "from src.cryotask.ui.web_window import WebWindowAPI; print([m for m in ['boost','purge_memory','get_memory_breakdown','get_savings_history'] if hasattr(WebWindowAPI, m)])"`
Expected: all 4 method names printed.
- [ ] **Step 3: Commit**
`git add src/cryotask/ui/web_window.py && git commit -m "feat: expose boost, purge_memory, and breakdown APIs to webview"`

---

### Task 2.3: Dashboard Breakdown Strip, One-Click Boost & Memory Areas UI

**Files:**
- Modify: `src/cryotask/ui/web/index.html` (header button + KPI memory card + Rules & Safety tab)
- Modify: `src/cryotask/ui/web/app.js` (handlers, rendering, `setupMockApi()`)
- Modify: `src/cryotask/ui/web/style.css` (theme-variable-based styles only—zero hardcoded colors that break `light` Paper theme)

- [ ] **Step 1: Add header `Boost` button** next to `Trim All` calling `apiCall('boost', state.safeMode)` and displaying a breakdown toast (e.g., `"Freed 1.8 GB (1.2 GB working set + 612 MB standby)"`).
- [ ] **Step 2: Add segmented RAM breakdown bar & mini-legend** inside the Dashboard Memory KPI card (`In Use`, `Standby`, `Modified`, `Free`), hidden cleanly if `mem_breakdown` is `null`.
- [ ] **Step 3: Add Rules & Safety panels** for:
  - **Memory Cleaning Areas** (checkbox toggles mapped to `rules.memory_areas`, with brief risk tag: *Safe* on `standby_low`, *Deep* on `standby_full`/`modified`/`file_cache`/`combine_pages`, plus a **Purge Selected Now** button).
  - **Global Auto-Trim** (toggle, threshold slider 60–95%, cooldown minutes input 1–60, default `standby_low`).
  - **Exclusion List** (chip list + dropdown/input to exclude games/DAWs/IDEs from `Trim All` and auto-trim).
- [ ] **Step 4: Mirror new APIs in `setupMockApi()`** in `app.js` so `index.html` works standalone in a browser.
- [ ] **Step 5: Verify visually in browser preview** (check all 4 themes: Graphite, Amber, Sage, Paper; check keyboard accessibility and empty/error states).
- [ ] **Step 6: Commit**
`git add src/cryotask/ui/web/index.html src/cryotask/ui/web/app.js src/cryotask/ui/web/style.css && git commit -m "feat: add Boost button, RAM breakdown bar, and auto-trim/exclusion UI"`

---

## Phase 3: Live RAM% Tray Meter, Global Hotkey & Safety Polish

**Deliverable:** Color-coded live RAM% tray icon with one-click Boost/Purge/Resume menu, customizable global hotkey (`RegisterHotKey`), auto-resume-on-exit safety guard, and optional Start with Windows (elevated Task Scheduler entry).

### Task 3.1: Create `src/cryotask/core/hotkeys.py`

**Files:**
- Create: `src/cryotask/core/hotkeys.py`
- Test: `tests/test_hotkeys.py`

**Interfaces:**
- Produces:
  - `parse_hotkey(combo: str) -> tuple[int, int]` (returns `(modifiers, vk_code)` using `MOD_CONTROL=0x2`, `MOD_ALT=0x1`, `MOD_SHIFT=0x4`, `MOD_WIN=0x8`; raises `ValueError` on invalid string)
  - `GlobalHotkeyManager(on_trigger: Callable[[], None])` with `.register(combo: str) -> bool`, `.unregister() -> None`, `.stop() -> None`

- [ ] **Step 1: Write failing tests in `tests/test_hotkeys.py`** testing valid parsing (`"Ctrl+Alt+M"`, `"Ctrl+Shift+F9"`), case-insensitivity, and `ValueError` on empty/missing base key.
- [ ] **Step 2: Run test to verify failure.**
- [ ] **Step 3: Implement `GlobalHotkeyManager`** running a daemon thread with `user32.PeekMessageW`/`GetMessageW` loop (`WM_HOTKEY = 0x0312`) and `PostThreadMessageW(..., WM_QUIT, ...)` for instant clean shutdown.
- [ ] **Step 4: Run test to verify pass.**
- [ ] **Step 5: Commit**
`git add src/cryotask/core/hotkeys.py tests/test_hotkeys.py && git commit -m "feat: add zero-dependency Windows global hotkey manager"`

---

### Task 3.2: Upgrade System Tray, Exit Safety & Startup Toggle in `web_window.py`

**Files:**
- Modify: `src/cryotask/ui/web_window.py:111-216`
- Modify: `src/cryotask/core/engine.py` (add `shutdown()` method that honors `rules["safety"]["auto_resume_on_exit"]`)

- [ ] **Step 1: Live RAM% tray icon renderer** using `PIL.ImageDraw` on a 64×64 canvas:
  - Background color scales by threshold: green (`<70%`), amber (`70–84%`), red (`>=85%`).
  - Crisp centered two-digit RAM% text with fallback to `assets/app_icon.ico` if font/draw fails.
  - Updater daemon thread ticks every 2 seconds (stops cleanly on `force_exit`).
  - Update tooltip text to `"CryoTask — RAM 64% (10.2 / 16.0 GB)"`.
- [ ] **Step 2: Expand `pystray.Menu`**:
  - `Restore CryoTask` (default)
  - `Quick Boost` (runs `engine.boost()` in worker thread + optional tray notification `tray_icon.notify(...)`)
  - `Purge Standby (Low-Priority)`
  - `Resume All Suspended`
  - Separator + `Exit`
- [ ] **Step 3: Wire `GlobalHotkeyManager`** to trigger `engine.boost()` on hotkey press and re-register when `save_rules()` changes `rules["hotkey"]`.
- [ ] **Step 4: Add `engine.shutdown()`** called from `exit_application()`: if `rules["safety"]["auto_resume_on_exit"]` is `True` and `self.suspended_apps` is non-empty, call `self.resume_all()`.
- [ ] **Step 5: Add Start with Windows helper** (`set_run_at_startup(enabled: bool) -> dict`) using `schtasks.exe /Create /TN "CryoTask" /TR "\"<exe>\" --minimized" /SC ONLOGON /RL HIGHEST /F` and `/Delete /TN "CryoTask" /F` (support `--minimized` flag in `web_window.py` to start hidden in tray). Only run `schtasks` for frozen exe or show clear message when running from dev script.
- [ ] **Step 6: Run unit tests & commit.**
`git add src/cryotask/core/engine.py src/cryotask/ui/web_window.py && git commit -m "feat: add live RAM% tray icon, quick actions, hotkey, and exit safety"`

---

### Task 3.3: Add Safety, Hotkey & Startup Controls to `Rules & Safety` UI

**Files:**
- Modify: `src/cryotask/ui/web/index.html`, `app.js`, `style.css`

- [ ] **Step 1:** Add switches in Rules & Safety for `Auto-resume suspended apps on exit`, `Game/Focus Mode (pause auto-trim while fullscreen)`, `Skip foreground window on Trim All`, `Global Hotkey` (enable + combo selector/input), and `Launch at Windows sign-in (elevated)`.
- [ ] **Step 2:** Wire `save_rules` and new `set_run_at_startup` API (+ `setupMockApi()`).
- [ ] **Step 3:** Verify in browser preview and commit.
`git add src/cryotask/ui/web/index.html src/cryotask/ui/web/app.js src/cryotask/ui/web/style.css && git commit -m "feat: add hotkey, startup, game mode, and exit safety controls"`

---

## Phase 4: Scan-First Safe Disk Cleanup (PC Manager Parity)

**Deliverable:** A new **Cleanup** tab that scans and previews exact reclaimable bytes by category before deleting anything, with zero registry tampering and strict path-boundary checks.

### Task 4.1: Create `src/cryotask/core/disk_cleaner.py`

**Files:**
- Create: `src/cryotask/core/disk_cleaner.py`
- Test: `tests/test_disk_cleaner.py`

**Categories (safe, transient only):**
1. `user_temp` (default checked) — `%TEMP%`
2. `windows_temp` (default checked) — `%WINDIR%\Temp`
3. `browser_cache` (default checked) — Edge/Chrome/Brave `User Data\Default\Cache\Cache_Data` + `Code Cache`, Firefox `Profiles\*\cache2\entries`
4. `crash_dumps` (default checked) — `%LOCALAPPDATA%\CrashDumps`, `%WINDIR%\Minidump`
5. `recycle_bin` (default unchecked) — queried via `SHQueryRecycleBinW`, emptied via `SHEmptyRecycleBinW` (`SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND`)
6. `windows_update` (default unchecked, Admin) — `%WINDIR%\SoftwareDistribution\Download`
7. `shader_cache` (default unchecked) — `%LOCALAPPDATA%\D3DSCache`, `%LOCALAPPDATA%\NVIDIA\DXCache`, `%LOCALAPPDATA%\AMD\DxCache`

**Interfaces:**
- Produces:
  - `scan_cleanup_targets() -> list[dict]` (each: `{"id", "label", "description", "default_selected", "requires_admin", "bytes", "file_count", "mb"}`)
  - `clean_targets(target_ids: list[str], min_age_hours: int = 24) -> dict` (each category reports `freed_bytes`, `freed_mb`, `deleted_count`, `skipped_locked_count`, `error`; overall reports `total_freed_mb`)

- [ ] **Step 1: Write failing tests in `tests/test_disk_cleaner.py`**
  - Verify `scan_cleanup_targets()` computes exact byte totals inside a temp fixture directory.
  - Verify `clean_targets()` deletes files older than `min_age_hours` and skips newer files + locked files gracefully.
  - Verify path traversal / symlink-outside-root guard refuses to delete files whose resolved path is outside its configured target root.
- [ ] **Step 2: Run test to verify failure.**
- [ ] **Step 3: Implement `disk_cleaner.py`**
  - Default `min_age_hours=24` for temp files (so active installers/app locks aren't disturbed); `0` for Recycle Bin and browser cache when explicitly selected.
  - Use `os.path.realpath()` containment check before every `os.unlink`/`shutil.rmtree` and skip reparse points/symlinks.
  - Never raise on `PermissionError`/`OSError` for in-use files—increment `skipped_locked_count`.
- [ ] **Step 4: Run test to verify pass.**
- [ ] **Step 5: Commit**
`git add src/cryotask/core/disk_cleaner.py tests/test_disk_cleaner.py && git commit -m "feat: add scan-first safe disk cleaner module"`

---

### Task 4.2: Expose Cleanup APIs & Add `Cleanup` Tab in WebView UI

**Files:**
- Modify: `src/cryotask/ui/web_window.py` (add `scan_cleanup()` and `run_cleanup(target_ids, min_age_hours=24)`)
- Modify: `src/cryotask/ui/web/index.html`, `app.js`, `style.css`

- [ ] **Step 1:** Add `Cleanup` nav item to sidebar between `Presets` and `Rules & Safety` with stroke-only trash/sparkle SVG icon.
- [ ] **Step 2:** Build scan-first workflow:
  - Initial state: **Scan Now** button + brief safety note (*"Scans temporary caches only. Never touches registry or personal files."*).
  - After scan: list of categories with checkboxes (pre-checked only for `default_selected`), file count, MB/GB size, and Admin tag where applicable.
  - **Clean Selected** button with inline confirmation summary showing total selected size; displays per-category result (`Freed X MB · Y in-use files skipped`).
- [ ] **Step 3:** Add mock handlers in `setupMockApi()`.
- [ ] **Step 4:** Verify visually in all 4 themes and commit.
`git add src/cryotask/ui/web_window.py src/cryotask/ui/web/index.html src/cryotask/ui/web/app.js src/cryotask/ui/web/style.css && git commit -m "feat: add scan-first Cleanup tab and API bridge"`

---

## Phase 5: Savings History, Thrash Detection & Release Verification

**Deliverable:** Users see real historical savings, get warned when a periodically trimmed app immediately re-allocates (thrash detection), and pass full unit test + PyInstaller packaging checks.

### Task 5.1: Thrash Detection & Session Savings Summary

**Files:**
- Modify: `src/cryotask/core/engine.py`
- Modify: `src/cryotask/ui/web/app.js`, `index.html`, `style.css`
- Test: `tests/test_engine_trim.py`

- [ ] **Step 1: Implement lightweight churn tracker in `CryoEngine`**:
  - When `trim_process_with_savings(app_name)` or periodic trim frees `> 20 MB`, record `(timestamp, before_mb, after_mb)` in memory (`self._trim_samples[app_name]`).
  - On the next `get_process_list()` call 15–60s later, if the app regained `>= 80%` of the freed MB, mark `app_name` as `"high_churn": True` (flag decays after 30 minutes).
  - Expose `high_churn: bool` per process row and a compact **Session Freed** total on the Dashboard / Savings History drawer.
- [ ] **Step 2: Write unit test** verifying a simulated trim + immediate rebound flags `high_churn = True`, while staying trimmed keeps it `False`.
- [ ] **Step 3: Show subtle amber `High churn` indicator badge** with tooltip (*"Re-allocated quickly after trimming — consider removing periodic trim"*) in the Processes table.
- [ ] **Step 4: Run full test suite & commit.**
`python -m unittest discover -s tests -v`
`git add src/cryotask/core/engine.py src/cryotask/ui/web/index.html src/cryotask/ui/web/app.js src/cryotask/ui/web/style.css tests/test_engine_trim.py && git commit -m "feat: add thrash detection and session savings history"`

---

### Task 5.2: Full Verification & PyInstaller Build Check

**Files:**
- Modify: `readme.md` (document Boost, NT Memory Cleaning Areas, Cleanup tab, Global Hotkey, and Anti-Thrash protections)
- Verify: `CryoTask.spec` / `build.py`

- [ ] **Step 1: Run complete unit test suite**
Run: `python -m unittest discover -s tests -v`
Expected: all tests pass with 0 errors.
- [ ] **Step 2: Syntax/import check on all core & UI Python modules**
Run: `python -m compileall -q src tests`
Expected: exit code 0.
- [ ] **Step 3: Build standalone executable**
Run: `python build.py`
Expected: `dist/CryoTask.exe` builds cleanly with `--uac-admin` and bundles `src/cryotask/ui/web/` and `assets/`.
- [ ] **Step 4: Manual elevated QA checklist**
  - Launch `dist/CryoTask.exe` as Administrator and verify privilege badge shows both `SeIncreaseQuotaPrivilege` and `SeProfileSingleProcessPrivilege` active.
  - Verify Dashboard RAM breakdown (`In Use`, `Standby`, `Modified`, `Free`) updates live and matches Windows Task Manager Performance tab within rounding margin.
  - Click **Boost** → verify foreground app is untouched, toast splits working-set vs. standby reclaimed MB.
  - Test tray live RAM% icon readability, right-click `Quick Boost`, `Global Hotkey`, and exit auto-resume with one dummy suspended app (e.g., `notepad.exe`).
  - Run **Cleanup → Scan Now**, verify nothing deletes on scan, uncheck/check categories, clean `%TEMP%` test file older than 24h, verify newer test file is untouched.
  - Toggle all 4 themes (`Graphite`, `Amber`, `Sage`, `Paper`) for contrast.
- [ ] **Step 5: Commit docs**
`git add readme.md && git commit -m "docs: update README for NT memory engine, boost, and safe cleanup"`
