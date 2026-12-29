import ctypes
import sys
import threading
from ctypes import wintypes
from typing import Callable, Optional

MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_WIN = 0x0008

WM_HOTKEY = 0x0312
WM_QUIT = 0x0012

_MODIFIER_ALIASES = {
    "alt": MOD_ALT,
    "ctrl": MOD_CONTROL,
    "control": MOD_CONTROL,
    "shift": MOD_SHIFT,
    "win": MOD_WIN,
    "super": MOD_WIN,
}

_SPECIAL_KEYS = {
    "SPACE": 0x20,
    "ENTER": 0x0D,
    "TAB": 0x09,
    "HOME": 0x24,
    "END": 0x23,
    "PGUP": 0x21,
    "PGDN": 0x22,
    "INSERT": 0x2D,
    "DELETE": 0x2E,
}

_IS_WINDOWS = sys.platform == "win32"

if _IS_WINDOWS:
    _user32 = ctypes.WinDLL("user32", use_last_error=True)
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    _user32.RegisterHotKey.argtypes = [
        wintypes.HWND,
        ctypes.c_int,
        wintypes.UINT,
        wintypes.UINT,
    ]
    _user32.RegisterHotKey.restype = wintypes.BOOL

    _user32.UnregisterHotKey.argtypes = [wintypes.HWND, ctypes.c_int]
    _user32.UnregisterHotKey.restype = wintypes.BOOL

    _user32.GetMessageW.argtypes = [
        ctypes.POINTER(wintypes.MSG),
        wintypes.HWND,
        wintypes.UINT,
        wintypes.UINT,
    ]
    _user32.GetMessageW.restype = wintypes.BOOL

    _user32.PostThreadMessageW.argtypes = [
        wintypes.DWORD,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    _user32.PostThreadMessageW.restype = wintypes.BOOL

    _kernel32.GetCurrentThreadId.argtypes = []
    _kernel32.GetCurrentThreadId.restype = wintypes.DWORD
else:
    _user32 = None
    _kernel32 = None


def parse_hotkey(combo: str) -> tuple[int, int]:
    """Parse a hotkey string (e.g. 'Ctrl+Alt+M') into (modifiers, vk_code)."""
    if not isinstance(combo, str) or not combo.strip():
        raise ValueError("Hotkey combo must be a non-empty string.")

    modifiers = 0
    vk_code: Optional[int] = None

    for raw_part in combo.split("+"):
        part = raw_part.strip()
        if not part:
            raise ValueError(f"Invalid hotkey combo (empty token): {combo!r}")

        lower = part.lower()
        if lower in _MODIFIER_ALIASES:
            modifiers |= _MODIFIER_ALIASES[lower]
            continue

        upper = part.upper()
        resolved_vk: Optional[int] = None

        if len(upper) == 1 and "A" <= upper <= "Z":
            resolved_vk = ord(upper)
        elif len(upper) == 1 and "0" <= upper <= "9":
            resolved_vk = ord(upper)
        elif upper.startswith("F") and upper[1:].isdigit():
            num = int(upper[1:])
            if 1 <= num <= 24:
                resolved_vk = 0x70 + (num - 1)
        elif upper in _SPECIAL_KEYS:
            resolved_vk = _SPECIAL_KEYS[upper]

        if resolved_vk is None:
            raise ValueError(f"Unknown key or modifier {part!r} in hotkey: {combo!r}")

        if vk_code is not None:
            raise ValueError(f"Multiple non-modifier keys in hotkey: {combo!r}")

        vk_code = resolved_vk

    if modifiers == 0:
        raise ValueError(f"Hotkey must include at least one modifier: {combo!r}")
    if vk_code is None:
        raise ValueError(f"Hotkey is missing a non-modifier key: {combo!r}")

    return modifiers, vk_code


class GlobalHotkeyManager:
    """Manages a single Windows global hotkey on a dedicated message-loop thread."""

    _HOTKEY_ID = 1

    def __init__(self, on_trigger: Callable[[], None]):
        self._on_trigger = on_trigger
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._thread_id: Optional[int] = None

    def register(self, combo: str) -> bool:
        """Unregister any existing hotkey and register the given combo."""
        self.unregister()

        if not _IS_WINDOWS or _user32 is None or _kernel32 is None:
            return False

        modifiers, vk_code = parse_hotkey(combo)
        ready = threading.Event()
        result = {"ok": False}

        def _loop() -> None:
            thread_id = _kernel32.GetCurrentThreadId()
            registered = False
            try:
                registered = bool(
                    _user32.RegisterHotKey(None, self._HOTKEY_ID, modifiers, vk_code)
                )
                result["ok"] = registered
                if registered:
                    with self._lock:
                        self._thread_id = thread_id
                ready.set()

                if not registered:
                    return

                msg = wintypes.MSG()
                while True:
                    ret = _user32.GetMessageW(ctypes.byref(msg), None, 0, 0)
                    if ret <= 0:
                        break
                    if msg.message == WM_HOTKEY and msg.wParam == self._HOTKEY_ID:
                        worker = threading.Thread(
                            target=self._on_trigger,
                            daemon=True,
                        )
                        worker.start()
            finally:
                if registered:
                    _user32.UnregisterHotKey(None, self._HOTKEY_ID)
                with self._lock:
                    if self._thread_id == thread_id:
                        self._thread_id = None
                ready.set()

        thread = threading.Thread(target=_loop, daemon=True)
        with self._lock:
            self._thread = thread
        thread.start()
        ready.wait(timeout=2.0)

        if not result["ok"]:
            thread.join(timeout=1.0)
            with self._lock:
                if self._thread is thread:
                    self._thread = None
            return False

        return True

    def unregister(self) -> None:
        """Post WM_QUIT to the hotkey thread and wait briefly for it to exit."""
        with self._lock:
            thread = self._thread
            thread_id = self._thread_id
            self._thread = None
            self._thread_id = None

        if _IS_WINDOWS and _user32 is not None and thread_id is not None:
            _user32.PostThreadMessageW(thread_id, WM_QUIT, 0, 0)

        if thread is not None and thread is not threading.current_thread():
            thread.join(timeout=1.5)

    def stop(self) -> None:
        """Alias for unregister()."""
        self.unregister()
