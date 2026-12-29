// ==========================================================================
// CryoTask v3.1 — Application Controller & HiDPI Telemetry Engine
// ==========================================================================

'use strict';

// --- Unified Stroke SVG Icon Set (Zero OS Emojis) ---
const ICONS = {
    pin: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    pinFilled: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    clock: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
    trim: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>`,
    freeze: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/></svg>`,
    play: `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
    close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    search: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    bolt: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    snowflakeLg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/></svg>`,
    warn: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`
};

// --- Tab Metadata ---
const TAB_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Live memory and processor telemetry', tableView: false },
    processes: { title: 'Processes', subtitle: 'Trim working sets or freeze background apps', tableView: true },
    presets:   { title: 'Presets', subtitle: 'Batch profiles for common workflows', tableView: false },
    settings:  { title: 'Rules & Safety', subtitle: 'Automated thresholds and protection guards', tableView: false }
};

// --- App State ---
const state = {
    initialized: false,
    currentTab: 'dashboard',
    dashListMode: 'top',
    safeMode: true,
    searchQuery: '',
    filterMode: 'all',
    sortBy: 'memory',
    processes: [],
    lastStats: null,
    presets: {},
    rules: {
        periodic_trim: {},
        ram_threshold: { enabled: false, threshold: 80, apps: [] }
    },
    chartHistory: {
        cpu: [],
        ram: [],
        maxPoints: 30
    },
    chartVisible: {
        ram: true,
        cpu: true
    },
    chartAnim: {
        rafId: null,
        start: 0,
        duration: 420,
        prevRam: 0,
        prevCpu: 0,
        progress: 1
    },
    chartHoverIndex: -1,
    activeScheduleApp: null,
    editingPresetName: null,
    tempPresetApps: {},
    lastFocusedElement: null,
    timers: { stats: null, processes: null }
};

// --- Safe Utilities ---
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatMem(mb) {
    const val = Number(mb) || 0;
    if (val >= 1024) return `${(val / 1024).toFixed(2)} GB`;
    return `${val.toFixed(1)} MB`;
}

function displayProcName(name) {
    return String(name || '').replace(/\.exe$/i, '');
}

async function apiCall(method, ...args) {
    if (!window.pywebview?.api || typeof window.pywebview.api[method] !== 'function') {
        throw new Error(`API method "${method}" unavailable`);
    }
    return window.pywebview.api[method](...args);
}

// --- Initialization ---
window.addEventListener('pywebviewready', () => {
    if (!state.initialized) initApp();
});

// Fallback simulation when opening index.html directly in a browser
setTimeout(() => {
    if (!state.initialized && !window.pywebview) {
        console.warn('pywebview not detected; running in browser simulation mode.');
        setupMockApi();
        initApp();
    }
}, 350);

// --- Theme Metadata & Helpers ---
const THEME_NAMES = {
    graphite: 'Graphite',
    amber: 'Amber',
    sage: 'Sage',
    light: 'Paper'
};

function getThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const read = (v, fallback) => cs.getPropertyValue(v).trim() || fallback;
    return {
        bgVoid: read('--bg-void', '#0A0A0A'),
        bgSurface: read('--bg-surface', '#141414'),
        textSecondary: read('--text-secondary', '#A1A1AA'),
        chartRam: read('--chart-ram', '#D4D4D8'),
        chartRamFill: read('--chart-ram-fill', 'rgba(212,212,216,0.14)'),
        chartCpu: read('--chart-cpu', '#52B788'),
        chartCpuFill: read('--chart-cpu-fill', 'rgba(82,183,136,0.12)'),
        chartGrid: read('--chart-grid', 'rgba(255,255,255,0.055)'),
        chartAxis: read('--chart-axis', 'rgba(255,255,255,0.11)'),
        chartCrosshair: read('--chart-crosshair', 'rgba(255,255,255,0.24)'),
        chartLabel: read('--chart-label', '#7A7A82')
    };
}

function applyTheme(themeId, notify = false) {
    const safeTheme = THEME_NAMES[themeId] ? themeId : 'graphite';
    document.documentElement.setAttribute('data-theme', safeTheme);
    try {
        localStorage.setItem('cryotask-theme', safeTheme);
    } catch { /* ignore storage errors */ }

    document.querySelectorAll('[data-theme-choice]').forEach(btn => {
        const active = btn.dataset.themeChoice === safeTheme;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    const colors = getThemeColors();
    const meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', colors.bgVoid);

    drawMainChart();
    drawSparkline();
    if (notify) {
        showToast(`Theme switched to ${THEME_NAMES[safeTheme]}.`, 'info');
    }
}

async function initApp() {
    if (state.initialized) return;
    state.initialized = true;

    let savedTheme = 'graphite';
    try { savedTheme = localStorage.getItem('cryotask-theme') || 'graphite'; } catch { /* ignore */ }
    applyTheme(savedTheme, false);

    bindStaticListeners();
    bindDelegatedListeners();
    setupCharts();

    // Load all initial datasets so Dashboard Suspended & Top Memory populate immediately
    await Promise.all([
        refreshStats(),
        refreshProcesses(),
        loadRules(),
        loadPresets()
    ]);

    startPeriodicUpdates();
    setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
}

// --- Navigation ---
function switchTab(tabId) {
    if (!TAB_META[tabId]) return;
    state.currentTab = tabId;

    document.querySelectorAll('.nav-item').forEach(btn => {
        const isActive = btn.dataset.tab === tabId;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    document.querySelectorAll('.tab-content').forEach(section => {
        section.classList.toggle('active', section.id === `tab-${tabId}`);
    });

    const meta = TAB_META[tabId];
    document.getElementById('tabTitle').textContent = meta.title;
    document.getElementById('tabSubtitle').textContent = meta.subtitle;
    document.getElementById('contentFrame').classList.toggle('is-table-view', meta.tableView);

    if (tabId === 'dashboard') {
        requestAnimationFrame(() => {
            resizeCharts();
            renderTriagePanel();
        });
    } else if (tabId === 'processes') {
        refreshProcesses();
    } else if (tabId === 'presets') {
        loadPresets();
    } else if (tabId === 'settings') {
        loadRules();
    }
}

// --- Event Listeners ---
function bindStaticListeners() {
    // Sidebar tabs
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Live Theme Switcher cards
    document.querySelectorAll('[data-theme-choice]').forEach(btn => {
        btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice, true));
    });

    // Interactive chart legend toggles (isolate RAM or CPU)
    document.querySelectorAll('[data-series]').forEach(btn => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.series;
            const other = key === 'ram' ? 'cpu' : 'ram';
            // Prevent hiding both series at once
            if (state.chartVisible[key] && !state.chartVisible[other]) return;
            state.chartVisible[key] = !state.chartVisible[key];
            btn.classList.toggle('is-hidden', !state.chartVisible[key]);
            btn.setAttribute('aria-pressed', state.chartVisible[key] ? 'true' : 'false');
            drawMainChart();
        });
    });

    // Dashboard "View all" shortcut
    document.getElementById('viewAllProcsBtn').addEventListener('click', () => switchTab('processes'));

    // Dashboard quick list toggle
    document.querySelectorAll('[data-dash-list]').forEach(btn => {
        btn.addEventListener('click', () => {
            state.dashListMode = btn.dataset.dashList;
            document.querySelectorAll('[data-dash-list]').forEach(b => {
                const active = b === btn;
                b.classList.toggle('active', active);
                b.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            renderTriagePanel();
        });
    });

    // Refresh
    document.getElementById('refreshBtn').addEventListener('click', handleManualRefresh);

    // Safe / Advanced mode toggle
    document.getElementById('modeToggleBtn').addEventListener('click', async () => {
        if (state.safeMode) {
            const confirmed = await showConfirm({
                title: 'Enable Advanced Mode?',
                message: 'Advanced Mode exposes system and background processes. Suspending critical Windows services can destabilize your PC.',
                confirmLabel: 'Enable Advanced',
                danger: true
            });
            if (!confirmed) return;
            state.safeMode = false;
            showToast('Advanced Mode enabled — use caution with system processes.', 'warn');
        } else {
            state.safeMode = true;
            showToast('Safe Mode enabled — core system processes hidden.', 'info');
        }
        syncModeButtonUI();
        await refreshProcesses();
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    });

    // Tray & Exit
    document.getElementById('minimizeTrayBtn').addEventListener('click', async () => {
        try {
            await apiCall('minimize_to_tray');
        } catch {
            showToast('Could not minimize to tray.', 'error');
        }
    });

    document.getElementById('exitAppBtn').addEventListener('click', async () => {
        const confirmed = await showConfirm({
            title: 'Exit CryoTask?',
            message: 'Scheduled rules and background monitoring will stop until you launch CryoTask again.',
            confirmLabel: 'Exit',
            danger: true
        });
        if (!confirmed) return;
        try {
            await apiCall('exit_app');
        } catch {
            showToast('Failed to close application cleanly.', 'error');
        }
    });

    // Trim All (header) & Resume All
    document.getElementById('headerTrimAllBtn')?.addEventListener('click', (e) => handleTrimAll(e.currentTarget));
    document.getElementById('trimAllBtn')?.addEventListener('click', (e) => handleTrimAll(e.currentTarget));
    document.getElementById('resumeAllBtn')?.addEventListener('click', (e) => handleResumeAll(e.currentTarget));

    // Process Search (instant client-side filtering)
    const searchInput = document.getElementById('processSearch');
    const clearBtn = document.getElementById('searchClearBtn');
    const kbdHint = document.getElementById('searchKbdHint');
    let debounceTimer = null;

    const syncSearchUI = () => {
        const hasText = Boolean(searchInput.value.trim());
        clearBtn.hidden = !hasText;
        kbdHint.hidden = hasText;
    };

    searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.trim();
        syncSearchUI();
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            renderProcessList();
        }, 90);
    });

    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        state.searchQuery = '';
        syncSearchUI();
        renderProcessList();
        searchInput.focus();
    });

    // Segmented state filter
    document.querySelectorAll('[data-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
            state.filterMode = btn.dataset.filter;
            document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b === btn));
            renderProcessList();
        });
    });

    // Sort select
    document.getElementById('sortBySelect').addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderProcessList();
    });

    // Schedule modal save
    document.getElementById('saveScheduleBtn').addEventListener('click', saveScheduleRules);
    document.getElementById('periodicTrimToggle').addEventListener('change', (e) => {
        document.getElementById('periodicTrimSettings').classList.toggle('is-disabled', !e.target.checked);
    });

    // Preset modal controls
    document.getElementById('newPresetBtn').addEventListener('click', () => openPresetModal(null));
    document.getElementById('addAppToPresetBtn').addEventListener('click', addAppToPresetBuilder);
    document.getElementById('savePresetBtn').addEventListener('click', savePreset);

    // RAM threshold settings
    const ramLimitToggle = document.getElementById('ramLimitToggle');
    const ramLimitSlider = document.getElementById('ramLimitSlider');
    const ramLimitSliderVal = document.getElementById('ramLimitSliderVal');
    const ramLimitSettings = document.getElementById('ramLimitSettings');

    ramLimitToggle.addEventListener('change', (e) => {
        state.rules.ram_threshold.enabled = e.target.checked;
        ramLimitSettings.classList.toggle('is-disabled', !e.target.checked);
        saveRules(true);
    });

    ramLimitSlider.addEventListener('input', (e) => {
        ramLimitSliderVal.textContent = `${e.target.value}%`;
    });

    ramLimitSlider.addEventListener('change', (e) => {
        state.rules.ram_threshold.threshold = parseInt(e.target.value, 10);
        saveRules(true);
    });

    document.getElementById('addThresholdAppBtn').addEventListener('click', () => {
        const select = document.getElementById('thresholdAppSelect');
        const app = select.value;
        if (!app) return;
        if (!state.rules.ram_threshold.apps.includes(app)) {
            state.rules.ram_threshold.apps.push(app);
            saveRules(true);
            renderThresholdChips();
        }
        select.value = '';
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) {
                closeModal(backdrop.id);
            }
        });
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        const openModalEl = document.querySelector('.modal-backdrop.open');
        if (e.key === 'Escape' && openModalEl) {
            e.preventDefault();
            closeModal(openModalEl.id);
            return;
        }
        if (openModalEl) return;

        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (state.currentTab !== 'processes') switchTab('processes');
            document.getElementById('processSearch').focus();
            return;
        }

        if (isTyping) return;

        if (e.key === '/') {
            e.preventDefault();
            if (state.currentTab !== 'processes') switchTab('processes');
            document.getElementById('processSearch').focus();
        } else if (e.key.toLowerCase() === 'r') {
            e.preventDefault();
            handleManualRefresh();
        }
    });
}

function bindDelegatedListeners() {
    // Process table actions (event delegation — zero inline onclick!)
    document.getElementById('processList').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const appName = btn.dataset.app;
        const action = btn.dataset.action;
        if (!appName) return;

        if (action === 'pin') handleTogglePin(appName);
        else if (action === 'schedule') openScheduleModal(appName);
        else if (action === 'trim') handleTrimProcess(btn, appName);
        else if (action === 'freeze') handleToggleSuspend(btn, appName, true);
        else if (action === 'resume') handleToggleSuspend(btn, appName, false);
    });

    // Dashboard triage panel actions
    document.getElementById('triageList').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const appName = btn.dataset.app;
        const action = btn.dataset.action;
        if (action === 'trim') handleTrimProcess(btn, appName);
        else if (action === 'resume') handleToggleSuspend(btn, appName, false);
        else if (action === 'freeze') handleToggleSuspend(btn, appName, true);
    });

    // Presets grid actions
    document.getElementById('presetsGrid').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-preset-action]');
        if (!btn) return;
        const name = btn.dataset.preset;
        const action = btn.dataset.presetAction;
        if (action === 'apply') handleApplyPreset(name, btn);
        else if (action === 'edit') openPresetModal(name);
        else if (action === 'delete') handleDeletePreset(name);
    });

    // Preset builder remove action
    document.getElementById('presetAppsList').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-remove-app]');
        if (!btn) return;
        delete state.tempPresetApps[btn.dataset.removeApp];
        renderPresetBuilderList();
    });

    // Threshold chips remove action
    document.getElementById('thresholdAppChips').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-remove-threshold]');
        if (!btn) return;
        const app = btn.dataset.removeThreshold;
        state.rules.ram_threshold.apps = state.rules.ram_threshold.apps.filter(a => a !== app);
        saveRules(true);
        renderThresholdChips();
    });
}

function syncModeButtonUI() {
    const modeBtn = document.getElementById('modeToggleBtn');
    const label = modeBtn.querySelector('.btn-label');
    const statusBadge = document.getElementById('safeModeStatusBadge');

    modeBtn.classList.toggle('btn-safe', state.safeMode);
    modeBtn.classList.toggle('btn-advanced', !state.safeMode);
    modeBtn.setAttribute('aria-pressed', state.safeMode ? 'true' : 'false');
    label.textContent = state.safeMode ? 'Safe Mode' : 'Advanced';

    if (statusBadge) {
        statusBadge.textContent = state.safeMode ? 'ACTIVE' : 'BYPASSED';
        statusBadge.className = state.safeMode ? 'badge badge-mint' : 'badge badge-coral';
    }
}

// --- Background Polling ---
function startPeriodicUpdates() {
    clearInterval(state.timers.stats);
    clearInterval(state.timers.processes);

    state.timers.stats = setInterval(refreshStats, 2000);
    state.timers.processes = setInterval(() => {
        if (state.currentTab === 'processes' || state.currentTab === 'dashboard') {
            refreshProcesses();
        }
    }, 4000);
}

async function handleManualRefresh() {
    const btn = document.getElementById('refreshBtn');
    btn.classList.add('is-spinning');
    setStatusBar('Scanning system…', 'scanning');
    try {
        await Promise.all([refreshStats(), refreshProcesses()]);
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    } finally {
        setTimeout(() => btn.classList.remove('is-spinning'), 320);
    }
}

async function refreshStats() {
    try {
        const stats = await apiCall('get_system_stats');
        if (!stats || stats.error) return;
        state.lastStats = stats;

        const memPct = Number(stats.mem_percent) || 0;
        const cpuPct = Number(stats.cpu_percent) || 0;

        document.getElementById('ramValue').textContent = `${stats.mem_used_gb} / ${stats.mem_total_gb} GB`;
        const ramChip = document.getElementById('ramPercent');
        ramChip.textContent = `${Math.round(memPct)}%`;

        const ramBar = document.getElementById('ramProgressBar');
        ramBar.style.width = `${Math.min(100, memPct)}%`;

        if (memPct >= 85) {
            ramBar.className = 'meter-fill meter-coral';
            ramChip.className = 'kpi-chip chip-coral';
        } else if (memPct >= 70) {
            ramBar.className = 'meter-fill meter-amber';
            ramChip.className = 'kpi-chip chip-amber';
        } else {
            ramBar.className = 'meter-fill meter-cryo';
            ramChip.className = 'kpi-chip chip-cryo';
        }

        const avail = stats.mem_available_gb != null
            ? `${stats.mem_available_gb} GB available`
            : `${Math.max(0, stats.mem_total_gb - stats.mem_used_gb).toFixed(2)} GB available`;
        document.getElementById('ramAvailableText').textContent = avail;

        document.getElementById('cpuValue').textContent = `${cpuPct.toFixed(1)}%`;
        const cpuChip = document.getElementById('cpuPercent');
        cpuChip.textContent = `${Math.round(cpuPct)}%`;
        const cpuBar = document.getElementById('cpuProgressBar');
        cpuBar.style.width = `${Math.min(100, cpuPct)}%`;

        if (cpuPct >= 85) {
            cpuBar.className = 'meter-fill meter-coral';
            cpuChip.className = 'kpi-chip chip-coral';
        } else if (cpuPct >= 60) {
            cpuBar.className = 'meter-fill meter-amber';
            cpuChip.className = 'kpi-chip chip-amber';
        } else {
            cpuBar.className = 'meter-fill meter-mint';
            cpuChip.className = 'kpi-chip chip-mint';
        }

        if (stats.cpu_count) {
            document.getElementById('cpuCoresText').textContent = `${stats.cpu_count} logical cores`;
        }

        updateManagedKPI(stats.total_processes);
        pushChartSample(cpuPct, memPct);
    } catch (err) {
        console.error('Stats refresh failed:', err);
    }
}

async function refreshProcesses() {
    try {
        // Fetch full list for the current mode so client-side search & filter counts stay exact
        const list = await apiCall('get_processes', '', state.safeMode);
        if (!Array.isArray(list)) return;

        state.processes = list;
        updateFilterCounts();
        updateManagedKPI(state.lastStats?.total_processes);
        populateAppDropdowns();

        if (state.currentTab === 'processes') {
            renderProcessList();
        } else if (state.currentTab === 'dashboard') {
            renderTriagePanel();
        }

        updateStatusSummary();
    } catch (err) {
        console.error('Process refresh failed:', err);
    }
}

function updateManagedKPI(totalSystemProcs) {
    const managed = state.processes.length;
    const frozen = state.processes.filter(p => p.status === 'Suspended').length;
    const active = Math.max(0, managed - frozen);
    const total = Number(totalSystemProcs) || managed;

    document.getElementById('managedCountValue').textContent = managed;
    document.getElementById('frozenBadge').textContent = `${frozen} frozen`;
    document.getElementById('frozenBadge').className = frozen > 0 ? 'kpi-chip chip-cryo' : 'kpi-chip chip-neutral';
    document.getElementById('dashFrozenCount').textContent = frozen;
    document.getElementById('procTotalText').textContent = `${total} total system processes`;

    const navBadge = document.getElementById('navProcCount');
    navBadge.textContent = managed;
    navBadge.hidden = managed === 0;

    const activePct = managed > 0 ? (active / managed) * 100 : 0;
    const frozenPct = managed > 0 ? (frozen / managed) * 100 : 0;
    document.getElementById('segActive').style.width = `${activePct}%`;
    document.getElementById('segFrozen').style.width = `${frozenPct}%`;
}

function updateFilterCounts() {
    const all = state.processes.length;
    const pinned = state.processes.filter(p => p.is_pinned).length;
    const suspended = state.processes.filter(p => p.status === 'Suspended').length;
    const scheduled = state.processes.filter(p => p.has_schedule).length;

    document.getElementById('countAll').textContent = all;
    document.getElementById('countPinned').textContent = pinned;
    document.getElementById('countSuspended').textContent = suspended;
    document.getElementById('countScheduled').textContent = scheduled;
}

function updateStatusSummary() {
    const totalGb = (state.processes.reduce((acc, p) => acc + (Number(p.memory) || 0), 0) / 1024).toFixed(2);
    document.getElementById('statusMemorySummary').textContent = `Managed: ${totalGb} GB`;
}

// --- HiDPI Charts (Main Telemetry + CPU Sparkline) ---
let chartCanvas, chartCtx, chartCssW = 500, chartCssH = 220;
let sparkCanvas, sparkCtx, sparkCssW = 84, sparkCssH = 28;

function setupCharts() {
    chartCanvas = document.getElementById('resourceChart');
    chartCtx = chartCanvas.getContext('2d');
    sparkCanvas = document.getElementById('cpuSparkline');
    sparkCtx = sparkCanvas.getContext('2d');

    resizeCharts();
    window.addEventListener('resize', resizeCharts);

    if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => resizeCharts());
        ro.observe(document.getElementById('chartStage'));
    }

    // Interactive crosshair tooltip on main telemetry chart
    chartCanvas.addEventListener('mousemove', (e) => {
        const len = state.chartHistory.cpu.length;
        if (len < 2) return;
        const rect = chartCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const padL = 36, padR = 10;
        const plotW = Math.max(1, chartCssW - padL - padR);
        const rel = Math.max(0, Math.min(1, (x - padL) / plotW));
        const idx = Math.round(rel * (len - 1));
        if (idx !== state.chartHoverIndex) {
            state.chartHoverIndex = idx;
            drawMainChart();
        }
        updateChartTooltip(idx, x, e.clientY - rect.top);
    });

    chartCanvas.addEventListener('mouseleave', () => {
        state.chartHoverIndex = -1;
        document.getElementById('chartTooltip').hidden = true;
        drawMainChart();
    });
}

function sizeCanvasHiDPI(canvas, ctx, minW, minH) {
    const parent = canvas.parentElement;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(minW, Math.floor(rect.width || parent.clientWidth || minW));
    const h = Math.max(minH, Math.floor(rect.height || parent.clientHeight || minH));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
}

function resizeCharts() {
    if (chartCanvas && chartCtx) {
        const s = sizeCanvasHiDPI(chartCanvas, chartCtx, 180, 140);
        chartCssW = s.w;
        chartCssH = s.h;
        drawMainChart();
    }
    if (sparkCanvas && sparkCtx && sparkCanvas.offsetParent !== null) {
        const s = sizeCanvasHiDPI(sparkCanvas, sparkCtx, 60, 22);
        sparkCssW = s.w;
        sparkCssH = s.h;
        drawSparkline();
    }
}

function pushChartSample(cpu, ram) {
    const h = state.chartHistory;
    const prevRam = h.ram.length > 0 ? h.ram[h.ram.length - 1] : ram;
    const prevCpu = h.cpu.length > 0 ? h.cpu[h.cpu.length - 1] : cpu;

    h.cpu.push(cpu);
    h.ram.push(ram);
    if (h.cpu.length > h.maxPoints) {
        h.cpu.shift();
        h.ram.shift();
    }
    updateTelemetryStrip();

    // Animate the newly appended point smoothly at 60fps
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || h.ram.length < 2) {
        state.chartAnim.progress = 1;
        drawMainChart();
        drawSparkline();
        return;
    }

    if (state.chartAnim.rafId) cancelAnimationFrame(state.chartAnim.rafId);
    state.chartAnim.prevRam = prevRam;
    state.chartAnim.prevCpu = prevCpu;
    state.chartAnim.start = performance.now();
    state.chartAnim.progress = 0;

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const tick = (now) => {
        const elapsed = now - state.chartAnim.start;
        const raw = Math.min(1, elapsed / state.chartAnim.duration);
        state.chartAnim.progress = easeOutCubic(raw);
        drawMainChart();
        drawSparkline();
        if (raw < 1) {
            state.chartAnim.rafId = requestAnimationFrame(tick);
        } else {
            state.chartAnim.rafId = null;
        }
    };
    state.chartAnim.rafId = requestAnimationFrame(tick);
}

function getInterpolatedSeries(rawArr, prevVal) {
    const p = state.chartAnim.progress;
    if (p >= 1 || rawArr.length < 2) return rawArr;
    const copy = rawArr.slice();
    copy[copy.length - 1] = prevVal + (rawArr[rawArr.length - 1] - prevVal) * p;
    return copy;
}

// Monotone cubic Hermite spline (smooth curves with ZERO overshoot past 0/100)
function traceMonotonePath(ctx, pts) {
    if (pts.length === 0) return;
    if (pts.length === 1) {
        ctx.moveTo(pts[0].x, pts[0].y);
        return;
    }
    const n = pts.length;
    const d = [];
    const m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) {
        const dx = Math.max(1e-6, pts[i + 1].x - pts[i].x);
        d.push((pts[i + 1].y - pts[i].y) / dx);
    }
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
        if (d[i - 1] * d[i] <= 0) m[i] = 0;
        else m[i] = (d[i - 1] + d[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
        if (Math.abs(d[i]) < 1e-6) {
            m[i] = 0;
            m[i + 1] = 0;
        } else {
            const a = m[i] / d[i];
            const b = m[i + 1] / d[i];
            const s = a * a + b * b;
            if (s > 9) {
                const t = 3 / Math.sqrt(s);
                m[i] = t * a * d[i];
                m[i + 1] = t * b * d[i];
            }
        }
    }

    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < n - 1; i++) {
        const h = pts[i + 1].x - pts[i].x;
        ctx.bezierCurveTo(
            pts[i].x + h / 3, pts[i].y + (m[i] * h) / 3,
            pts[i + 1].x - h / 3, pts[i + 1].y - (m[i + 1] * h) / 3,
            pts[i + 1].x, pts[i + 1].y
        );
    }
}

function updateTelemetryStrip() {
    const { ram, cpu } = state.chartHistory;
    if (ram.length === 0) return;

    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
    document.getElementById('ramPeakVal').textContent = `${Math.max(...ram).toFixed(0)}%`;
    document.getElementById('ramAvgVal').textContent = `${avg(ram).toFixed(0)}%`;
    document.getElementById('cpuPeakVal').textContent = `${Math.max(...cpu).toFixed(1)}%`;
    document.getElementById('cpuAvgVal').textContent = `${avg(cpu).toFixed(1)}%`;
}

function drawMainChart() {
    if (!chartCtx || !chartCanvas) return;
    const ctx = chartCtx;
    const tc = getThemeColors();
    const w = chartCssW;
    const h = chartCssH;
    const padL = 36, padR = 10, padT = 10, padB = 18;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);

    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal dotted gridlines
    ctx.font = '10px "Cascadia Mono", Consolas, monospace';
    ctx.textBaseline = 'middle';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
        const val = 100 - i * 25;
        const y = Math.round(padT + (plotH * i) / steps) + 0.5;
        ctx.save();
        ctx.strokeStyle = i === steps ? tc.chartAxis : tc.chartGrid;
        if (i < steps) ctx.setLineDash([2, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = tc.chartLabel;
        ctx.textAlign = 'right';
        ctx.fillText(`${val}%`, padL - 7, y);
    }

    const len = state.chartHistory.ram.length;
    if (len < 2) {
        ctx.fillStyle = tc.chartLabel;
        ctx.font = '12px "Segoe UI Variable Text", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Collecting live telemetry…', padL + plotW / 2, padT + plotH / 2);
        return;
    }

    const xFor = (i) => padL + (i / (len - 1)) * plotW;
    const yFor = (val) => padT + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;

    const plotSeries = (data, stroke, fillTop) => {
        const pts = data.map((v, i) => ({ x: xFor(i), y: yFor(v) }));

        ctx.beginPath();
        traceMonotonePath(ctx, pts);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();

        // Smooth area fill fade under monotone curve
        ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
        ctx.lineTo(pts[0].x, padT + plotH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        grad.addColorStop(0, fillTop);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fill();

        // Terminal live dot with subtle halo ring
        const last = pts[pts.length - 1];
        ctx.beginPath();
        ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = fillTop;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = stroke;
        ctx.fill();
    };

    const ramSeries = getInterpolatedSeries(state.chartHistory.ram, state.chartAnim.prevRam);
    const cpuSeries = getInterpolatedSeries(state.chartHistory.cpu, state.chartAnim.prevCpu);

    if (state.chartVisible.ram) plotSeries(ramSeries, tc.chartRam, tc.chartRamFill);
    if (state.chartVisible.cpu) plotSeries(cpuSeries, tc.chartCpu, tc.chartCpuFill);

    // X-axis time anchors
    ctx.fillStyle = tc.chartLabel;
    ctx.font = '10px "Cascadia Mono", Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(`-${(len - 1) * 2}s`, padL, padT + plotH + 6);
    ctx.textAlign = 'right';
    ctx.fillText('Now', w - padR, padT + plotH + 6);

    // Interactive crosshair
    if (state.chartHoverIndex >= 0 && state.chartHoverIndex < len) {
        const hx = Math.round(xFor(state.chartHoverIndex)) + 0.5;
        ctx.save();
        ctx.strokeStyle = tc.chartCrosshair;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, padT);
        ctx.lineTo(hx, padT + plotH);
        ctx.stroke();
        ctx.restore();

        const markers = [];
        if (state.chartVisible.ram) markers.push([yFor(ramSeries[state.chartHoverIndex]), tc.chartRam]);
        if (state.chartVisible.cpu) markers.push([yFor(cpuSeries[state.chartHoverIndex]), tc.chartCpu]);
        markers.forEach(([py, color]) => {
            ctx.beginPath();
            ctx.arc(hx, py, 4, 0, Math.PI * 2);
            ctx.fillStyle = tc.bgSurface;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = color;
            ctx.stroke();
        });
    }
}

function updateChartTooltip(idx, cursorX, cursorY) {
    const tip = document.getElementById('chartTooltip');
    const tc = getThemeColors();
    const ramVal = state.chartHistory.ram[idx];
    const cpuVal = state.chartHistory.cpu[idx];
    const secsAgo = (state.chartHistory.ram.length - 1 - idx) * 2;

    tip.innerHTML = `
        <div class="tt-row" style="color:${tc.textSecondary};margin-bottom:2px;">${secsAgo === 0 ? 'Now' : `${secsAgo}s ago`}</div>
        <div class="tt-row"><span class="tt-dot" style="background:${tc.chartRam};"></span>RAM ${ramVal.toFixed(1)}%</div>
        <div class="tt-row"><span class="tt-dot" style="background:${tc.chartCpu};"></span>CPU ${cpuVal.toFixed(1)}%</div>
    `;
    tip.hidden = false;

    const stageW = document.getElementById('chartStage').clientWidth;
    const tipW = tip.offsetWidth || 105;
    const left = cursorX + 16 + tipW > stageW ? cursorX - tipW - 12 : cursorX + 14;
    const top = Math.max(8, Math.min(cursorY - 24, 170));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
}

function drawSparkline() {
    if (!sparkCtx || !sparkCanvas || sparkCanvas.offsetParent === null) return;
    const raw = state.chartHistory.cpu.slice(-16);
    const data = getInterpolatedSeries(raw, state.chartAnim.prevCpu);
    const tc = getThemeColors();
    const w = sparkCssW;
    const h = sparkCssH;
    sparkCtx.clearRect(0, 0, w, h);
    if (data.length < 2) return;

    const max = Math.max(20, ...data);
    const pts = data.map((v, i) => ({
        x: (i / (data.length - 1)) * w,
        y: h - 3 - (v / max) * (h - 6)
    }));

    sparkCtx.beginPath();
    traceMonotonePath(sparkCtx, pts);
    sparkCtx.strokeStyle = tc.chartCpu;
    sparkCtx.lineWidth = 1.6;
    sparkCtx.lineCap = 'round';
    sparkCtx.stroke();

    sparkCtx.lineTo(pts[pts.length - 1].x, h);
    sparkCtx.lineTo(pts[0].x, h);
    sparkCtx.closePath();
    const grad = sparkCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tc.chartCpuFill);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sparkCtx.fillStyle = grad;
    sparkCtx.fill();
}

// --- Dashboard Quick Triage Panel ---
function renderTriagePanel() {
    const container = document.getElementById('triageList');
    const isFrozenTab = state.dashListMode === 'frozen';

    const items = isFrozenTab
        ? state.processes.filter(p => p.status === 'Suspended').sort((a, b) => b.memory - a.memory)
        : [...state.processes].sort((a, b) => b.memory - a.memory).slice(0, 6);

    if (items.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                ${isFrozenTab ? ICONS.snowflakeLg : ICONS.search}
                <p>${isFrozenTab ? 'No applications are currently frozen.' : 'No active applications detected yet.'}</p>
            </div>
        `;
        return;
    }

    container.innerHTML = items.map(proc => {
        const suspended = proc.status === 'Suspended';
        const dotClass = suspended ? 'suspended' : (proc.is_critical ? 'critical' : '');
        const safeName = escapeHtml(proc.name);
        const label = escapeHtml(displayProcName(proc.name));
        const sub = `${proc.count} ${proc.count === 1 ? 'proc' : 'procs'}${!suspended && proc.cpu > 0 ? ` · ${proc.cpu.toFixed(1)}% CPU` : ''}`;

        return `
            <div class="triage-row ${suspended ? 'is-frozen' : ''}">
                <span class="triage-dot ${dotClass}" aria-hidden="true"></span>
                <div class="triage-info">
                    <div class="triage-name" title="${safeName}">${label}</div>
                    <div class="triage-sub">${escapeHtml(sub)}</div>
                </div>
                <span class="triage-mem">${formatMem(proc.memory)}</span>
                ${suspended
                    ? `<button type="button" class="triage-btn" data-action="resume" data-app="${safeName}" title="Resume ${safeName}" aria-label="Resume ${safeName}">${ICONS.play}</button>`
                    : `<button type="button" class="triage-btn" data-action="trim" data-app="${safeName}" title="Trim ${safeName}" aria-label="Trim memory for ${safeName}">${ICONS.trim}</button>`
                }
            </div>
        `;
    }).join('');
}

