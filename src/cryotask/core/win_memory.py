"""Low-level Windows NT native memory management and privilege helpers.

Isolates ctypes bindings to advapi32, ntdll, kernel32, and user32 so the rest
of CryoTask can query standby/modified/free memory breakdowns, purge memory
lists, enable token privileges, and detect fullscreen foreground apps safely.
"""

from __future__ import annotations

import ctypes
from ctypes import wintypes

# --- Win32 / NT Constants ---
TOKEN_QUERY = 0x0008
TOKEN_ADJUST_PRIVILEGES = 0x0020
SE_PRIVILEGE_ENABLED = 0x00000002
ERROR_NOT_ALL_ASSIGNED = 1300

SE_INCREASE_QUOTA_NAME = "SeIncreaseQuotaPrivilege"
SE_PROFILE_SINGLE_PROCESS_NAME = "SeProfileSingleProcessPrivilege"

SYSTEM_MEMORY_LIST_INFORMATION_CLASS = 80  # 0x50
SYSTEM_COMBINE_PHYSICAL_MEMORY_INFORMATION_CLASS = 130  # 0x82

MEMORY_EMPTY_WORKING_SETS = 2
MEMORY_FLUSH_MODIFIED_LIST = 3
MEMORY_PURGE_STANDBY_LIST = 4
MEMORY_PURGE_LOW_PRIORITY_STANDBY_LIST = 5

STATUS_SUCCESS = 0
STATUS_PRIVILEGE_NOT_HELD = -1073741727  # 0xC0000061 signed

MONITOR_DEFAULTTONEAREST = 2

_BYTES_PER_MB = 1024 * 1024

_MEMORY_LIST_COMMANDS: dict[str, int] = {
    "working_sets": MEMORY_EMPTY_WORKING_SETS,
    "modified": MEMORY_FLUSH_MODIFIED_LIST,
    "standby_full": MEMORY_PURGE_STANDBY_LIST,
    "standby_low": MEMORY_PURGE_LOW_PRIORITY_STANDBY_LIST,
}

_IGNORED_WINDOW_CLASSES = frozenset({"WorkerW", "Progman"})


# --- Structures ---
class LUID(ctypes.Structure):
    _fields_ = [
        ("LowPart", wintypes.DWORD),
        ("HighPart", wintypes.LONG),
    ]


class LUID_AND_ATTRIBUTES(ctypes.Structure):
    _fields_ = [
        ("Luid", LUID),
        ("Attributes", wintypes.DWORD),
    ]


class TOKEN_PRIVILEGES(ctypes.Structure):
    _fields_ = [
        ("PrivilegeCount", wintypes.DWORD),
        ("Privileges", LUID_AND_ATTRIBUTES * 1),
    ]


class _PROCESSOR_ARCH_STRUCT(ctypes.Structure):
    _fields_ = [
        ("wProcessorArchitecture", wintypes.WORD),
        ("wReserved", wintypes.WORD),
    ]


class _SYSTEM_INFO_UNION(ctypes.Union):
    _fields_ = [
        ("dwOemId", wintypes.DWORD),
        ("s", _PROCESSOR_ARCH_STRUCT),
    ]


class SYSTEM_INFO(ctypes.Structure):
    _anonymous_ = ("u",)
    _fields_ = [
        ("u", _SYSTEM_INFO_UNION),
        ("dwPageSize", wintypes.DWORD),
        ("lpMinimumApplicationAddress", wintypes.LPVOID),
        ("lpMaximumApplicationAddress", wintypes.LPVOID),
        ("dwActiveProcessorMask", ctypes.c_size_t),
        ("dwNumberOfProcessors", wintypes.DWORD),
        ("dwProcessorType", wintypes.DWORD),
        ("dwAllocationGranularity", wintypes.DWORD),
        ("wProcessorLevel", wintypes.WORD),
        ("wProcessorRevision", wintypes.WORD),
    ]


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("rcMonitor", wintypes.RECT),
        ("rcWork", wintypes.RECT),
        ("dwFlags", wintypes.DWORD),
    ]


