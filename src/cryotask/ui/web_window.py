import os
import subprocess
import sys
import threading
import time
import psutil
import webview
import pystray
from PIL import Image, ImageDraw, ImageFont

from src.cryotask.core.disk_cleaner import scan_cleanup_targets, clean_targets
from src.cryotask.core.engine import CryoEngine
from src.cryotask.core.hotkeys import GlobalHotkeyManager
from src.cryotask.utils.helpers import resource_path

# Global reference to engine, window, tray, and hotkey manager for thread callbacks
engine = None
window = None
tray_icon = None
hotkey_mgr = None
force_exit = False


def _notify_tray(message: str, title: str = "CryoTask"):
    global tray_icon
    if tray_icon and hasattr(tray_icon, "notify"):
        try:
            tray_icon.notify(message, title)
        except Exception:
            pass


def _on_hotkey_boost():
    global engine
    if not engine:
        return
    try:
        res = engine.boost(safe_mode=True)
        freed = 0.0
        if isinstance(res, dict):
            freed = res.get("freed_mb", res.get("total_freed_mb", 0.0)) or 0.0
        _notify_tray(f"Quick Boost complete — freed {freed:.1f} MB.")
    except Exception as e:
        _notify_tray(f"Quick Boost failed: {e}")


def _sync_hotkey(rules):
    global hotkey_mgr
    if hotkey_mgr is None:
        hotkey_mgr = GlobalHotkeyManager(_on_hotkey_boost)

    hk_cfg = (rules or {}).get("hotkey", {}) if isinstance(rules, dict) else {}
    if hk_cfg.get("enabled"):
        combo = hk_cfg.get("combo", "Ctrl+Alt+B")
        try:
            hotkey_mgr.register(combo)
        except Exception:
            pass
    else:
        try:
            hotkey_mgr.unregister()
        except Exception:
            pass


def set_run_at_startup(enabled: bool) -> dict:
    if not getattr(sys, "frozen", False):
        return {
            "success": False,
            "message": "Startup task requires the packaged CryoTask.exe build.",
        }

    if enabled:
        cmd = [
            "schtasks.exe",
            "/Create",
            "/TN",
            "CryoTask",
            "/TR",
            f'"{sys.executable}" --minimized',
            "/SC",
            "ONLOGON",
            "/RL",
            "HIGHEST",
            "/F",
        ]
    else:
        cmd = [
            "schtasks.exe",
            "/Delete",
            "/TN",
            "CryoTask",
            "/F",
        ]

    try:
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            creationflags=creationflags,
        )
        if res.returncode == 0:
            msg = (
                "Startup task enabled."
                if enabled
                else "Startup task removed."
            )
            return {"success": True, "message": msg}
        err = (res.stderr or res.stdout or "").strip() or f"schtasks exited with code {res.returncode}"
        return {"success": False, "message": err}
    except (subprocess.SubprocessError, OSError) as e:
        return {"success": False, "message": str(e)}


def render_ram_icon(percent: int) -> Image.Image:
    try:
        pct = int(round(float(percent)))
    except Exception:
        pct = -1

    if pct < 0:
        bg = (24, 134, 88, 255)
        label = "!"
    elif pct < 70:
        bg = (24, 134, 88, 255)
        label = str(max(0, pct))
    elif pct < 85:
        bg = (204, 138, 24, 255)
        label = str(pct)
    else:
        bg = (196, 56, 56, 255)
        label = "!" if pct >= 100 else str(min(99, pct))

    size = 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=14, fill=bg)

    font = None
    for font_name in ("arialbd.ttf", "segoeui.ttf"):
        try:
            font = ImageFont.truetype(font_name, 32)
            break
        except Exception:
            continue
    if font is None:
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), label, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    x = (size - text_w) / 2 - bbox[0]
    y = (size - text_h) / 2 - bbox[1]
    draw.text((x, y), label, fill=(255, 255, 255, 255), font=font)
    return img


