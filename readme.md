<div align="center">

# ❄️ CryoTask
### Modern App Suspender & RAM Optimizer

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat&logo=python&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Windows-0078D6?style=flat&logo=windows&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Downloads](https://img.shields.io/github/downloads/GZomeMain/CryoTask/total.svg?style=flat&color=orange)

**Freeze heavy applications to stop CPU usage, or Trim their memory to free up RAM.**

[⬇️ Download Latest Version](https://github.com/GZomeMain/CryoTask/releases) • [🐛 Report Bug](https://github.com/GZomeMain/CryoTask/issues)

<br>
<img src="assets/screenshot.png?v=2" alt="CryoTask Screenshot" width="700" style="border-radius: 10px; box-shadow: 0 4px 8px 0 rgba(0, 0, 0, 0.2), 0 6px 20px 0 rgba(0, 0, 0, 0.19);"/>
<br>

</div>

---

> [!IMPORTANT]  
> ### ⚠️ Safety & Technical Considerations
> **CryoTask is a Power-User utility.** It utilizes the `SuspendThread` and `EmptyWorkingSet` Windows APIs to reclaim system resources. 
> - **Deadlocks:** Freezing a process that holds a system synchronization object (Mutex) can cause that specific application to hang.
> - **Safe Mode:** By default, CryoTask only displays apps with **visible desktop windows** and explicitly blocks critical system processes (like `explorer.exe`).
> - **Intended Use:** Designed for user-mode apps (Browsers, Launchers, IDEs). Avoid using it on system services, drivers, or active anti-cheat software.

---

## 🚀 Overview

**CryoTask** is a lightweight Windows utility designed to give you precise control over your system resources. Whether you have a game running in the background, a heavy IDE, or a RAM-hungry browser, CryoTask helps you reclaim performance without closing your apps.

The modern "Card View" interface provides a real-time system overview, displaying current CPU usage, total processes, and a detailed RAM usage bar. It combines the functionality of a **Process Freezer** (pausing execution) and a **Memory Cleaner** (like Mem Reduct) into one application.

## ✨ Features

* **❄️ Suspend (Freeze) Apps:** Completely pause an application's processes. This drops its CPU usage to **0%**, stopping battery drain and heat generation while keeping the app open.
* **🧹 Smart RAM Trimming:** Uses native Windows APIs to force applications to release unused memory (Working Set) back to the OS.
* **⚡ Presets:** Create and save custom presets with multiple apps and actions (Suspend, Trim, or both). Apply them with one click for instant resource management.
* **🕐 Scheduling:** Set up **Periodic Trim** to automatically clean an application's memory every few minutes, ensuring low RAM usage without manual intervention.
* **🧠 Group Awareness:** Automatically detects multi-process applications (like **Google Chrome, Discord, VS Code**) and manages the entire group at once.
* **⭐ Pinning:** Pin your most frequently used processes to the top of the list for instant access.
* **🛡️ Safe Mode & Advanced Control:** Defaults to **Safe Mode**, which filters out critical system services. Switch to **Advanced Mode** to view and manage all active processes.
* **💾 State Persistence:** Remembers suspended apps, pinned favorites, and scheduled actions across sessions using atomic config management.
* **⚡ NT Memory Engine & One-Click Boost (v3.2):** Goes beyond `EmptyWorkingSet` with native Windows NT calls (`NtSetSystemInformation` / `SetSystemFileCacheSize`) for Low-Priority Standby, Full Standby, Modified Page List, System File Cache, Page Combining, and System Working Sets—with token privilege management (`SeIncreaseQuotaPrivilege` / `SeProfileSingleProcessPrivilege`) and a live Dashboard **In Use / Standby / Modified / Free** breakdown bar.
* **🧹 Safe Scan-First Cleanup (v3.2):** Dedicated **Cleanup** tab that scans and previews reclaimable space across User Temp, Windows Temp, Browser Caches, Crash Dumps, Recycle Bin, Windows Update Cache, and GPU Shader Caches with symlink/reparse-point safety guards and 24h temp age filtering (no registry cleaners).
* **🛡️ Smarter Trimming & Anti-Thrashing (v3.2):** Foreground-window guard and custom **Trim Exclusions** whitelist on `Trim All` and auto-trim, Global Auto-Trim with cooldown, Game/Focus Mode (auto-pause when fullscreen), **High Churn** thrash detection, and auto-resume on exit.
* **⌨️ Live RAM% Tray & Global Hotkey (v3.2):** Color-coded live RAM% tray badge with quick actions (`Quick Boost`, `Purge Standby`, `Resume All`), customizable global hotkey (`Ctrl+Alt+M`), and optional elevated Start with Windows task.
* **🎨 Modern Desktop UI (v3.2):** Responsive multi-theme WebView interface (*Graphite*, *Amber*, *Sage*, *Paper*) featuring a HiDPI 60s CPU/RAM telemetry chart with hover tooltips, clickable sortable **Processes** table with multi-filter controls (`All`, `Pinned`, `Running`, `Frozen`, `Scheduled`, `High Churn`, min RAM, tags), cleaner frosted toast notifications with hover-to-pause progress bars, keyboard shortcuts (`/` or `Ctrl+K`, `R`), and pinned-row reconciliation.
* **🛡️ Safety Guards:** Defaults to **Safe Mode**, protects critical Windows processes and CryoTask's own WebView host PID tree from accidental suspension, confirms risky actions in Advanced Mode, and skips active foreground windows during automated threshold rules.

## 📥 Installation

### Option 1: Executable (Recommended for Users)
No coding knowledge required.
1.  Go to the [Releases Page](https://github.com/GZomeMain/CryoTask/releases).
2.  Download the latest `CryoTask.zip`.
3.  Extract and run `CryoTask.exe` as **Administrator**.

### Option 2: Run from Source (For Developers)
1.  **Clone the repository:**
    ```
    git clone https://github.com/GZomeMain/CryoTask.git
    cd CryoTask
    ```
2.  **Install dependencies:**
    ```
    pip install -r requirements.txt
    ```
3.  **Run the application:**
    * *Note: You must run your terminal/CMD as Administrator for memory trimming to work.*
    ```
    python main.py
    ```

## ⚙️ How it Works

CryoTask interacts directly with the Windows API to perform its functions:

1.  **Suspending:** It utilizes `win32api` and `SuspendThread`. It iterates through every thread of the target process and pauses execution. The OS stops scheduling CPU time for these threads until resumed.
2.  **Trimming:** It calls `psapi.dll` -> `EmptyWorkingSet`. This instructs Windows to move the data currently in the application's RAM (Working Set) to the Pagefile (Disk), freeing up physical RAM for other tasks.

## 🛠️ Build it Yourself

If you want to compile the `.exe` yourself:

1.  Install PyInstaller: `pip install pyinstaller`
2.  Run the included build script:
    ```
    python build.py
    ```
3.  The executable will appear in the `dist` folder.

## ⚠️ Disclaimer

While CryoTask's Safe Mode and filters help prevent accidental issues, suspending or trimming the memory of unstable applications or active anti-cheat software may still cause crashes. **Use responsibly.** This software is provided "as is," without warranty of any kind.

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---
<div align="center">
  <sub>Built with Python, PyWebView &amp; Windows Native APIs</sub>
</div>