class SYSTEM_MEMORY_LIST_INFORMATION(ctypes.Structure):
    """Mirror of NT SYSTEM_MEMORY_LIST_INFORMATION (22 * c_size_t = 176 bytes on x64)."""

    _fields_ = [
        ("ZeroPageCount", ctypes.c_size_t),
        ("FreePageCount", ctypes.c_size_t),
        ("ModifiedPageCount", ctypes.c_size_t),
        ("ModifiedNoWritePageCount", ctypes.c_size_t),
        ("BadPageCount", ctypes.c_size_t),
        ("PageCountByPriority", ctypes.c_size_t * 8),
        ("RepurposedPagesByPriority", ctypes.c_size_t * 8),
        ("ModifiedPageCountPageFile", ctypes.c_size_t),
    ]


class MEMORY_COMBINE_INFORMATION_EX(ctypes.Structure):
    _fields_ = [
        ("Handle", wintypes.HANDLE),
        ("PagesCombined", ctypes.c_size_t),
        ("Flags", wintypes.DWORD),
    ]


# --- DLL Bindings ---
advapi32 = ctypes.WinDLL("advapi32.dll", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32.dll", use_last_error=True)
ntdll = ctypes.WinDLL("ntdll.dll")
user32 = ctypes.WinDLL("user32.dll", use_last_error=True)

# advapi32
advapi32.OpenProcessToken.argtypes = [
    wintypes.HANDLE,
    wintypes.DWORD,
    ctypes.POINTER(wintypes.HANDLE),
]
advapi32.OpenProcessToken.restype = wintypes.BOOL

advapi32.LookupPrivilegeValueW.argtypes = [
    wintypes.LPCWSTR,
    wintypes.LPCWSTR,
    ctypes.POINTER(LUID),
]
advapi32.LookupPrivilegeValueW.restype = wintypes.BOOL

advapi32.AdjustTokenPrivileges.argtypes = [
    wintypes.HANDLE,
    wintypes.BOOL,
    ctypes.POINTER(TOKEN_PRIVILEGES),
    wintypes.DWORD,
    ctypes.POINTER(TOKEN_PRIVILEGES),
    ctypes.POINTER(wintypes.DWORD),
]
advapi32.AdjustTokenPrivileges.restype = wintypes.BOOL

# ntdll
ntdll.NtQuerySystemInformation.argtypes = [
    ctypes.c_ulong,
    wintypes.LPVOID,
    ctypes.c_ulong,
    ctypes.POINTER(ctypes.c_ulong),
]
ntdll.NtQuerySystemInformation.restype = ctypes.c_long

ntdll.NtSetSystemInformation.argtypes = [
    ctypes.c_ulong,
    wintypes.LPVOID,
    ctypes.c_ulong,
]
ntdll.NtSetSystemInformation.restype = ctypes.c_long

# kernel32
kernel32.GetCurrentProcess.argtypes = []
kernel32.GetCurrentProcess.restype = wintypes.HANDLE

kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.CloseHandle.restype = wintypes.BOOL

kernel32.GetSystemInfo.argtypes = [ctypes.POINTER(SYSTEM_INFO)]
kernel32.GetSystemInfo.restype = None

kernel32.SetSystemFileCacheSize.argtypes = [
    ctypes.c_size_t,
    ctypes.c_size_t,
    wintypes.DWORD,
]
kernel32.SetSystemFileCacheSize.restype = wintypes.BOOL

# user32
user32.GetForegroundWindow.argtypes = []
user32.GetForegroundWindow.restype = wintypes.HWND

user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
user32.GetWindowRect.restype = wintypes.BOOL

user32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
user32.MonitorFromWindow.restype = wintypes.HANDLE

user32.GetMonitorInfoW.argtypes = [wintypes.HANDLE, ctypes.POINTER(MONITORINFO)]
user32.GetMonitorInfoW.restype = wintypes.BOOL

user32.GetDesktopWindow.argtypes = []
user32.GetDesktopWindow.restype = wintypes.HWND

user32.GetShellWindow.argtypes = []
user32.GetShellWindow.restype = wintypes.HWND

user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
user32.GetClassNameW.restype = ctypes.c_int

user32.IsIconic.argtypes = [wintypes.HWND]
user32.IsIconic.restype = wintypes.BOOL


def _format_ntstatus(status: int) -> str:
    """Format a signed NTSTATUS value as a readable error string."""
    unsigned = status & 0xFFFFFFFF
    if status == STATUS_PRIVILEGE_NOT_HELD or unsigned == 0xC0000061:
        return "STATUS_PRIVILEGE_NOT_HELD (0xC0000061): Administrator privileges required."
    return f"NTSTATUS 0x{unsigned:08X} ({status})"


def _get_page_size() -> int:
    try:
        sys_info = SYSTEM_INFO()
        kernel32.GetSystemInfo(ctypes.byref(sys_info))
        if sys_info.dwPageSize:
            return int(sys_info.dwPageSize)
    except Exception:
        pass
    return 4096


def _enable_single_privilege(token: wintypes.HANDLE, privilege_name: str) -> bool:
    luid = LUID()
    if not advapi32.LookupPrivilegeValueW(None, privilege_name, ctypes.byref(luid)):
        return False

    tp = TOKEN_PRIVILEGES()
    tp.PrivilegeCount = 1
    tp.Privileges[0].Luid = luid
    tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED

    ctypes.set_last_error(0)
    ok = advapi32.AdjustTokenPrivileges(
        token,
        False,
        ctypes.byref(tp),
        ctypes.sizeof(tp),
        None,
        None,
    )
    if not ok:
        return False
    return ctypes.get_last_error() != ERROR_NOT_ALL_ASSIGNED


def enable_memory_privileges() -> dict[str, bool]:
    """Attempt to enable SeIncreaseQuotaPrivilege and SeProfileSingleProcessPrivilege."""
    result = {
        "increase_quota": False,
        "profile_single_process": False,
    }
    token = wintypes.HANDLE()
    try:
        proc = kernel32.GetCurrentProcess()
        if not advapi32.OpenProcessToken(
            proc,
            TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
            ctypes.byref(token),
        ):
            return result
        try:
            result["increase_quota"] = _enable_single_privilege(
                token, SE_INCREASE_QUOTA_NAME
            )
            result["profile_single_process"] = _enable_single_privilege(
                token, SE_PROFILE_SINGLE_PROCESS_NAME
            )
        finally:
            kernel32.CloseHandle(token)
    except Exception:
        return result
    return result


def _breakdown_from_struct(
    info: SYSTEM_MEMORY_LIST_INFORMATION,
    page_size: int = 4096,
) -> dict[str, float]:
    """Convert raw NT page counts into rounded MB values."""
    scale = page_size / _BYTES_PER_MB
    standby_low_pages = int(info.PageCountByPriority[0])
    standby_total_pages = sum(int(p) for p in info.PageCountByPriority)
    return {
        "zero_mb": round(int(info.ZeroPageCount) * scale, 1),
        "free_mb": round(int(info.FreePageCount) * scale, 1),
        "modified_mb": round(int(info.ModifiedPageCount) * scale, 1),
        "modified_no_write_mb": round(int(info.ModifiedNoWritePageCount) * scale, 1),
        "standby_mb": round(standby_total_pages * scale, 1),
        "standby_low_priority_mb": round(standby_low_pages * scale, 1),
        "bad_mb": round(int(info.BadPageCount) * scale, 1),
    }


def get_memory_list_breakdown() -> dict[str, float] | None:
    """Query NT physical memory list counts; returns None if unavailable or denied."""
    try:
        info = SYSTEM_MEMORY_LIST_INFORMATION()
        return_len = ctypes.c_ulong(0)
        status = ntdll.NtQuerySystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION_CLASS,
            ctypes.byref(info),
            ctypes.sizeof(info),
            ctypes.byref(return_len),
        )
        if status < 0:
            return None
        return _breakdown_from_struct(info, page_size=_get_page_size())
    except Exception:
        return None