class WebWindowAPI:
    def __init__(self):
        global engine
        self.engine = engine

    def get_system_stats(self):
        try:
            return self.engine.get_system_stats()
        except Exception as e:
            return {"error": str(e)}

    def get_memory_breakdown(self):
        try:
            return self.engine.get_system_stats().get("mem_breakdown")
        except Exception as e:
            return {"error": str(e)}

    def get_savings_history(self):
        try:
            return self.engine.get_savings_history()
        except Exception as e:
            return {"error": str(e)}

    def get_processes(self, query="", safe_mode=True):
        try:
            return self.engine.get_process_list(query, safe_mode)
        except Exception as e:
            return {"error": str(e)}

    def toggle_suspend(self, app_name, suspend_action):
        try:
            res = self.engine.toggle_suspend(app_name, suspend_action)
            return {"success": res}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def trim_process(self, app_name):
        try:
            new_mem, freed_mb = self.engine.trim_process_with_savings(app_name)
            return {"success": True, "new_memory": new_mem, "freed_mb": freed_mb}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def toggle_pin(self, app_name):
        try:
            res = self.engine.toggle_pin(app_name)
            return {"success": True, "is_pinned": res}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_rules(self):
        try:
            return self.engine.get_rules()
        except Exception as e:
            return {"error": str(e)}

    def save_rules(self, rules_data):
        try:
            self.engine.save_rules(rules_data)
            _sync_hotkey(rules_data)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_presets(self):
        try:
            return self.engine.get_presets()
        except Exception as e:
            return {"error": str(e)}

    def save_presets(self, presets_data):
        try:
            self.engine.save_presets(presets_data)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def apply_preset(self, preset_name):
        try:
            res = self.engine.apply_preset(preset_name)
            return res
        except Exception as e:
            return {"success": False, "error": str(e)}

    def resume_all(self):
        try:
            return self.engine.resume_all()
        except Exception as e:
            return {"success": False, "error": str(e)}

    def trim_all(self, safe_mode=True):
        try:
            return self.engine.trim_all(safe_mode=safe_mode)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def boost(self, safe_mode=True, areas=None):
        try:
            return self.engine.boost(safe_mode=safe_mode, areas=areas)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def purge_memory(self, areas=None):
        try:
            return self.engine.purge_memory(areas=areas)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def scan_cleanup(self):
        try:
            return scan_cleanup_targets()
        except Exception as e:
            return {"error": str(e)}

    def run_cleanup(self, target_ids, min_age_hours=None):
        try:
            return clean_targets(target_ids, min_age_hours=min_age_hours)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def set_run_at_startup(self, enabled):
        try:
            return set_run_at_startup(enabled)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def minimize_to_tray(self):
        global window
        if window:
            window.hide()
        return {"success": True}

    def exit_app(self):
        exit_application()
        return {"success": True}


def _tray_updater_loop():
    global tray_icon, force_exit
    while not force_exit:
        time.sleep(2.0)
        if force_exit or not tray_icon:
            break
        try:
            vm = psutil.virtual_memory()
            pct = int(round(vm.percent))
            used = vm.used / 1073741824
            total = vm.total / 1073741824
            tray_icon.icon = render_ram_icon(pct)
            tray_icon.title = f"CryoTask — RAM {pct}% ({used:.1f} / {total:.1f} GB)"
        except Exception:
            pass