// --- Processes Table Rendering ---
function renderProcessList() {
    const listEl = document.getElementById('processList');
    const q = state.searchQuery.toLowerCase();

    let filtered = state.processes.filter(p => {
        if (q && !p.name.toLowerCase().includes(q)) return false;
        if (state.filterMode === 'pinned') return p.is_pinned;
        if (state.filterMode === 'suspended') return p.status === 'Suspended';
        if (state.filterMode === 'scheduled') return p.has_schedule;
        return true;
    });

    const sorters = {
        memory: (a, b) => b.memory - a.memory,
        cpu:    (a, b) => b.cpu - a.cpu,
        name:   (a, b) => a.name.localeCompare(b.name)
    };
    filtered.sort(sorters[state.sortBy] || sorters.memory);

    if (state.sortBy !== 'name' && state.filterMode !== 'pinned') {
        filtered.sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0));
    }

    if (filtered.length === 0) {
        const msg = state.searchQuery
            ? `No processes match "${escapeHtml(state.searchQuery)}".`
            : 'No processes match this filter.';
        listEl.innerHTML = `
            <div class="empty-state">
                ${ICONS.search}
                <p>${msg}</p>
            </div>
        `;
        setStatusBar(`0 of ${state.processes.length} shown · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
        return;
    }

    const maxMem = Math.max(256, ...state.processes.map(p => Number(p.memory) || 0));
    const prevScroll = listEl.scrollTop;

    listEl.innerHTML = filtered.map(proc => {
        const suspended = proc.status === 'Suspended';
        const dotClass = suspended ? 'suspended' : (proc.is_critical ? 'critical' : '');
        const safeName = escapeHtml(proc.name);
        const label = escapeHtml(displayProcName(proc.name));
        const sharePct = Math.max(2, Math.min(100, ((Number(proc.memory) || 0) / maxMem) * 100));
        const barTier = proc.memory >= 2048 ? 'extreme' : (proc.memory >= 900 ? 'heavy' : '');

        const cpuText = proc.cpu >= 0.1 ? `${proc.cpu.toFixed(1)}%` : '—';
        const cpuClass = proc.cpu >= 40 ? 'cpu-high' : (proc.cpu >= 12 ? 'cpu-mid' : '');

        const pinLabel = proc.is_pinned ? `Unpin ${safeName}` : `Pin ${safeName}`;
        const schedLabel = `Schedule trim for ${safeName}`;

        return `
            <div class="proc-row ${suspended ? 'is-suspended' : ''}" role="listitem">
                <div class="proc-identity">
                    <span class="status-dot ${dotClass}" aria-hidden="true"></span>
                    <button type="button" class="row-icon-btn ${proc.is_pinned ? 'is-pinned' : ''}" data-action="pin" data-app="${safeName}" title="${pinLabel}" aria-label="${pinLabel}" aria-pressed="${proc.is_pinned ? 'true' : 'false'}">
                        ${proc.is_pinned ? ICONS.pinFilled : ICONS.pin}
                    </button>
                    <div class="proc-name-wrap">
                        <span class="proc-name" title="${safeName}">${label}</span>
                        ${proc.count > 1 ? `<span class="proc-count" title="${proc.count} processes in group">${proc.count}</span>` : ''}
                        ${proc.is_critical ? `<span class="badge badge-amber">SYSTEM</span>` : ''}
                        ${suspended ? `<span class="badge badge-cryo">FROZEN</span>` : ''}
                    </div>
                </div>

                <div class="proc-mem-cell">
                    <span class="proc-mem-val">${formatMem(proc.memory)}</span>
                    <span class="mem-bar" aria-hidden="true">
                        <span class="mem-bar-fill ${barTier}" style="width:${sharePct.toFixed(1)}%;"></span>
                    </span>
                </div>

                <div class="proc-cpu-val ${cpuClass}">${cpuText}</div>

                <div class="proc-actions">
                    <button type="button" class="row-icon-btn ${proc.has_schedule ? 'is-scheduled' : ''}" data-action="schedule" data-app="${safeName}" title="${schedLabel}" aria-label="${schedLabel}">
                        ${ICONS.clock}
                    </button>
                    ${!suspended ? `
                        <button type="button" class="act-btn" data-action="trim" data-app="${safeName}" title="Trim working set memory">
                            ${ICONS.trim}<span>Trim</span>
                        </button>
                        <button type="button" class="act-btn act-btn-freeze" data-action="freeze" data-app="${safeName}" title="Freeze execution (0% CPU)">
                            ${ICONS.freeze}<span>Freeze</span>
                        </button>
                    ` : `
                        <button type="button" class="act-btn act-btn-resume" data-action="resume" data-app="${safeName}" title="Resume execution">
                            ${ICONS.play}<span>Resume</span>
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');
    listEl.scrollTop = prevScroll;

    const modeText = state.safeMode ? 'Safe Mode' : 'Advanced Mode';
    setStatusBar(`Showing ${filtered.length} of ${state.processes.length} · ${modeText}`, 'ready');
}

// --- Process Actions (Optimistic, 0ms Perceived Latency) ---
async function handleTogglePin(name) {
    const proc = state.processes.find(p => p.name === name);
    if (!proc) return;

    const prevPinned = Boolean(proc.is_pinned);
    const nextPinned = !prevPinned;

    // Update UI immediately — no waiting for full psutil scan
    proc.is_pinned = nextPinned;
    updateFilterCounts();
    if (state.currentTab === 'processes') renderProcessList();
    else renderTriagePanel();

    try {
        const res = await apiCall('toggle_pin', name);
        if (res?.success) {
            proc.is_pinned = Boolean(res.is_pinned);
            showToast(`${proc.is_pinned ? 'Pinned' : 'Unpinned'} ${displayProcName(name)}.`, 'info');
        } else {
            throw new Error(res?.error || 'Pin failed');
        }
    } catch {
        // Roll back on failure
        proc.is_pinned = prevPinned;
        updateFilterCounts();
        if (state.currentTab === 'processes') renderProcessList();
        else renderTriagePanel();
        showToast(`Failed to update pin state for ${name}.`, 'error');
    }
}

async function handleTrimProcess(btn, name) {
    const proc = state.processes.find(p => p.name === name);
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    if (btn.classList.contains('act-btn')) {
        btn.innerHTML = `${ICONS.trim}<span>Trimming…</span>`;
    }

    try {
        const res = await apiCall('trim_process', name);
        if (res?.success) {
            const freed = Number(res.freed_mb) || 0;
            const label = displayProcName(name);
            // Update local memory immediately without waiting for full process scan
            if (proc && Number.isFinite(Number(res.new_memory))) {
                proc.memory = Number(res.new_memory);
                updateStatusSummary();
                if (state.currentTab === 'dashboard') renderTriagePanel();
            }
            showToast(freed >= 1 ? `Trimmed ${label} — freed ${formatMem(freed)}.` : `Trimmed ${label}.`, 'success');
            if (btn.classList.contains('act-btn')) {
                btn.classList.add('act-btn-done');
                btn.innerHTML = `${ICONS.check}<span>Done</span>`;
            }
            // Refresh memory readout gently in place
            setTimeout(() => {
                if (state.currentTab === 'processes') renderProcessList();
                refreshStats();
            }, 520);
        } else {
            showToast(res?.error || `Could not trim ${name}.`, 'error');
            btn.innerHTML = origHtml;
            btn.disabled = false;
        }
    } catch {
        showToast(`Trim failed for ${name}.`, 'error');
        btn.innerHTML = origHtml;
        btn.disabled = false;
    }
}

async function handleToggleSuspend(btn, name, shouldSuspend) {
    const proc = state.processes.find(p => p.name === name);
    // Extra safety confirmation when attempting to suspend a critical system process
    if (shouldSuspend && proc?.is_critical) {
        const confirmed = await showConfirm({
            title: `Freeze ${displayProcName(name)}?`,
            message: `${name} is marked as a critical system process. Suspending it may freeze or crash Windows.`,
            confirmLabel: 'Freeze Anyway',
            danger: true
        });
        if (!confirmed) return;
    }

    const prevStatus = proc?.status;
    const prevCpu = proc?.cpu;

    // Optimistic state flip for instant tactile feel
    if (proc) {
        proc.status = shouldSuspend ? 'Suspended' : 'Running';
        if (shouldSuspend) proc.cpu = 0;
        updateFilterCounts();
        updateManagedKPI(state.lastStats?.total_processes);
        if (state.currentTab === 'processes') renderProcessList();
        else renderTriagePanel();
    }

    try {
        const res = await apiCall('toggle_suspend', name, shouldSuspend);
        if (res?.success) {
            showToast(`${shouldSuspend ? 'Suspended' : 'Resumed'} ${displayProcName(name)}.`, shouldSuspend ? 'info' : 'success');
            refreshStats();
        } else {
            throw new Error(res?.error || 'State change failed');
        }
    } catch (err) {
        // Roll back immediately on failure
        if (proc) {
            proc.status = prevStatus;
            proc.cpu = prevCpu;
            updateFilterCounts();
            updateManagedKPI(state.lastStats?.total_processes);
            if (state.currentTab === 'processes') renderProcessList();
            else renderTriagePanel();
        }
        showToast(err?.message || `Could not change state for ${name}.`, 'error');
    }
}

async function handleTrimAll(btn) {
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Trimming…';
    setStatusBar('Trimming all eligible processes…', 'scanning');

    try {
        const res = await apiCall('trim_all', state.safeMode);
        const count = res?.count || 0;
        const freed = Number(res?.freed_mb) || 0;
        const msg = freed >= 1
            ? `Trimmed ${count} ${count === 1 ? 'app' : 'apps'} — freed ${formatMem(freed)}.`
            : `Trimmed ${count} ${count === 1 ? 'app' : 'apps'}.`;
        showToast(msg, 'success');
        await Promise.all([refreshProcesses(), refreshStats()]);
    } catch {
        showToast('Batch trim failed.', 'error');
    } finally {
        btn.innerHTML = origHtml;
        btn.disabled = false;
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

async function handleResumeAll(btn) {
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Resuming…';
    setStatusBar('Resuming suspended applications…', 'scanning');

    try {
        const res = await apiCall('resume_all');
        const count = res?.count || 0;
        showToast(count > 0 ? `Resumed ${count} ${count === 1 ? 'app' : 'apps'}.` : 'No suspended apps to resume.', 'info');
        await Promise.all([refreshProcesses(), refreshStats()]);
    } catch {
        showToast('Failed to resume applications.', 'error');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

// --- Presets ---
async function loadPresets() {
    try {
        const presets = await apiCall('get_presets');
        state.presets = (presets && !presets.error) ? presets : {};
        renderPresetGrid();
    } catch {
        showToast('Failed to load presets.', 'error');
    }
}

function renderPresetGrid() {
    const grid = document.getElementById('presetsGrid');
    const names = Object.keys(state.presets);

    if (names.length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                ${ICONS.bolt}
                <p>No presets yet. Create a profile to suspend or trim multiple apps in one click.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = names.map(name => {
        const apps = state.presets[name] || {};
        const entries = Object.entries(apps);
        const safeName = escapeHtml(name);

        const chipsHtml = entries.slice(0, 5).map(([app, action]) => {
            const actClass = action === 'Trim' ? 'act-trim' : (action === 'Resume' ? 'act-resume' : '');
            return `<span class="preset-chip">${escapeHtml(displayProcName(app))} <span class="pc-act ${actClass}">${escapeHtml(action)}</span></span>`;
        }).join('') + (entries.length > 5 ? `<span class="preset-chip">+${entries.length - 5} more</span>` : '');

        return `
            <div class="preset-card">
                <div class="preset-head">
                    <h4 title="${safeName}">${safeName}</h4>
                    <span class="preset-count">${entries.length} ${entries.length === 1 ? 'app' : 'apps'}</span>
                </div>
                <div class="preset-chips">${chipsHtml}</div>
                <div class="preset-actions">
                    <div class="preset-actions-left">
                        <button type="button" class="btn btn-ghost btn-sm" data-preset-action="edit" data-preset="${safeName}">Edit</button>
                        <button type="button" class="btn-text-danger" data-preset-action="delete" data-preset="${safeName}">Delete</button>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" data-preset-action="apply" data-preset="${safeName}">Apply</button>
                </div>
            </div>
        `;
    }).join('');
}

async function handleApplyPreset(name, btn) {
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Applying…';
    setStatusBar(`Applying "${name}"…`, 'scanning');

    try {
        const res = await apiCall('apply_preset', name);
        if (res?.success) {
            showToast(`Applied "${name}" — ${res.success_count}/${res.targeted} running apps updated.`, 'success');
            await Promise.all([refreshProcesses(), refreshStats()]);
        } else {
            showToast(res?.error || res?.message || `Failed to apply "${name}".`, 'error');
        }
    } catch {
        showToast(`Failed to apply "${name}".`, 'error');
    } finally {
        btn.textContent = orig;
        btn.disabled = false;
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

async function handleDeletePreset(name) {
    const confirmed = await showConfirm({
        title: `Delete "${name}"?`,
        message: 'This preset profile will be permanently removed.',
        confirmLabel: 'Delete',
        danger: true
    });
    if (!confirmed) return;

    const next = { ...state.presets };
    delete next[name];
    try {
        const res = await apiCall('save_presets', next);
        if (res?.success) {
            state.presets = next;
            renderPresetGrid();
            showToast(`Deleted preset "${name}".`, 'info');
        } else {
            showToast('Failed to delete preset.', 'error');
        }
    } catch {
        showToast('Failed to delete preset.', 'error');
    }
}

function openPresetModal(name = null) {
    state.editingPresetName = name;
    state.tempPresetApps = name && state.presets[name] ? { ...state.presets[name] } : {};

    document.getElementById('presetModalTitle').textContent = name ? 'Edit Preset' : 'Create Preset';
    const nameInput = document.getElementById('presetNameInput');
    nameInput.value = name || '';
    nameInput.disabled = false; // Rename supported!

    renderPresetBuilderList();
    openModal('presetModal', nameInput);
}

function renderPresetBuilderList() {
    const listEl = document.getElementById('presetAppsList');
    const entries = Object.entries(state.tempPresetApps);

    if (entries.length === 0) {
        listEl.innerHTML = `<div class="empty-state" style="padding:24px 12px;"><p>Add an application action on the left.</p></div>`;
        return;
    }

    listEl.innerHTML = entries.map(([app, action]) => {
        const safeApp = escapeHtml(app);
        return `
            <div class="builder-item">
                <div class="builder-item-meta">
                    <span class="builder-item-name">${safeApp}</span>
                    <span class="builder-item-action">${escapeHtml(action)}</span>
                </div>
                <button type="button" class="chip-remove" data-remove-app="${safeApp}" aria-label="Remove ${safeApp}">${ICONS.close}</button>
            </div>
        `;
    }).join('');
}

function addAppToPresetBuilder() {
    const app = document.getElementById('presetAppSelect').value;
    const action = document.getElementById('presetActionSelect').value;
    if (!app) {
        showToast('Select an application first.', 'warn');
        return;
    }
    state.tempPresetApps[app] = action;
    renderPresetBuilderList();
}

async function savePreset() {
    const nameInput = document.getElementById('presetNameInput');
    const newName = nameInput.value.trim();

    if (!newName) {
        showToast('Enter a name for this preset.', 'warn');
        nameInput.focus();
        return;
    }
    if (Object.keys(state.tempPresetApps).length === 0) {
        showToast('Add at least one application action.', 'warn');
        return;
    }

    const next = { ...state.presets };
    if (state.editingPresetName && state.editingPresetName !== newName) {
        delete next[state.editingPresetName];
    }
    next[newName] = { ...state.tempPresetApps };

    try {
        const res = await apiCall('save_presets', next);
        if (res?.success) {
            state.presets = next;
            closeModal('presetModal');
            renderPresetGrid();
            showToast(state.editingPresetName ? `Updated preset "${newName}".` : `Created preset "${newName}".`, 'success');
        } else {
            showToast('Failed to save preset.', 'error');
        }
    } catch {
        showToast('Failed to save preset.', 'error');
    }
}

function populateAppDropdowns() {
    const names = [...new Set(state.processes.map(p => p.name))].sort((a, b) => a.localeCompare(b));
    ['presetAppSelect', 'thresholdAppSelect'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const current = el.value;
        el.innerHTML = `<option value="">Choose a process…</option>` +
            names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        el.value = current;
    });
}

// --- Rules & Safety ---
async function loadRules() {
    try {
        const rules = await apiCall('get_rules');
        if (!rules || rules.error) return;
        state.rules = {
            periodic_trim: rules.periodic_trim || {},
            ram_threshold: rules.ram_threshold || { enabled: false, threshold: 80, apps: [] }
        };

        const cfg = state.rules.ram_threshold;
        document.getElementById('ramLimitToggle').checked = Boolean(cfg.enabled);
        document.getElementById('ramLimitSlider').value = cfg.threshold || 80;
        document.getElementById('ramLimitSliderVal').textContent = `${cfg.threshold || 80}%`;
        document.getElementById('ramLimitSettings').classList.toggle('is-disabled', !cfg.enabled);

        renderThresholdChips();
    } catch {
        showToast('Failed to load automation rules.', 'error');
    }
}

function renderThresholdChips() {
    const container = document.getElementById('thresholdAppChips');
    const apps = state.rules.ram_threshold.apps || [];

    if (apps.length === 0) {
        container.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);">No target apps configured.</span>`;
        return;
    }

    container.innerHTML = apps.map(app => {
        const safeApp = escapeHtml(app);
        return `
            <span class="app-chip">
                <span>${safeApp}</span>
                <button type="button" class="chip-remove" data-remove-threshold="${safeApp}" aria-label="Remove ${safeApp}">${ICONS.close}</button>
            </span>
        `;
    }).join('');
}

async function saveRules(notify = false) {
    try {
        const res = await apiCall('save_rules', state.rules);
        if (res?.success && notify) {
            showToast('Rules saved.', 'success');
        }
    } catch {
        showToast('Failed to save rules.', 'error');
    }
}

// --- Schedule Modal ---
function openScheduleModal(appName) {
    state.activeScheduleApp = appName;
    document.getElementById('scheduleAppTitle').textContent = appName;

    const existing = state.rules.periodic_trim[appName] || { enabled: false, interval: 15 };
    const toggle = document.getElementById('periodicTrimToggle');
    toggle.checked = Boolean(existing.enabled);
    document.getElementById('periodicTrimInterval').value = existing.interval || 15;
    document.getElementById('periodicTrimSettings').classList.toggle('is-disabled', !existing.enabled);

    openModal('scheduleModal', toggle);
}

async function saveScheduleRules() {
    const appName = state.activeScheduleApp;
    if (!appName) return;

    const enabled = document.getElementById('periodicTrimToggle').checked;
    const rawInterval = parseInt(document.getElementById('periodicTrimInterval').value, 10);
    const interval = Number.isFinite(rawInterval) ? Math.max(1, Math.min(120, rawInterval)) : 15;

    if (enabled) {
        // Preserve existing last_run so editing interval doesn't trigger an immediate trim
        const prev = state.rules.periodic_trim[appName];
        state.rules.periodic_trim[appName] = {
            enabled: true,
            interval,
            last_run: prev?.last_run || Date.now() / 1000
        };
    } else {
        delete state.rules.periodic_trim[appName];
    }

    await saveRules(false);
    closeModal('scheduleModal');
    showToast(enabled ? `Scheduled ${displayProcName(appName)} every ${interval} min.` : `Removed schedule for ${displayProcName(appName)}.`, 'success');
    await refreshProcesses();
}

// --- Modal Management ---
function openModal(id, focusEl = null) {
    const modal = document.getElementById(id);
    if (!modal) return;
    state.lastFocusedElement = document.activeElement;
    modal.classList.add('open');
    if (focusEl) setTimeout(() => focusEl.focus(), 40);
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('open');
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
        state.lastFocusedElement.focus();
        state.lastFocusedElement = null;
    }
}