def purge_memory_area(area: str) -> dict:
    """Execute a single NT memory cleaning operation and return status details."""
    if area in _MEMORY_LIST_COMMANDS:
        cmd = ctypes.c_int(_MEMORY_LIST_COMMANDS[area])
        try:
            status = int(
                ntdll.NtSetSystemInformation(
                    SYSTEM_MEMORY_LIST_INFORMATION_CLASS,
                    ctypes.byref(cmd),
                    ctypes.sizeof(cmd),
                )
            )
            ok = status >= 0
            return {
                "ok": ok,
                "area": area,
                "status": status,
                "error": None if ok else _format_ntstatus(status),
                "pages_combined": 0,
            }
        except Exception as exc:
            return {
                "ok": False,
                "area": area,
                "status": -1,
                "error": str(exc),
                "pages_combined": 0,
            }

    if area == "file_cache":
        try:
            ctypes.set_last_error(0)
            ok = bool(
                kernel32.SetSystemFileCacheSize(
                    ctypes.c_size_t(-1),
                    ctypes.c_size_t(-1),
                    0,
                )
            )
            err_code = 0 if ok else ctypes.get_last_error()
            return {
                "ok": ok,
                "area": area,
                "status": 0 if ok else err_code,
                "error": None if ok else f"SetSystemFileCacheSize failed (WinError {err_code})",
                "pages_combined": 0,
            }
        except Exception as exc:
            return {
                "ok": False,
                "area": area,
                "status": -1,
                "error": str(exc),
                "pages_combined": 0,
            }

    if area == "combine_pages":
        try:
            info = MEMORY_COMBINE_INFORMATION_EX()
            status = int(
                ntdll.NtSetSystemInformation(
                    SYSTEM_COMBINE_PHYSICAL_MEMORY_INFORMATION_CLASS,
                    ctypes.byref(info),
                    ctypes.sizeof(info),
                )
            )
            ok = status >= 0
            return {
                "ok": ok,
                "area": area,
                "status": status,
                "error": None if ok else _format_ntstatus(status),
                "pages_combined": int(info.PagesCombined) if ok else 0,
            }
        except Exception as exc:
            return {
                "ok": False,
                "area": area,
                "status": -1,
                "error": str(exc),
                "pages_combined": 0,
            }

    return {
        "ok": False,
        "area": area,
        "status": -1,
        "error": f"Unknown memory area: {area}",
        "pages_combined": 0,
    }


