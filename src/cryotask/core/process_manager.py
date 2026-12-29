import os
import psutil
import ctypes
import win32api
import win32process
import win32con
import win32gui
from collections import defaultdict

from src.cryotask.utils.constants import EXCLUDED_PROCESSES, CRITICAL_SYSTEM_PROCESSES

# --- Low Level Windows API ---
from ctypes import wintypes

psapi = ctypes.WinDLL('psapi.dll')
kernel32 = ctypes.WinDLL('kernel32.dll')
ntdll = ctypes.WinDLL('ntdll.dll')

PROCESS_SET_QUOTA = 0x0100
PROCESS_QUERY_INFORMATION = 0x0400
PROCESS_SUSPEND_RESUME = 0x0800

# Fix 64-bit pointer truncation by explicitly defining ctypes signatures
kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
kernel32.OpenProcess.restype = wintypes.HANDLE

kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.CloseHandle.restype = wintypes.BOOL

psapi.EmptyWorkingSet.argtypes = [wintypes.HANDLE]
psapi.EmptyWorkingSet.restype = wintypes.BOOL

ntdll.NtSuspendProcess.argtypes = [wintypes.HANDLE]
ntdll.NtSuspendProcess.restype = ctypes.c_long

ntdll.NtResumeProcess.argtypes = [wintypes.HANDLE]
ntdll.NtResumeProcess.restype = ctypes.c_long

def trim_pid(pid):
    try:
        handle = kernel32.OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_INFORMATION, False, pid)
        if not handle:
            return False
        try:
            result = psapi.EmptyWorkingSet(handle)
        finally:
            kernel32.CloseHandle(handle)
        return bool(result)
    except Exception:
        return False

def get_process_group_memory(proc_name):
    """Get total Private Working Set (USS) for a process group.
    Uses memory_full_info().uss which matches Task Manager's 'Memory' column
    (physical RAM exclusively held by the process). Falls back to rss on access denial."""
    total_mem = 0
    proc_name_lower = proc_name.lower()
    try:
        for p in psutil.process_iter(['name', 'pid']):
            try:
                p_name = p.info.get('name')
                if p_name and p_name.lower() == proc_name_lower:
                    try:
                        total_mem += p.memory_full_info().uss
                    except (psutil.AccessDenied, AttributeError):
                        total_mem += p.memory_info().rss
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
    except Exception:
        pass
    return round(total_mem / (1024 * 1024), 1)

def get_active_window_pid():
    """Get PID of the foreground window"""
    try:
        hwnd = win32gui.GetForegroundWindow()
        if hwnd:
            _, pid = win32process.GetWindowThreadProcessId(hwnd)
            return pid
    except Exception:
        pass
    return None

def _read_proc_mem(proc):
    try:
        return proc.memory_full_info().uss
    except (psutil.AccessDenied, AttributeError):
        return proc.memory_info().rss


class ProcessManager:
    @staticmethod
    def get_own_pid_tree():
        """Return this process's PID and all recursive child PIDs (including WebView2 host)."""
        own_pid = os.getpid()
        protected = {own_pid}
        try:
            current = psutil.Process(own_pid)
            for child in current.children(recursive=True):
                protected.add(child.pid)
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            pass
        return protected

    @staticmethod
    def trim_group_with_savings(proc_name, excluded_pids=None):
        """Trim a process group and return (new_memory_mb, freed_mb)."""
        proc_name_lower = proc_name.lower()
        protected = excluded_pids or set()
        matched_procs = []
        before_mem = 0
        try:
            for proc in psutil.process_iter(['name', 'pid']):
                try:
                    pid = proc.info['pid']
                    if pid in protected:
                        continue
                    p_name = proc.info.get('name')
                    if p_name and p_name.lower() == proc_name_lower:
                        try:
                            before_mem += _read_proc_mem(proc)
                        except (psutil.NoSuchProcess, psutil.AccessDenied):
                            pass
                        trim_pid(pid)
                        matched_procs.append(proc)
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
        except Exception:
            pass

        after_mem = 0
        for p in matched_procs:
            try:
                after_mem += _read_proc_mem(p)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue

        after_mb = round(after_mem / (1024 * 1024), 1)
        freed_mb = round(max(0, before_mem - after_mem) / (1024 * 1024), 1)
        return after_mb, freed_mb

    @staticmethod
    def trim_group(proc_name):
        after_mb, _ = ProcessManager.trim_group_with_savings(proc_name)
        return after_mb

    @staticmethod
    def get_process_group_memory(proc_name):
        return get_process_group_memory(proc_name)

    @staticmethod
    def toggle_group_state(proc_name, suspend_action, excluded_pids=None):
        success = False
        proc_name_lower = proc_name.lower()
        protected = excluded_pids or set()
        for p in psutil.process_iter(['pid', 'name']):
            try:
                pid = p.info['pid']
                if suspend_action and pid in protected:
                    continue
                p_name = p.info.get('name')
                if p_name and p_name.lower() == proc_name_lower:
                    handle = kernel32.OpenProcess(PROCESS_SUSPEND_RESUME, False, pid)
                    if handle:
                        try:
                            if suspend_action:
                                status = ntdll.NtSuspendProcess(handle)
                            else:
                                status = ntdll.NtResumeProcess(handle)
                            if status == 0:
                                success = True
                        finally:
                            kernel32.CloseHandle(handle)
            except Exception as e:
                print(f"Error toggling process group state for {proc_name}: {e}")
        return success

    @staticmethod
    def get_foreground_process_name() -> str | None:
        """Return the executable name of the active foreground window, or None."""
        try:
            pid = get_active_window_pid()
            if pid:
                return psutil.Process(pid).name()
        except Exception:
            pass
        return None

    @staticmethod
    def get_visible_windows_info():
        visible_map = {}
        def enum_window_callback(hwnd, _):
            if win32gui.IsWindowVisible(hwnd) and win32gui.GetWindowText(hwnd):
                _, pid = win32process.GetWindowThreadProcessId(hwnd)
                visible_map[pid] = True
        try: win32gui.EnumWindows(enum_window_callback, None)
        except: pass
        return visible_map