function showConfirm({ title, message, confirmLabel = 'Confirm', danger = true }) {
    return new Promise((resolve) => {
        document.getElementById('alertTitle').textContent = title;
        document.getElementById('alertMessage').textContent = message;

        const iconWrap = document.getElementById('alertIcon');
        iconWrap.innerHTML = ICONS.warn;
        iconWrap.classList.toggle('is-danger', danger);

        const cancelBtn = document.getElementById('alertCancelBtn');
        const confirmBtn = document.getElementById('alertConfirmBtn');

        cancelBtn.textContent = 'Cancel';
        confirmBtn.textContent = confirmLabel;
        confirmBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';

        const cleanup = (result) => {
            closeModal('alertModal');
            cancelBtn.onclick = null;
            confirmBtn.onclick = null;
            resolve(result);
        };

        cancelBtn.onclick = () => cleanup(false);
        confirmBtn.onclick = () => cleanup(true);
        openModal('alertModal', cancelBtn);
    });
}

// --- Non-Blocking Toast Notifications ---
function showToast(message, type = 'info') {
    const region = document.getElementById('toastRegion');
    if (!region) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`;
    region.appendChild(toast);

    while (region.children.length > 4) {
        region.removeChild(region.firstChild);
    }

    setTimeout(() => {
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 200);
    }, 3200);
}

function setStatusBar(text, mode = 'ready') {
    document.getElementById('statusBarText').textContent = text;
    const dot = document.getElementById('statusDot');
    dot.className = 'status-indicator';
    if (mode === 'scanning') dot.classList.add('scanning');
    else if (mode === 'error') dot.classList.add('error');
}

// --- Stateful Mock API (Browser Preview / Visual QA) ---
function setupMockApi() {
    const mockState = {
        ramPct: 58,
        cpuPct: 16.4,
        pinned: new Set(['chrome.exe', 'discord.exe']),
        suspended: new Set(['spotify.exe']),
        rules: {
            periodic_trim: { 'chrome.exe': { enabled: true, interval: 15, last_run: Date.now() / 1000 } },
            ram_threshold: { enabled: true, threshold: 85, apps: ['chrome.exe', 'zen.exe'] }
        },
        presets: {
            'Gaming Mode': { 'chrome.exe': 'Suspend', 'discord.exe': 'Trim', 'spotify.exe': 'Suspend' },
            'Focus Clean': { 'chrome.exe': 'Trim', 'code.exe': 'Trim' },
            'Deep Freeze': { 'steam.exe': 'Trim & Suspend', 'discord.exe': 'Suspend' }
        },
        procs: [
            { name: 'zen.exe', memory: 2840.6, count: 20, cpu: 6.4, is_critical: false },
            { name: 'chrome.exe', memory: 1420.5, count: 16, cpu: 12.8, is_critical: false },
            { name: 'Discord.exe', memory: 618.2, count: 6, cpu: 4.1, is_critical: false },
            { name: 'code.exe', memory: 892.4, count: 9, cpu: 2.3, is_critical: false },
            { name: 'steam.exe', memory: 412.8, count: 4, cpu: 0.4, is_critical: false },
            { name: 'spotify.exe', memory: 184.0, count: 5, cpu: 0.0, is_critical: false },
            { name: 'NVIDIA Overlay.exe', memory: 310.5, count: 5, cpu: 1.2, is_critical: false },
            { name: 'WhatsApp.Root.exe', memory: 148.2, count: 1, cpu: 0.2, is_critical: false },
            { name: 'explorer.exe', memory: 215.4, count: 1, cpu: 0.8, is_critical: true },
            { name: 'dwm.exe', memory: 164.0, count: 1, cpu: 2.4, is_critical: true }
        ]
    };

    window.pywebview = {
        api: {
            get_system_stats: async () => {
                mockState.ramPct = Math.max(38, Math.min(89, mockState.ramPct + (Math.random() - 0.48) * 3.2));
                mockState.cpuPct = Math.max(4, Math.min(78, mockState.cpuPct + (Math.random() - 0.5) * 9.0));
                const used = +(16.0 * (mockState.ramPct / 100)).toFixed(2);
                return {
                    mem_used_gb: used,
                    mem_total_gb: 16.0,
                    mem_available_gb: +(16.0 - used).toFixed(2),
                    mem_percent: Math.round(mockState.ramPct),
                    cpu_percent: +mockState.cpuPct.toFixed(1),
                    cpu_count: 12,
                    total_processes: 214,
                    suspended_count: mockState.suspended.size
                };
            },
            get_processes: async (query, safe) => {
                return mockState.procs
                    .filter(p => !safe || !p.is_critical)
                    .map(p => ({
                        ...p,
                        status: mockState.suspended.has(p.name) ? 'Suspended' : 'Running',
                        cpu: mockState.suspended.has(p.name) ? 0.0 : p.cpu,
                        is_pinned: mockState.pinned.has(p.name),
                        has_schedule: Boolean(mockState.rules.periodic_trim[p.name]?.enabled) ||
                            (mockState.rules.ram_threshold.enabled && mockState.rules.ram_threshold.apps.includes(p.name))
                    }));
            },
            toggle_suspend: async (name, shouldSuspend) => {
                if (shouldSuspend) mockState.suspended.add(name);
                else mockState.suspended.delete(name);
                return { success: true };
            },
            trim_process: async (name) => {
                const p = mockState.procs.find(item => item.name === name);
                if (!p) return { success: false, error: 'Not found' };
                const freed = +(p.memory * 0.28).toFixed(1);
                p.memory = +(p.memory - freed).toFixed(1);
                return { success: true, new_memory: p.memory, freed_mb: freed };
            },
            toggle_pin: async (name) => {
                const next = !mockState.pinned.has(name);
                if (next) mockState.pinned.add(name);
                else mockState.pinned.delete(name);
                return { success: true, is_pinned: next };
            },
            get_rules: async () => JSON.parse(JSON.stringify(mockState.rules)),
            save_rules: async (rules) => {
                mockState.rules = JSON.parse(JSON.stringify(rules));
                return { success: true };
            },
            get_presets: async () => JSON.parse(JSON.stringify(mockState.presets)),
            save_presets: async (presets) => {
                mockState.presets = JSON.parse(JSON.stringify(presets));
                return { success: true };
            },
            apply_preset: async (name) => {
                const p = mockState.presets[name];
                if (!p) return { success: false, error: `Preset '${name}' not found.` };
                return { success: true, targeted: Object.keys(p).length, success_count: Object.keys(p).length };
            },
            resume_all: async () => {
                const count = mockState.suspended.size;
                mockState.suspended.clear();
                return { success: true, count };
            },
            trim_all: async (safe) => {
                let count = 0, freed = 0;
                mockState.procs.forEach(p => {
                    if ((!safe || !p.is_critical) && !mockState.suspended.has(p.name)) {
                        const f = +(p.memory * 0.18).toFixed(1);
                        p.memory = +(p.memory - f).toFixed(1);
                        freed += f;
                        count++;
                    }
                });
                return { success: true, count, freed_mb: +freed.toFixed(1) };
            },
            minimize_to_tray: async () => ({ success: true }),
            exit_app: async () => ({ success: true })
        }
    };
}
