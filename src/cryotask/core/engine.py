import time
import threading
import psutil

from src.cryotask.core.process_manager import ProcessManager, get_active_window_pid
from src.cryotask.utils.constants import EXCLUDED_PROCESSES, CRITICAL_SYSTEM_PROCESSES
from src.cryotask.persistence.storage import (
    load_state, save_state,
    load_rules, save_rules,
    load_presets, save_presets
)

class CryoEngine:
    def __init__(self):
        self.safe_mode = True
        self.scheduler_thread = None
        self.scheduler_stop_event = threading.Event()
        self.lock = threading.RLock()
        
        # Logical core count for Task Manager-style normalized per-process CPU %
        self.cpu_count = psutil.cpu_count(logical=True) or 1

        # Prime psutil CPU percent
        psutil.cpu_percent(interval=None)
        
        # In-memory state cache
        state = load_state()
        self.suspended_apps = set(state.get("suspended", []))
        self.pinned_apps = set(state.get("pinned", []))
        
        self.rules = load_rules()
        self.presets = load_presets()
        
        # Process cache keyed by PID to provide accurate per-process CPU delta
        self.process_cache = {}
        
    def start_scheduler(self):
        with self.lock:
            if self.scheduler_thread and self.scheduler_thread.is_alive():
                return
            self.scheduler_stop_event.clear()
            self.scheduler_thread = threading.Thread(target=self._scheduler_loop, daemon=True)
            self.scheduler_thread.start()
        
    def stop_scheduler(self):
        self.scheduler_stop_event.set()
        
    def get_system_stats(self):
        sys_mem = psutil.virtual_memory()
        # Non-blocking CPU percent
        sys_cpu = psutil.cpu_percent(interval=None)
        total_procs = len(psutil.pids())
        with self.lock:
            suspended_count = len(self.suspended_apps)
        
        return {
            'mem_used_gb': round(sys_mem.used / 1073741824, 2),
            'mem_total_gb': round(sys_mem.total / 1073741824, 2),
            'mem_available_gb': round(sys_mem.available / 1073741824, 2),
            'mem_percent': sys_mem.percent,
            'cpu_percent': sys_cpu,
            'cpu_count': self.cpu_count,
            'total_processes': total_procs,
            'suspended_count': suspended_count
        }
        
    def get_process_list(self, query="", safe_mode=True):
        self.safe_mode = safe_mode
        visible_pids = ProcessManager.get_visible_windows_info()
        visible_pid_set = set(visible_pids.keys())
        own_pids = ProcessManager.get_own_pid_tree()
        
        from collections import defaultdict
        groups = defaultdict(lambda: {'mem': 0, 'cpu': 0.0, 'count': 0, 'status': 'Running', 'has_window': False, 'pids': []})
        
        scheduled_apps = self.get_scheduled_apps()
        current_pids = set()
        
        # Iterate processes while reusing Process instances from cache for accurate CPU monitoring
        with self.lock:
            for proc in psutil.process_iter(['pid', 'name', 'status']):
                try:
                    pid = proc.info['pid']
                    if pid in own_pids:
                        continue
                    name = proc.info.get('name')
                    if not name:
                        continue
                    name_lower = name.lower()
                    
                    if name_lower in EXCLUDED_PROCESSES:
                        continue
                    
                    current_pids.add(pid)
                    cached_proc = self.process_cache.get(pid)
                    if cached_proc is None:
                        cached_proc = proc
                        # Prime CPU calculation on first observation
                        try:
                            cached_proc.cpu_percent(interval=None)
                        except Exception:
                            pass
                        self.process_cache[pid] = cached_proc
                    
                    try:
                        try:
                            mem = cached_proc.memory_full_info().uss
                        except (psutil.AccessDenied, AttributeError):
                            mem = cached_proc.memory_info().rss
                    except Exception:
                        mem = 0
                        
                    try:
                        # Normalize by logical CPU count to match Windows Task Manager (0-100%)
                        raw_cpu = cached_proc.cpu_percent(interval=None) or 0.0
                        cpu = min(100.0, raw_cpu / self.cpu_count)
                    except Exception:
                        cpu = 0.0
                    
                    g = groups[name]
                    g['mem'] += mem
                    g['cpu'] += cpu
                    g['count'] += 1
                    g['pids'].append(pid)
                    
                    if pid in visible_pid_set:
                        g['has_window'] = True
                        
                    # Mark status as suspended if any process/thread indicates suspended or saved state
                    proc_status = proc.info.get('status')
                    if proc_status == 'suspended' or name in self.suspended_apps:
                        g['status'] = 'Suspended'
                        
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
            
            # Prune dead PIDs from process cache
            dead_pids = set(self.process_cache.keys()) - current_pids
            for dp in dead_pids:
                self.process_cache.pop(dp, None)
                    
        final_list = []
        for name, data in groups.items():
            name_lower = name.lower()
            
            # Safe Mode filters
            if safe_mode:
                if not data['has_window']:
                    continue
                if name_lower in CRITICAL_SYSTEM_PROCESSES:
                    continue
            
            is_pinned = name in self.pinned_apps
            has_schedule = name in scheduled_apps
            is_critical = name_lower in CRITICAL_SYSTEM_PROCESSES
            
            total_mem_mb = round(data['mem'] / (1024 * 1024), 1)
            total_cpu = round(data['cpu'], 1)
            
            final_list.append({
                "name": name,
                "status": data['status'],
                "memory": total_mem_mb,
                "count": data['count'],
                "cpu": total_cpu,
                "is_critical": is_critical,
                "is_pinned": is_pinned,
                "has_schedule": has_schedule
            })
            
        # Sort pinned items first, then by memory descending
        final_list.sort(key=lambda x: (x['is_pinned'], x['memory']), reverse=True)
        
        # Apply search query
        if query:
            query_lower = query.lower()
            final_list = [p for p in final_list if query_lower in p['name'].lower()]
            
        return final_list[:150]

    def toggle_suspend(self, app_name, suspend_action):
        with self.lock:
            # If already suspended and requested to suspend, skip to avoid stacking suspend counts
            if suspend_action and app_name in self.suspended_apps:
                return True

            own_pids = ProcessManager.get_own_pid_tree() if suspend_action else None
            success = ProcessManager.toggle_group_state(app_name, suspend_action, excluded_pids=own_pids)
            
            if suspend_action:
                if success:
                    self.suspended_apps.add(app_name)
                    save_state(self.suspended_apps, self.pinned_apps)
            else:
                # When resuming, always clean up the state even if the process was terminated/dead
                self.suspended_apps.discard(app_name)
                save_state(self.suspended_apps, self.pinned_apps)
                success = True
                
            return success
        
    def trim_process(self, app_name):
        return ProcessManager.trim_group(app_name)

    def trim_process_with_savings(self, app_name):
        own_pids = ProcessManager.get_own_pid_tree()
        return ProcessManager.trim_group_with_savings(app_name, excluded_pids=own_pids)
        
    def resume_all(self):
        """Resume all currently suspended processes."""
        with self.lock:
            apps_to_resume = list(self.suspended_apps)
            resumed_count = 0
            for app_name in apps_to_resume:
                ProcessManager.toggle_group_state(app_name, False)
                self.suspended_apps.discard(app_name)
                resumed_count += 1
            save_state(self.suspended_apps, self.pinned_apps)
            return {"success": True, "count": resumed_count}
            
    def trim_all(self, safe_mode=True):
        """Trim memory for all manageable active processes."""
        procs = self.get_process_list(query="", safe_mode=safe_mode)
        own_pids = ProcessManager.get_own_pid_tree()
        trimmed_count = 0
        total_freed = 0.0
        for p in procs:
            if p['status'] != 'Suspended' and not p.get('is_critical', False):
                _, freed_mb = ProcessManager.trim_group_with_savings(p['name'], excluded_pids=own_pids)
                total_freed += freed_mb
                trimmed_count += 1
        return {"success": True, "count": trimmed_count, "freed_mb": round(total_freed, 1)}
        
    def toggle_pin(self, app_name):
        with self.lock:
            if app_name in self.pinned_apps:
                self.pinned_apps.remove(app_name)
                is_pinned = False
            else:
                self.pinned_apps.add(app_name)
                is_pinned = True
            save_state(self.suspended_apps, self.pinned_apps)
            return is_pinned
        
    def get_scheduled_apps(self):
        with self.lock:
            scheduled = set()
            for app_name, config in self.rules.get("periodic_trim", {}).items():
                if config.get("enabled", False):
                    scheduled.add(app_name)
            if self.rules.get("ram_threshold", {}).get("enabled", False):
                for app_name in self.rules["ram_threshold"].get("apps", []):
                    scheduled.add(app_name)
            return scheduled

    def get_rules(self):
        with self.lock:
            return dict(self.rules)
        
    def save_rules(self, rules_data):
        with self.lock:
            self.rules = rules_data
            save_rules(rules_data)
        
    def get_presets(self):
        with self.lock:
            return dict(self.presets)
        
    def save_presets(self, presets_data):
        with self.lock:
            self.presets = presets_data
            save_presets(presets_data)
        
    def apply_preset(self, name):
        with self.lock:
            if name not in self.presets:
                msg = f"Preset '{name}' not found."
                return {"success": False, "error": msg, "message": msg}
                
            apps = self.presets[name]
            targeted = 0
            success_count = 0
            
            # Get active processes to check running status (case-insensitive)
            running_names = {}
            for p in psutil.process_iter(['name']):
                try:
                    p_name = p.info.get('name')
                    if p_name:
                        running_names[p_name.lower()] = p_name
                except Exception:
                    continue
            
            for app_name, action in apps.items():
                app_lower = app_name.lower()
                real_name = running_names.get(app_lower, app_name)
                
                # If app is not currently running and action is not Resume, skip
                if app_lower not in running_names and action != "Resume":
                    continue
                    
                targeted += 1
                try:
                    if action == "Trim":
                        self.trim_process(real_name)
                        success_count += 1
                    elif action == "Suspend":
                        if self.toggle_suspend(real_name, True):
                            success_count += 1
                    elif action == "Resume":
                        if self.toggle_suspend(real_name, False):
                            success_count += 1
                    elif action == "Trim & Suspend":
                        self.trim_process(real_name)
                        if self.toggle_suspend(real_name, True):
                            success_count += 1
                except Exception as e:
                    print(f"Error applying preset for {app_name}: {e}")
                    
            return {
                "success": True,
                "message": f"Preset applied successfully.",
                "targeted": targeted,
                "success_count": success_count
            }

    def _scheduler_loop(self):
        """Background thread executing scheduled tasks"""
        while not self.scheduler_stop_event.is_set():
            try:
                current_time = time.time()
                
                # 1. Periodic Trims (using snapshot copy to prevent concurrent modification errors)
                rules_changed = False
                with self.lock:
                    trim_items = list(self.rules.get("periodic_trim", {}).items())
                    
                for app_name, config in trim_items:
                    if not config.get("enabled", False):
                        continue
                    interval_seconds = config.get("interval", 15) * 60
                    last_run = config.get("last_run", 0)
                    
                    if current_time - last_run >= interval_seconds:
                        self.trim_process(app_name)
                        with self.lock:
                            if app_name in self.rules.get("periodic_trim", {}):
                                self.rules["periodic_trim"][app_name]["last_run"] = current_time
                                rules_changed = True
                
                if rules_changed:
                    with self.lock:
                        save_rules(self.rules)
                
                # 2. RAM Threshold Auto-Suspend with Foreground App Protection
                with self.lock:
                    ram_config = dict(self.rules.get("ram_threshold", {}))
                    
                if ram_config.get("enabled", False):
                    threshold = ram_config.get("threshold", 80)
                    ram_percent = psutil.virtual_memory().percent
                    
                    if ram_percent > threshold:
                        foreground_pid = get_active_window_pid()
                        foreground_name = None
                        
                        if foreground_pid:
                            try:
                                foreground_name = psutil.Process(foreground_pid).name()
                            except Exception:
                                pass
                                
                        for app_name in ram_config.get("apps", []):
                            # Skip if this is the active foreground app
                            if foreground_name and foreground_name.lower() == app_name.lower():
                                continue
                                
                            # Prevent stacking suspend counts if already suspended
                            if app_name in self.suspended_apps:
                                continue
                                
                            # Toggle suspension
                            self.toggle_suspend(app_name, True)
                            
            except Exception as e:
                print(f"Error in scheduler loop: {e}")
                
            # Wait for 10 seconds, check stop event
            self.scheduler_stop_event.wait(10)