def purge_memory_areas(areas: list[str]) -> dict:
    """Purge one or more memory areas and compute reclaimed free+zero MB."""
    before = get_memory_list_breakdown()
    results = [purge_memory_area(area) for area in areas]
    after = get_memory_list_breakdown()

    reclaimed_mb = 0.0
    if before is not None and after is not None:
        before_free_zero = before["free_mb"] + before["zero_mb"]
        after_free_zero = after["free_mb"] + after["zero_mb"]
        reclaimed_mb = round(max(0.0, after_free_zero - before_free_zero), 1)

    return {
        "results": results,
        "before": before,
        "after": after,
        "reclaimed_mb": reclaimed_mb,
    }


def is_foreground_fullscreen() -> bool:
    """Return True if the active foreground window covers its entire monitor."""
    try:
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return False
        if hwnd == user32.GetDesktopWindow() or hwnd == user32.GetShellWindow():
            return False
        if user32.IsIconic(hwnd):
            return False

        class_buf = ctypes.create_unicode_buffer(256)
        if user32.GetClassNameW(hwnd, class_buf, 256) > 0:
            if class_buf.value in _IGNORED_WINDOW_CLASSES:
                return False

        win_rect = wintypes.RECT()
        if not user32.GetWindowRect(hwnd, ctypes.byref(win_rect)):
            return False

        hmon = user32.MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST)
        if not hmon:
            return False

        mon_info = MONITORINFO()
        mon_info.cbSize = ctypes.sizeof(MONITORINFO)
        if not user32.GetMonitorInfoW(hmon, ctypes.byref(mon_info)):
            return False

        rc = mon_info.rcMonitor
        return (
            win_rect.left <= rc.left
            and win_rect.top <= rc.top
            and win_rect.right >= rc.right
            and win_rect.bottom >= rc.bottom
        )
    except Exception:
        return False