def setup_tray():
    global tray_icon, window, engine
    icon_path = resource_path("assets/app_icon.ico")
    initial_title = "CryoTask"

    try:
        vm = psutil.virtual_memory()
        pct = int(round(vm.percent))
        used = vm.used / 1073741824
        total = vm.total / 1073741824
        image = render_ram_icon(pct)
        initial_title = f"CryoTask — RAM {pct}% ({used:.1f} / {total:.1f} GB)"
    except Exception:
        try:
            if os.path.exists(icon_path):
                image = Image.open(icon_path)
            else:
                image = Image.new("RGBA", (64, 64), color=(32, 32, 32, 255))
        except Exception:
            image = Image.new("RGBA", (64, 64), color=(32, 32, 32, 255))

    def on_restore(icon, item):
        if window:
            try:
                window.show()
                if hasattr(window, "restore"):
                    window.restore()
            except Exception:
                pass

    def on_quick_boost(icon, item):
        def _worker():
            if not engine:
                return
            try:
                res = engine.boost(safe_mode=True)
                freed = 0.0
                if isinstance(res, dict):
                    freed = res.get("freed_mb", res.get("total_freed_mb", 0.0)) or 0.0
                _notify_tray(f"Quick Boost freed {freed:.1f} MB.")
            except Exception as e:
                _notify_tray(f"Quick Boost failed: {e}")

        threading.Thread(target=_worker, daemon=True).start()

    def on_purge_standby(icon, item):
        def _worker():
            if not engine:
                return
            try:
                res = engine.purge_memory(["standby_low"])
                freed = 0.0
                if isinstance(res, dict):
                    freed = res.get("freed_mb", res.get("total_freed_mb", 0.0)) or 0.0
                _notify_tray(f"Purged low-priority standby list ({freed:.1f} MB freed).")
            except Exception as e:
                _notify_tray(f"Standby purge failed: {e}")

        threading.Thread(target=_worker, daemon=True).start()

    def on_resume_all(icon, item):
        def _worker():
            if not engine:
                return
            try:
                res = engine.resume_all()
                count = res.get("count", 0) if isinstance(res, dict) else 0
                _notify_tray(f"Resumed {count} suspended app(s).")
            except Exception as e:
                _notify_tray(f"Resume all failed: {e}")

        threading.Thread(target=_worker, daemon=True).start()

    def on_exit(icon, item):
        exit_application()

    menu = pystray.Menu(
        pystray.MenuItem("Restore CryoTask", on_restore, default=True),
        pystray.MenuItem("Quick Boost", on_quick_boost),
        pystray.MenuItem("Purge Standby (Low-Priority)", on_purge_standby),
        pystray.MenuItem("Resume All Suspended", on_resume_all),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Exit", on_exit),
    )

    tray_icon = pystray.Icon("CryoTask", image, initial_title, menu)
    threading.Thread(target=_tray_updater_loop, daemon=True).start()
    tray_icon.run()


def exit_application():
    global force_exit, window, tray_icon, engine, hotkey_mgr
    force_exit = True

    # Stop global hotkey listener
    if hotkey_mgr:
        try:
            hotkey_mgr.stop()
        except Exception:
            pass

    # Shutdown engine (stops scheduler and auto-resumes suspended apps if configured)
    if engine:
        try:
            engine.shutdown()
        except Exception:
            pass

    # Stop tray
    if tray_icon:
        try:
            tray_icon.stop()
        except Exception:
            pass

    # Destroy window
    if window:
        try:
            window.destroy()
        except Exception:
            pass

    # Hard exit fallback after brief grace period for worker threads
    def _force_kill():
        time.sleep(1.0)
        os._exit(0)

    threading.Thread(target=_force_kill, daemon=True).start()
    sys.exit(0)


def on_closing():
    global force_exit, window
    if not force_exit:
        window.hide()
        return False  # Prevent closing the window
    return True  # Allow closing


def launch_web_gui():
    global engine, window

    start_minimized = "--minimized" in sys.argv

    # Initialize Core Engine and Scheduler
    engine = CryoEngine()
    engine.start_scheduler()
    _sync_hotkey(engine.get_rules())

    # Setup System Tray in background thread
    tray_thread = threading.Thread(target=setup_tray, daemon=True)
    tray_thread.start()

    # Determine frontend HTML path
    html_path = resource_path("src/cryotask/ui/web/index.html")

    # Create webview window
    api = WebWindowAPI()
    window_kwargs = {
        "title": "CryoTask",
        "url": html_path,
        "js_api": api,
        "width": 1120,
        "height": 760,
        "min_size": (800, 600),
        "background_color": "#0A0A0A",
        "text_select": True,
    }
    try:
        window = webview.create_window(**window_kwargs, hidden=start_minimized)
    except TypeError:
        window = webview.create_window(**window_kwargs)

    window.events.closing += on_closing

    # Start webview loop
    webview.start()
