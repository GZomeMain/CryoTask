import os
import json
import copy
import shutil

def get_storage_dir():
    """Returns the persistent storage directory for CryoTask, creating it if needed.
    Defaults to %APPDATA%\\CryoTask, with fallback to local directory."""
    app_data = os.environ.get('APPDATA')
    if app_data:
        target_dir = os.path.join(app_data, "CryoTask")
    else:
        target_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))

    try:
        os.makedirs(target_dir, exist_ok=True)
    except Exception:
        target_dir = "."

    # Auto-migrate any existing files from current working directory or project root
    for filename in ["suspended_apps.json", "scheduled_actions.json", "presets.json"]:
        dest = os.path.join(target_dir, filename)
        if not os.path.exists(dest):
            # Check if exists in current working directory
            if os.path.exists(filename):
                try:
                    shutil.copy2(filename, dest)
                except Exception:
                    pass

    return target_dir

STORAGE_DIR = get_storage_dir()
STATE_FILE = os.path.join(STORAGE_DIR, "suspended_apps.json")
SCHEDULE_FILE = os.path.join(STORAGE_DIR, "scheduled_actions.json")
PRESETS_FILE = os.path.join(STORAGE_DIR, "presets.json")
SAVINGS_FILE = os.path.join(STORAGE_DIR, "savings_history.json")

DEFAULT_RULES = {
    "periodic_trim": {},
    "ram_threshold": {"enabled": False, "threshold": 80, "apps": []},
    "auto_trim": {
        "enabled": False,
        "threshold": 85,
        "cooldown_minutes": 5,
        "areas": ["standby_low"],
        "last_run": 0,
    },
    "memory_areas": {
        "standby_low": True,
        "standby_full": False,
        "modified": False,
        "file_cache": False,
        "combine_pages": False,
        "working_sets": False,
    },
    "exclusions": [],
    "safety": {
        "auto_resume_on_exit": True,
        "game_mode_pause_trim": True,
        "skip_foreground_on_trim_all": True,
    },
    "hotkey": {
        "enabled": False,
        "combo": "Ctrl+Alt+M",
    },
    "run_at_startup": False,
}


def _merge_defaults(data, defaults):
    """Recursively merges missing keys from defaults into data without mutating defaults."""
    result = copy.deepcopy(defaults)
    if not isinstance(data, dict):
        return result
    for key, value in data.items():
        if key in result and isinstance(result[key], dict) and isinstance(value, dict):
            result[key] = _merge_defaults(value, result[key])
        else:
            result[key] = copy.deepcopy(value)
    return result

def _atomic_write_json(file_path, data, indent=2):
    """Atomically writes JSON data using a temporary file and replace."""
    tmp_path = file_path + ".tmp"
    try:
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=indent)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, file_path)
    except Exception as e:
        print(f"Error writing {file_path}: {e}")
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass

def load_state():
    """Loads suspended and pinned apps state."""
    if not os.path.exists(STATE_FILE):
        return {"suspended": [], "pinned": []}
    try:
        with open(STATE_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
            return {
                "suspended": data.get("suspended", []),
                "pinned": data.get("pinned", [])
            }
    except Exception:
        return {"suspended": [], "pinned": []}

def save_state(suspended_list, pinned_list):
    """Saves suspended and pinned apps state."""
    _atomic_write_json(STATE_FILE, {
        "suspended": list(suspended_list),
        "pinned": list(pinned_list)
    }, indent=2)

def load_rules():
    """Loads scheduled actions/rules."""
    if not os.path.exists(SCHEDULE_FILE):
        return copy.deepcopy(DEFAULT_RULES)
    try:
        with open(SCHEDULE_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
            return _merge_defaults(data, DEFAULT_RULES)
    except Exception:
        return copy.deepcopy(DEFAULT_RULES)

def save_rules(rules_data):
    """Saves scheduled actions/rules."""
    _atomic_write_json(SCHEDULE_FILE, rules_data, indent=2)

def load_presets():
    """Loads presets."""
    if not os.path.exists(PRESETS_FILE):
        return {}
    try:
        with open(PRESETS_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}

def save_presets(presets_data):
    """Saves presets."""
    _atomic_write_json(PRESETS_FILE, presets_data, indent=4)


def load_savings_history() -> list[dict]:
    """Loads saved memory savings history entries."""
    if not os.path.exists(SAVINGS_FILE):
        return []
    try:
        with open(SAVINGS_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def save_savings_history(entries: list[dict], max_entries: int = 200) -> None:
    """Saves memory savings history entries, keeping only the latest max_entries items."""
    trimmed = list(entries)[-max_entries:] if max_entries > 0 else []
    _atomic_write_json(SAVINGS_FILE, trimmed, indent=2)

