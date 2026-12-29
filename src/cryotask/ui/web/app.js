// ==========================================================================
// CryoTask v3.2 — Application Controller & HiDPI Telemetry Engine
// ==========================================================================

'use strict';

// --- Unified Stroke SVG Icon Set (Zero OS Emojis) ---
const ICONS = {
    pin: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    pinFilled: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    clock: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
    trim: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/></svg>`,
    exclude: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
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
    cleanup:   { title: 'Cleanup', subtitle: 'Safe, scan-first removal of temporary caches', tableView: false },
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
    minMemMb: 0,
    tagFilter: 'all',
    sortBy: 'memory',
    sortDir: 'desc',
    processes: [],
    lastStats: null,
    presets: {},
    cleanupItems: [],
    cleanupSelected: new Set(),
    cleanupResults: {},
    cleanupHasScanned: false,
    rules: {
        periodic_trim: {},
        ram_threshold: { enabled: false, threshold: 80, apps: [] },
        auto_trim: { enabled: false, threshold: 85, cooldown_minutes: 5, areas: ['standby_low'], last_run: 0 },
        exclusions: [],
        memory_areas: {
            standby_low: true,
            standby_full: false,
            modified: false,
            file_cache: false,
            combine_pages: false,
            working_sets: false
        },
        safety: {
            auto_resume_on_exit: true,
            game_mode_pause_trim: true,
            skip_foreground_on_trim_all: true
        },
        hotkey: { enabled: false, combo: 'Ctrl+Alt+M' },
        run_at_startup: false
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
    pendingPins: new Map(),
    pointerDownInList: false,
    deferredProcRender: false,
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

    // Trim All (header), Boost (header) & Resume All
    document.getElementById('headerTrimAllBtn')?.addEventListener('click', (e) => handleTrimAll(e.currentTarget));
    document.getElementById('headerBoostBtn')?.addEventListener('click', (e) => handleBoost(e.currentTarget));
    document.getElementById('trimAllBtn')?.addEventListener('click', (e) => handleTrimAll(e.currentTarget));
    document.getElementById('resumeAllBtn')?.addEventListener('click', (e) => handleResumeAll(e.currentTarget));

    // Cleanup tab actions
    document.getElementById('scanCleanupBtn')?.addEventListener('click', (e) => handleScanCleanup(e.currentTarget));
    document.getElementById('cleanSelectedBtn')?.addEventListener('click', (e) => handleRunCleanup(e.currentTarget));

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

    // Secondary filters (minimum RAM, tag filter, reset)
    document.getElementById('minMemFilter')?.addEventListener('change', (e) => {
        state.minMemMb = Number(e.target.value) || 0;
        renderProcessList();
    });

    document.getElementById('tagFilterSelect')?.addEventListener('change', (e) => {
        state.tagFilter = e.target.value || 'all';
        renderProcessList();
    });

    document.getElementById('resetFiltersBtn')?.addEventListener('click', () => {
        state.searchQuery = '';
        state.filterMode = 'all';
        state.minMemMb = 0;
        state.tagFilter = 'all';
        const s = document.getElementById('processSearch');
        if (s) s.value = '';
        const m = document.getElementById('minMemFilter');
        if (m) m.value = '0';
        const t = document.getElementById('tagFilterSelect');
        if (t) t.value = 'all';
        document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b.dataset.filter === 'all'));
        syncSearchUI();
        renderProcessList();
    });

    // Clickable sortable table headers
    document.querySelectorAll('.sort-col[data-sort]').forEach(btn => {
        btn.addEventListener('click', () => {
            const col = btn.dataset.sort;
            if (state.sortBy === col) {
                state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
            } else {
                state.sortBy = col;
                state.sortDir = col === 'name' ? 'asc' : 'desc';
            }
            syncSortHeaders();
            renderProcessList();
        });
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

    // Memory cleaning areas checkboxes + Purge Now
    document.querySelectorAll('[data-clean-area]').forEach(cb => {
        cb.addEventListener('change', () => {
            const areaMap = {};
            document.querySelectorAll('[data-clean-area]').forEach(el => {
                areaMap[el.dataset.cleanArea] = Boolean(el.checked);
            });
            state.rules.memory_areas = areaMap;
            saveRules(true);
        });
    });

    document.getElementById('purgeMemoryBtn')?.addEventListener('click', (e) => handlePurgeMemory(e.currentTarget));

    // Global Auto-Trim settings
    const autoTrimToggle = document.getElementById('autoTrimToggle');
    const autoTrimSlider = document.getElementById('autoTrimSlider');
    const autoTrimSliderVal = document.getElementById('autoTrimSliderVal');
    const autoTrimCooldown = document.getElementById('autoTrimCooldown');
    const autoTrimSettings = document.getElementById('autoTrimSettings');

    autoTrimToggle?.addEventListener('change', (e) => {
        state.rules.auto_trim.enabled = e.target.checked;
        autoTrimSettings?.classList.toggle('is-disabled', !e.target.checked);
        saveRules(true);
    });

    autoTrimSlider?.addEventListener('input', (e) => {
        if (autoTrimSliderVal) autoTrimSliderVal.textContent = `${e.target.value}%`;
    });

    autoTrimSlider?.addEventListener('change', (e) => {
        state.rules.auto_trim.threshold = Math.max(60, Math.min(95, parseInt(e.target.value, 10) || 80));
        saveRules(true);
    });

    autoTrimCooldown?.addEventListener('change', (e) => {
        const val = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 5));
        e.target.value = val;
        state.rules.auto_trim.cooldown_minutes = val;
        saveRules(true);
    });

    // Trim Exclusions (Whitelist)
    const addExclusion = () => {
        const input = document.getElementById('exclusionInput');
        const val = (input?.value || '').trim();
        if (!val) return;
        const lower = val.toLowerCase();
        if (!state.rules.exclusions.some(x => String(x).toLowerCase() === lower)) {
            state.rules.exclusions.push(val);
            saveRules(true);
            renderExclusionChips();
        }
        if (input) input.value = '';
    };
    document.getElementById('addExclusionBtn')?.addEventListener('click', addExclusion);
    document.getElementById('exclusionInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            addExclusion();
        }
    });

    // Safety & System Controls
    document.getElementById('autoResumeExitToggle')?.addEventListener('change', (e) => {
        state.rules.safety.auto_resume_on_exit = e.target.checked;
        saveRules(true);
    });

    document.getElementById('gameModePauseToggle')?.addEventListener('change', (e) => {
        state.rules.safety.game_mode_pause_trim = e.target.checked;
        saveRules(true);
    });

    document.getElementById('skipForegroundTrimToggle')?.addEventListener('change', (e) => {
        state.rules.safety.skip_foreground_on_trim_all = e.target.checked;
        saveRules(true);
    });

    document.getElementById('hotkeyToggle')?.addEventListener('change', (e) => {
        state.rules.hotkey.enabled = e.target.checked;
        saveRules(true);
    });

    document.getElementById('hotkeyComboInput')?.addEventListener('change', (e) => {
        const combo = e.target.value.trim() || 'Ctrl+Alt+M';
        e.target.value = combo;
        state.rules.hotkey.combo = combo;
        saveRules(true);
    });

    document.getElementById('startupToggle')?.addEventListener('change', async (e) => {
        const checked = e.target.checked;
        try {
            const res = await apiCall('set_run_at_startup', checked);
            if (res && res.success === false) {
                throw new Error(res.error || 'Failed to update startup setting.');
            }
            state.rules.run_at_startup = checked;
            saveRules(false);
            showToast(checked ? 'Enabled elevated launch at sign-in.' : 'Disabled launch at sign-in.', 'success');
        } catch (err) {
            e.target.checked = !checked;
            showToast(err?.message || 'Could not update startup task.', 'error');
        }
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
    // Guard against background refresh replacing DOM mid-click inside process list
    const procListEl = document.getElementById('processList');
    if (procListEl) {
        procListEl.addEventListener('pointerdown', () => {
            state.pointerDownInList = true;
        });
        const releasePointer = () => {
            if (!state.pointerDownInList) return;
            state.pointerDownInList = false;
            if (state.deferredProcRender) {
                state.deferredProcRender = false;
                setTimeout(() => {
                    if (!state.pointerDownInList && state.currentTab === 'processes') {
                        renderProcessList();
                    }
                }, 40);
            }
        };
        window.addEventListener('pointerup', releasePointer);
        window.addEventListener('pointercancel', releasePointer);
    }
    // Process table actions (event delegation — zero inline onclick!)
    document.getElementById('processList').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const appName = btn.dataset.app;
        const action = btn.dataset.action;
        if (!appName) return;

        if (action === 'pin') handleTogglePin(appName);
        else if (action === 'exclude') handleQuickToggleExclude(appName);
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

    // Exclusion chips remove action
    document.getElementById('exclusionChips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-remove-exclusion]');
        if (!btn) return;
        const app = btn.dataset.removeExclusion;
        state.rules.exclusions = state.rules.exclusions.filter(a => a !== app);
        saveRules(true);
        renderExclusionChips();
    });

    // Cleanup list checkboxes
    document.getElementById('cleanupList')?.addEventListener('change', (e) => {
        const cb = e.target.closest('input[data-cleanup-id]');
        if (!cb) return;
        const id = cb.dataset.cleanupId;
        if (cb.checked) state.cleanupSelected.add(id);
        else state.cleanupSelected.delete(id);
        updateCleanupSummary();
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

        const sessionFreedEl = document.getElementById('sessionFreedText');
        if (sessionFreedEl) {
            const freedSession = Number(stats.session_freed_mb) || 0;
            if (freedSession > 0) {
                sessionFreedEl.textContent = `Session freed: ${formatMem(freedSession)}`;
                sessionFreedEl.hidden = false;
            } else {
                sessionFreedEl.hidden = true;
            }
        }

        // Segmented RAM breakdown bar (hidden cleanly if null/absent)
        updateRamBreakdownUI(stats.mem_breakdown, Number(stats.mem_total_gb) * 1024);

        // Privilege badges & Game/Focus Mode active indicator
        updatePrivilegeBadgesUI(stats.privileges);
        const gameBadge = document.getElementById('gameModeActiveBadge');
        if (gameBadge) {
            gameBadge.hidden = !Boolean(stats.fullscreen_active);
        }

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

        // Preserve optimistic pin states while a toggle request is in-flight
        for (const p of list) {
            if (state.pendingPins.has(p.name)) {
                p.is_pinned = state.pendingPins.get(p.name);
            }
        }

        state.processes = list;
        updateFilterCounts();
        updateManagedKPI(state.lastStats?.total_processes);
        populateAppDropdowns();

        if (state.currentTab === 'processes') {
            if (state.pointerDownInList) {
                state.deferredProcRender = true;
            } else {
                renderProcessList();
            }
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
    const running = all - suspended;
    const scheduled = state.processes.filter(p => p.has_schedule).length;
    const highChurn = state.processes.filter(p => p.high_churn).length;

    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    setText('countAll', all);
    setText('countPinned', pinned);
    setText('countRunning', running);
    setText('countSuspended', suspended);
    setText('countScheduled', scheduled);
    setText('countHighChurn', highChurn);
}

function syncSortHeaders() {
    document.querySelectorAll('.sort-col[data-sort]').forEach(btn => {
        const isSorted = btn.dataset.sort === state.sortBy;
        btn.classList.toggle('is-sorted', isSorted);
        btn.setAttribute('aria-sort', isSorted ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
        const arrow = btn.querySelector('.sort-arrow');
        if (arrow) arrow.textContent = isSorted ? (state.sortDir === 'asc' ? '↑' : '↓') : '';
    });
}

async function handleQuickToggleExclude(appName) {
    const list = Array.isArray(state.rules.exclusions) ? [...state.rules.exclusions] : [];
    const target = appName.toLowerCase();
    const idx = list.findIndex(x => x.toLowerCase() === target);
    if (idx >= 0) {
        list.splice(idx, 1);
        showToast(`Removed ${displayProcName(appName)} from exclusions.`, 'info');
    } else {
        list.push(appName);
        showToast(`Excluded ${displayProcName(appName)} from Trim All & auto-trim.`, 'info');
    }
    state.rules.exclusions = list;
    renderProcessList();
    renderExclusionChips();
    await saveRules(false);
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

        // Subtle terminal live point (no large halo orb)
        const last = pts[pts.length - 1];
        ctx.beginPath();
        ctx.arc(last.x, last.y, 2.5, 0, Math.PI * 2);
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
        const safeName = escapeHtml(proc.name);
        const label = escapeHtml(displayProcName(proc.name));
        const sub = `${proc.count} ${proc.count === 1 ? 'proc' : 'procs'}${!suspended && proc.cpu > 0 ? ` · ${proc.cpu.toFixed(1)}% CPU` : ''}`;

        return `
            <div class="triage-row ${suspended ? 'is-frozen' : ''}">
                <div class="triage-info">
                    <div class="triage-name" title="${safeName}">${label}${proc.is_critical ? ' <span class="badge badge-amber">SYS</span>' : ''}</div>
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
    const exclusions = new Set((state.rules.exclusions || []).map(x => String(x).toLowerCase()));
    const hasActiveFilters = Boolean(q || state.filterMode !== 'all' || state.minMemMb > 0 || state.tagFilter !== 'all');

    const resetBtn = document.getElementById('resetFiltersBtn');
    if (resetBtn) resetBtn.hidden = !hasActiveFilters;

    let filtered = state.processes.filter(p => {
        const nameLower = p.name.toLowerCase();
        if (q && !nameLower.includes(q)) return false;
        if (state.minMemMb > 0 && (Number(p.memory) || 0) < state.minMemMb) return false;
        if (state.filterMode === 'pinned' && !p.is_pinned) return false;
        if (state.filterMode === 'running' && p.status === 'Suspended') return false;
        if (state.filterMode === 'suspended' && p.status !== 'Suspended') return false;
        if (state.filterMode === 'scheduled' && !p.has_schedule) return false;
        if (state.filterMode === 'high_churn' && !p.high_churn) return false;
        if (state.tagFilter === 'heavy_cpu' && (Number(p.cpu) || 0) < 5) return false;
        if (state.tagFilter === 'multi_proc' && (Number(p.count) || 1) <= 1) return false;
        if (state.tagFilter === 'excluded' && !exclusions.has(nameLower)) return false;
        if (state.tagFilter === 'hide_system' && p.is_critical) return false;
        return true;
    });

    const dir = state.sortDir === 'asc' ? 1 : -1;
    const sorters = {
        memory: (a, b) => (a.memory - b.memory) * dir,
        cpu:    (a, b) => (a.cpu - b.cpu) * dir,
        count:  (a, b) => ((a.count || 1) - (b.count || 1)) * dir,
        name:   (a, b) => a.name.localeCompare(b.name) * dir
    };
    filtered.sort((a, b) => {
        if (state.sortBy !== 'name' && state.filterMode !== 'pinned') {
            const pinDiff = (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
        }
        return (sorters[state.sortBy] || sorters.memory)(a, b);
    });

    syncSortHeaders();

    const sumMem = filtered.reduce((acc, p) => acc + (Number(p.memory) || 0), 0);
    const sumCpu = filtered.reduce((acc, p) => acc + (Number(p.cpu) || 0), 0);
    const summaryEl = document.getElementById('procSummaryText');
    if (summaryEl) {
        summaryEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'app' : 'apps'} · ${formatMem(sumMem)} · ${sumCpu.toFixed(1)}% CPU`;
    }

    if (filtered.length === 0) {
        const msg = state.searchQuery
            ? `No processes match "${escapeHtml(state.searchQuery)}".`
            : 'No processes match these filters.';
        listEl.innerHTML = `
            <div class="empty-state">
                ${ICONS.search}
                <p>${msg}</p>
            </div>
        `;
        setStatusBar(`0 of ${state.processes.length} shown · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
        return;
    }

    const totalManagedMem = Math.max(1, state.processes.reduce((acc, p) => acc + (Number(p.memory) || 0), 0));
    const maxMem = Math.max(256, ...state.processes.map(p => Number(p.memory) || 0));
    const prevScroll = listEl.scrollTop;

    // Remove empty state if switching back to rows
    const emptyEl = listEl.querySelector('.empty-state');
    if (emptyEl) emptyEl.remove();

    // Keyed in-place reconciliation so unaffected rows/pins keep their DOM nodes and never re-animate
    const existingRows = new Map();
    listEl.querySelectorAll('.proc-row[data-row-app]').forEach(el => {
        existingRows.set(el.dataset.rowApp, el);
    });

    const keepKeys = new Set();
    let cursor = listEl.firstElementChild;

    for (const proc of filtered) {
        const key = proc.name;
        keepKeys.add(key);

        const suspended = proc.status === 'Suspended';
        const isExcluded = exclusions.has(proc.name.toLowerCase());
        const isPinned = Boolean(proc.is_pinned);
        const safeName = escapeHtml(proc.name);
        const label = escapeHtml(displayProcName(proc.name));
        const sharePct = Math.max(2, Math.min(100, ((Number(proc.memory) || 0) / maxMem) * 100));
        const managedShare = (((Number(proc.memory) || 0) / totalManagedMem) * 100).toFixed(1);
        const barTier = proc.memory >= 2048 ? 'extreme' : (proc.memory >= 900 ? 'heavy' : '');
        const cpuText = proc.cpu >= 0.1 ? `${proc.cpu.toFixed(1)}%` : '—';
        const cpuClass = proc.cpu >= 40 ? 'cpu-high' : (proc.cpu >= 12 ? 'cpu-mid' : '');
        const pinLabel = isPinned ? `Unpin ${proc.name}` : `Pin ${proc.name}`;
        const excludeLabel = isExcluded ? `Remove ${proc.name} from trim exclusions` : `Exclude ${proc.name} from Trim All & auto-trim`;
        const schedLabel = `Schedule trim for ${proc.name}`;

        const badgesHtml = [
            proc.is_critical ? '<span class="badge badge-amber">SYS</span>' : '',
            isExcluded ? '<span class="badge badge-neutral">EXCLUDED</span>' : '',
            proc.high_churn ? '<span class="badge badge-amber" title="Re-allocated quickly after trimming — consider removing periodic trim">CHURN</span>' : '',
            suspended ? '<span class="badge badge-cryo">FROZEN</span>' : ''
        ].filter(Boolean).join('');

        let row = existingRows.get(key);
        if (!row) {
            row = document.createElement('div');
            row.className = `proc-row ${suspended ? 'is-suspended' : ''}`;
            row.setAttribute('role', 'listitem');
            row.dataset.rowApp = key;
            row.innerHTML = `
                <div class="proc-identity">
                    <button type="button" class="row-icon-btn ${isPinned ? 'is-pinned' : ''}" data-action="pin" data-app="${safeName}" data-pinned="${isPinned}" title="${escapeHtml(pinLabel)}" aria-label="${escapeHtml(pinLabel)}" aria-pressed="${isPinned ? 'true' : 'false'}">
                        ${isPinned ? ICONS.pinFilled : ICONS.pin}
                    </button>
                    <div class="proc-name-wrap">
                        <span class="proc-name" title="${safeName}">${label}</span>
                        <span class="proc-badges">${badgesHtml}</span>
                    </div>
                </div>
                <div class="proc-count-cell" title="${proc.count} ${proc.count === 1 ? 'process' : 'processes'}">${proc.count > 1 ? proc.count : '—'}</div>
                <div class="proc-mem-cell" title="${managedShare}% of managed RAM">
                    <span class="proc-mem-val">${formatMem(proc.memory)}</span>
                    <span class="mem-bar" aria-hidden="true">
                        <span class="mem-bar-fill ${barTier}" style="width:${sharePct.toFixed(1)}%;"></span>
                    </span>
                </div>
                <div class="proc-cpu-val ${cpuClass}">${cpuText}</div>
                <div class="proc-actions">
                    <button type="button" class="row-icon-btn ${isExcluded ? 'is-excluded' : ''}" data-action="exclude" data-app="${safeName}" data-excluded="${isExcluded}" title="${escapeHtml(excludeLabel)}" aria-label="${escapeHtml(excludeLabel)}" aria-pressed="${isExcluded ? 'true' : 'false'}">
                        ${ICONS.exclude}
                    </button>
                    <button type="button" class="row-icon-btn ${proc.has_schedule ? 'is-scheduled' : ''}" data-action="schedule" data-app="${safeName}" title="${escapeHtml(schedLabel)}" aria-label="${escapeHtml(schedLabel)}">
                        ${ICONS.clock}
                    </button>
                    <span class="proc-state-actions" data-suspended="${suspended}"></span>
                </div>
            `;
            const actWrapInit = row.querySelector('.proc-state-actions');
            actWrapInit.innerHTML = !suspended
                ? `<button type="button" class="act-btn" data-action="trim" data-app="${safeName}" title="Trim working set memory">${ICONS.trim}<span>Trim</span></button>
                   <button type="button" class="act-btn act-btn-freeze" data-action="freeze" data-app="${safeName}" title="Freeze execution (0% CPU)">${ICONS.freeze}<span>Freeze</span></button>`
                : `<button type="button" class="act-btn act-btn-resume" data-action="resume" data-app="${safeName}" title="Resume execution">${ICONS.play}<span>Resume</span></button>`;
        } else {
            row.classList.toggle('is-suspended', suspended);

            // Only touch pin button DOM when its pin state actually changed
            const pinBtn = row.querySelector('[data-action="pin"]');
            if (pinBtn && pinBtn.dataset.pinned !== String(isPinned)) {
                pinBtn.dataset.pinned = String(isPinned);
                pinBtn.classList.toggle('is-pinned', isPinned);
                pinBtn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
                pinBtn.setAttribute('aria-label', pinLabel);
                pinBtn.title = pinLabel;
                pinBtn.innerHTML = isPinned ? ICONS.pinFilled : ICONS.pin;
            }

            const badgesEl = row.querySelector('.proc-badges');
            if (badgesEl && badgesEl.innerHTML !== badgesHtml) {
                badgesEl.innerHTML = badgesHtml;
            }

            const countEl = row.querySelector('.proc-count-cell');
            const countText = proc.count > 1 ? String(proc.count) : '—';
            if (countEl && countEl.textContent !== countText) {
                countEl.textContent = countText;
                countEl.title = `${proc.count} ${proc.count === 1 ? 'process' : 'processes'}`;
            }

            const memCell = row.querySelector('.proc-mem-cell');
            if (memCell) memCell.title = `${managedShare}% of managed RAM`;
            const memVal = row.querySelector('.proc-mem-val');
            const memStr = formatMem(proc.memory);
            if (memVal && memVal.textContent !== memStr) memVal.textContent = memStr;
            const barFill = row.querySelector('.mem-bar-fill');
            if (barFill) {
                barFill.className = `mem-bar-fill ${barTier}`;
                barFill.style.width = `${sharePct.toFixed(1)}%`;
            }

            const cpuEl = row.querySelector('.proc-cpu-val');
            if (cpuEl) {
                cpuEl.className = `proc-cpu-val ${cpuClass}`;
                if (cpuEl.textContent !== cpuText) cpuEl.textContent = cpuText;
            }

            const exclBtn = row.querySelector('[data-action="exclude"]');
            if (exclBtn && exclBtn.dataset.excluded !== String(isExcluded)) {
                exclBtn.dataset.excluded = String(isExcluded);
                exclBtn.classList.toggle('is-excluded', isExcluded);
                exclBtn.setAttribute('aria-pressed', isExcluded ? 'true' : 'false');
                exclBtn.setAttribute('aria-label', excludeLabel);
                exclBtn.title = excludeLabel;
            }

            const schedBtn = row.querySelector('[data-action="schedule"]');
            if (schedBtn) schedBtn.classList.toggle('is-scheduled', Boolean(proc.has_schedule));

            const actWrap = row.querySelector('.proc-state-actions');
            if (actWrap && actWrap.dataset.suspended !== String(suspended)) {
                actWrap.dataset.suspended = String(suspended);
                actWrap.innerHTML = !suspended
                    ? `<button type="button" class="act-btn" data-action="trim" data-app="${safeName}" title="Trim working set memory">${ICONS.trim}<span>Trim</span></button>
                       <button type="button" class="act-btn act-btn-freeze" data-action="freeze" data-app="${safeName}" title="Freeze execution (0% CPU)">${ICONS.freeze}<span>Freeze</span></button>`
                    : `<button type="button" class="act-btn act-btn-resume" data-action="resume" data-app="${safeName}" title="Resume execution">${ICONS.play}<span>Resume</span></button>`;
            }
        }

        if (row === cursor) {
            cursor = cursor.nextElementSibling;
        } else {
            listEl.insertBefore(row, cursor);
        }
    }

    for (const [key, el] of existingRows) {
        if (!keepKeys.has(key)) el.remove();
    }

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

    // Lock optimistic value so in-flight background polls cannot revert it
    state.pendingPins.set(name, nextPinned);
    proc.is_pinned = nextPinned;
    updateFilterCounts();
    if (state.currentTab === 'processes') renderProcessList();
    else renderTriagePanel();

    try {
        const res = await apiCall('toggle_pin', name);
        if (res?.success) {
            const finalPinned = Boolean(res.is_pinned);
            proc.is_pinned = finalPinned;
            showToast(`${finalPinned ? 'Pinned' : 'Unpinned'} ${displayProcName(name)}.`, 'info');
        } else {
            throw new Error(res?.error || 'Pin failed');
        }
    } catch {
        // Roll back on failure
        proc.is_pinned = prevPinned;
        showToast(`Failed to update pin state for ${name}.`, 'error');
    } finally {
        state.pendingPins.delete(name);
        updateFilterCounts();
        if (state.currentTab === 'processes') renderProcessList();
        else renderTriagePanel();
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

async function handleBoost(btn) {
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Boosting…';
    setStatusBar('Boosting system memory…', 'scanning');

    try {
        const res = await apiCall('boost', state.safeMode);
        if (res && res.success === false) {
            throw new Error(res.error || 'Boost failed.');
        }
        const totalFreed = Number(res?.total_freed_mb ?? res?.freed_mb ?? 0);
        const wsFreed = Number(res?.working_set_freed_mb ?? res?.trimmed_mb ?? res?.trim_freed_mb ?? 0);
        const sbFreed = Number(res?.standby_reclaimed_mb ?? res?.standby_freed_mb ?? res?.reclaimed_mb ?? res?.purge_freed_mb ?? 0);

        let msg = `Boost complete: freed ${formatMem(totalFreed)}`;
        if (wsFreed > 0 || sbFreed > 0) {
            msg += ` (${formatMem(wsFreed)} working set + ${formatMem(sbFreed)} standby)`;
        }
        showToast(msg, 'success');
        await Promise.all([refreshProcesses(), refreshStats()]);
    } catch (err) {
        showToast(err?.message || 'Boost failed.', 'error');
    } finally {
        btn.innerHTML = origHtml;
        btn.disabled = false;
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

async function handlePurgeMemory(btn) {
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Purging…';
    setStatusBar('Purging selected memory areas…', 'scanning');

    try {
        await saveRules(false);
        const res = await apiCall('purge_memory');
        if (res && res.success === false) {
            throw new Error(res.error || 'Memory purge failed.');
        }
        const reclaimed = Number(res?.reclaimed_mb ?? res?.freed_mb ?? 0);
        const failed = Array.isArray(res?.results) ? res.results.filter(r => !r.ok).length : 0;
        if (failed > 0 && reclaimed <= 0) {
            showToast(`Purge completed with ${failed} permission or API ${failed === 1 ? 'error' : 'errors'}.`, 'warn');
        } else {
            showToast(`Memory purge complete — reclaimed ${formatMem(reclaimed)}.`, 'success');
        }
        await refreshStats();
    } catch (err) {
        showToast(err?.message || 'Memory purge failed.', 'error');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

function updateRamBreakdownUI(breakdown, totalMb) {
    const wrap = document.getElementById('ramBreakdown');
    if (!wrap) return;
    if (!breakdown || !(totalMb > 0)) {
        wrap.hidden = true;
        return;
    }

    const standby = Math.max(0, Number(breakdown.standby_mb) || 0);
    const modified = Math.max(0, (Number(breakdown.modified_mb) || 0) + (Number(breakdown.modified_no_write_mb) || 0));
    const free = Math.max(0, (Number(breakdown.free_mb) || 0) + (Number(breakdown.zero_mb) || 0));
    const inUse = breakdown.in_use_mb != null
        ? Math.max(0, Number(breakdown.in_use_mb))
        : Math.max(0, totalMb - standby - modified - free);

    const sum = Math.max(1, inUse + standby + modified + free);
    const pct = (v) => `${((v / sum) * 100).toFixed(1)}%`;

    const elInUse = document.getElementById('bdInUse');
    const elStandby = document.getElementById('bdStandby');
    const elModified = document.getElementById('bdModified');
    const elFree = document.getElementById('bdFree');

    if (elInUse) {
        elInUse.style.width = pct(inUse);
        elInUse.title = `In Use: ${formatMem(inUse)}`;
    }
    if (elStandby) {
        elStandby.style.width = pct(standby);
        elStandby.title = `Standby: ${formatMem(standby)}`;
    }
    if (elModified) {
        elModified.style.width = pct(modified);
        elModified.title = `Modified: ${formatMem(modified)}`;
    }
    if (elFree) {
        elFree.style.width = pct(free);
        elFree.title = `Free: ${formatMem(free)}`;
    }
    wrap.hidden = false;
}

function updatePrivilegeBadgesUI(privileges) {
    const quotaEl = document.getElementById('privQuotaBadge');
    const profileEl = document.getElementById('privProfileBadge');
    if (!quotaEl || !profileEl) return;

    const hasQuota = Boolean(privileges?.increase_quota);
    const hasProfile = Boolean(privileges?.profile_single_process);

    quotaEl.className = `badge ${hasQuota ? 'badge-mint' : 'badge-coral'}`;
    quotaEl.title = `SeIncreaseQuotaPrivilege: ${hasQuota ? 'Enabled' : 'Not held (Admin required)'}`;

    profileEl.className = `badge ${hasProfile ? 'badge-mint' : 'badge-coral'}`;
    profileEl.title = `SeProfileSingleProcessPrivilege: ${hasProfile ? 'Enabled' : 'Not held (Admin required)'}`;
}

// --- Cleanup Tab (Scan-First Workflow) ---
async function handleScanCleanup(btn, preserveResults = false) {
    if (btn) {
        btn.disabled = true;
        btn.dataset.origHtml = btn.innerHTML;
        btn.textContent = 'Scanning…';
    }
    setStatusBar('Scanning temporary caches…', 'scanning');

    try {
        const items = await apiCall('scan_cleanup');
        if (!Array.isArray(items)) {
            throw new Error(items?.error || 'Scan failed.');
        }
        state.cleanupItems = items;
        if (!preserveResults) {
            state.cleanupResults = {};
        }
        if (!state.cleanupHasScanned) {
            state.cleanupSelected = new Set(
                items.filter(item => item.default_selected).map(item => item.id)
            );
            state.cleanupHasScanned = true;
        }
        renderCleanupList();
        updateCleanupSummary();
        if (!preserveResults) {
            const totalMb = items.reduce((sum, item) => sum + (Number(item.mb) || 0), 0);
            showToast(`Scan complete — ${formatMem(totalMb)} reclaimable across ${items.length} categories.`, 'info');
        }
    } catch (err) {
        showToast(err?.message || 'Cleanup scan failed.', 'error');
    } finally {
        if (btn) {
            btn.innerHTML = btn.dataset.origHtml || 'Scan Now';
            btn.disabled = false;
        }
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
    }
}

function renderCleanupList() {
    const listEl = document.getElementById('cleanupList');
    if (!listEl) return;

    if (!state.cleanupItems || state.cleanupItems.length === 0) {
        listEl.innerHTML = `
            <div class="empty-state">
                ${ICONS.search}
                <p>No cleanup categories found.</p>
            </div>
        `;
        return;
    }

    listEl.innerHTML = state.cleanupItems.map(item => {
        const safeId = escapeHtml(item.id);
        const checked = state.cleanupSelected.has(item.id);
        const res = state.cleanupResults[item.id];
        let resultHtml = '';
        if (res) {
            if (res.error) {
                resultHtml = `<span class="cleanup-result is-error">${escapeHtml(res.error)}</span>`;
            } else {
                const freed = formatMem(res.freed_mb ?? 0);
                const skipped = Number(res.skipped_locked_count) || 0;
                resultHtml = `<span class="cleanup-result">Freed ${freed} · ${skipped} in-use skipped</span>`;
            }
        }

        const fileCount = Number(item.file_count) || 0;
        return `
            <label class="cleanup-row">
                <input type="checkbox" class="cleanup-check" data-cleanup-id="${safeId}" ${checked ? 'checked' : ''}>
                <div class="cleanup-info">
                    <div class="cleanup-title-row">
                        <span class="cleanup-label">${escapeHtml(item.label)}</span>
                        ${item.requires_admin ? `<span class="badge badge-amber">ADMIN</span>` : ''}
                    </div>
                    <span class="cleanup-desc">${escapeHtml(item.description)}</span>
                    ${resultHtml}
                </div>
                <div class="cleanup-meta">
                    <span class="cleanup-size">${formatMem(item.mb)}</span>
                    <span class="cleanup-files">${fileCount} ${fileCount === 1 ? 'file' : 'files'}</span>
                </div>
            </label>
        `;
    }).join('');
}

function updateCleanupSummary() {
    const summaryEl = document.getElementById('cleanupSelectedSummary');
    const cleanBtn = document.getElementById('cleanSelectedBtn');
    const selectedItems = state.cleanupItems.filter(item => state.cleanupSelected.has(item.id));
    const totalMb = selectedItems.reduce((sum, item) => sum + (Number(item.mb) || 0), 0);

    if (summaryEl) {
        summaryEl.textContent = `${selectedItems.length} selected · ${formatMem(totalMb)}`;
    }
    if (cleanBtn) {
        cleanBtn.disabled = selectedItems.length === 0;
    }
}

async function handleRunCleanup(btn) {
    const selectedIds = Array.from(state.cleanupSelected);
    if (selectedIds.length === 0) return;

    const selectedItems = state.cleanupItems.filter(item => state.cleanupSelected.has(item.id));
    const totalMb = selectedItems.reduce((sum, item) => sum + (Number(item.mb) || 0), 0);
    const includesRecycleBin = selectedIds.includes('recycle_bin');

    if (includesRecycleBin || totalMb > 500) {
        const reason = includesRecycleBin
            ? 'Your selection includes the Recycle Bin, which will be permanently emptied.'
            : `You are about to remove approximately ${formatMem(totalMb)} of cached files.`;
        const confirmed = await showConfirm({
            title: 'Proceed with cleanup?',
            message: `${reason} In-use files will be safely skipped.`,
            confirmLabel: 'Clean Selected',
            danger: true
        });
        if (!confirmed) return;
    }

    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Cleaning…';
    setStatusBar('Cleaning selected temporary caches…', 'scanning');

    try {
        const res = await apiCall('run_cleanup', selectedIds);
        if (res && res.error) {
            throw new Error(res.error);
        }
        const resultsArr = Array.isArray(res?.results) ? res.results : [];
        const map = {};
        resultsArr.forEach(r => { map[r.id] = r; });
        state.cleanupResults = map;

        const freedMb = Number(res?.total_freed_mb ?? 0);
        showToast(`Cleanup complete — freed ${formatMem(freedMb)}.`, 'success');
        await handleScanCleanup(document.getElementById('scanCleanupBtn'), true);
    } catch (err) {
        showToast(err?.message || 'Cleanup failed.', 'error');
    } finally {
        btn.textContent = origText;
        updateCleanupSummary();
        setStatusBar(`Ready · ${state.safeMode ? 'Safe Mode' : 'Advanced Mode'}`, 'ready');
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
    const datalist = document.getElementById('exclusionDatalist');
    if (datalist) {
        datalist.innerHTML = names.map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
    }
}

// --- Rules & Safety ---
async function loadRules() {
    try {
        const rules = await apiCall('get_rules');
        if (!rules || rules.error) return;
        state.rules = {
            periodic_trim: rules.periodic_trim || {},
            ram_threshold: rules.ram_threshold || { enabled: false, threshold: 80, apps: [] },
            auto_trim: {
                enabled: Boolean(rules.auto_trim?.enabled),
                threshold: Number(rules.auto_trim?.threshold) || 85,
                cooldown_minutes: Number(rules.auto_trim?.cooldown_minutes) || 5,
                areas: Array.isArray(rules.auto_trim?.areas) ? rules.auto_trim.areas : ['standby_low'],
                last_run: Number(rules.auto_trim?.last_run) || 0
            },
            exclusions: Array.isArray(rules.exclusions) ? rules.exclusions : [],
            memory_areas: {
                standby_low: rules.memory_areas?.standby_low !== false,
                standby_full: Boolean(rules.memory_areas?.standby_full),
                modified: Boolean(rules.memory_areas?.modified),
                file_cache: Boolean(rules.memory_areas?.file_cache),
                combine_pages: Boolean(rules.memory_areas?.combine_pages),
                working_sets: Boolean(rules.memory_areas?.working_sets)
            },
            safety: {
                auto_resume_on_exit: rules.safety?.auto_resume_on_exit !== false,
                game_mode_pause_trim: rules.safety?.game_mode_pause_trim !== false,
                skip_foreground_on_trim_all: rules.safety?.skip_foreground_on_trim_all !== false
            },
            hotkey: {
                enabled: Boolean(rules.hotkey?.enabled),
                combo: rules.hotkey?.combo || 'Ctrl+Alt+M'
            },
            run_at_startup: Boolean(rules.run_at_startup)
        };

        const cfg = state.rules.ram_threshold;
        document.getElementById('ramLimitToggle').checked = Boolean(cfg.enabled);
        document.getElementById('ramLimitSlider').value = cfg.threshold || 80;
        document.getElementById('ramLimitSliderVal').textContent = `${cfg.threshold || 80}%`;
        document.getElementById('ramLimitSettings').classList.toggle('is-disabled', !cfg.enabled);

        // Memory cleaning areas
        const areaMap = state.rules.memory_areas || {};
        document.querySelectorAll('[data-clean-area]').forEach(cb => {
            cb.checked = Boolean(areaMap[cb.dataset.cleanArea]);
        });

        // Global auto-trim
        const at = state.rules.auto_trim;
        const atToggle = document.getElementById('autoTrimToggle');
        const atSlider = document.getElementById('autoTrimSlider');
        const atSliderVal = document.getElementById('autoTrimSliderVal');
        const atCooldown = document.getElementById('autoTrimCooldown');
        const atSettings = document.getElementById('autoTrimSettings');
        if (atToggle) atToggle.checked = Boolean(at.enabled);
        if (atSlider) atSlider.value = at.threshold;
        if (atSliderVal) atSliderVal.textContent = `${at.threshold}%`;
        if (atCooldown) atCooldown.value = at.cooldown_minutes;
        if (atSettings) atSettings.classList.toggle('is-disabled', !at.enabled);

        // Safety & system controls
        const autoResumeEl = document.getElementById('autoResumeExitToggle');
        const gamePauseEl = document.getElementById('gameModePauseToggle');
        const skipFgEl = document.getElementById('skipForegroundTrimToggle');
        const hotkeyToggleEl = document.getElementById('hotkeyToggle');
        const hotkeyComboEl = document.getElementById('hotkeyComboInput');
        const startupEl = document.getElementById('startupToggle');
        if (autoResumeEl) autoResumeEl.checked = Boolean(state.rules.safety.auto_resume_on_exit);
        if (gamePauseEl) gamePauseEl.checked = Boolean(state.rules.safety.game_mode_pause_trim);
        if (skipFgEl) skipFgEl.checked = Boolean(state.rules.safety.skip_foreground_on_trim_all);
        if (hotkeyToggleEl) hotkeyToggleEl.checked = Boolean(state.rules.hotkey.enabled);
        if (hotkeyComboEl) hotkeyComboEl.value = state.rules.hotkey.combo || 'Ctrl+Alt+M';
        if (startupEl) startupEl.checked = Boolean(state.rules.run_at_startup);

        renderThresholdChips();
        renderExclusionChips();
    } catch {
        showToast('Failed to load automation rules.', 'error');
    }
}

function renderExclusionChips() {
    const container = document.getElementById('exclusionChips');
    if (!container) return;
    const items = state.rules.exclusions || [];

    if (items.length === 0) {
        container.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);">No excluded processes.</span>`;
        return;
    }

    container.innerHTML = items.map(app => {
        const safeApp = escapeHtml(app);
        return `
            <span class="app-chip">
                <span>${safeApp}</span>
                <button type="button" class="chip-remove" data-remove-exclusion="${safeApp}" aria-label="Remove ${safeApp}">${ICONS.close}</button>
            </span>
        `;
    }).join('');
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
const TOAST_ICONS = {
    success: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    info: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    warn: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    error: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
};

function dismissToast(toast) {
    if (!toast || toast.dataset.leaving === '1') return;
    toast.dataset.leaving = '1';
    if (toast._timerId) clearTimeout(toast._timerId);
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 220);
}

function showToast(message, type = 'info', durationMs = 3400) {
    const region = document.getElementById('toastRegion');
    if (!region) return;

    const safeType = TOAST_ICONS[type] ? type : 'info';
    const text = String(message ?? '');

    // Deduplicate identical active toast by restarting its timer instead of stacking spam
    const existing = Array.from(region.children).find(
        el => el.dataset.leaving !== '1' && el.dataset.msg === text && el.dataset.type === safeType
    );
    if (existing) {
        if (existing._timerId) clearTimeout(existing._timerId);
        const bar = existing.querySelector('.toast-progress-bar');
        if (bar) {
            bar.style.animation = 'none';
            void bar.offsetWidth;
            bar.style.animation = `toast-progress ${durationMs}ms linear forwards`;
        }
        existing._timerId = setTimeout(() => dismissToast(existing), durationMs);
        existing.classList.remove('is-pulsing');
        void existing.offsetWidth;
        existing.classList.add('is-pulsing');
        return;
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${safeType}`;
    toast.dataset.msg = text;
    toast.dataset.type = safeType;
    toast.setAttribute('role', safeType === 'error' ? 'alert' : 'status');
    toast.style.setProperty('--toast-duration', `${durationMs}ms`);
    toast.innerHTML = `
        <span class="toast-icon" aria-hidden="true">${TOAST_ICONS[safeType]}</span>
        <span class="toast-text">${escapeHtml(text)}</span>
        <button type="button" class="toast-close" aria-label="Dismiss notification">${ICONS.close}</button>
        <span class="toast-progress" aria-hidden="true"><span class="toast-progress-bar"></span></span>
    `;

    let remaining = durationMs;
    let startedAt = Date.now();
    const startTimer = (ms) => {
        startedAt = Date.now();
        toast._timerId = setTimeout(() => dismissToast(toast), ms);
    };

    toast.querySelector('.toast-close')?.addEventListener('click', () => dismissToast(toast));
    toast.addEventListener('mouseenter', () => {
        if (toast._timerId) clearTimeout(toast._timerId);
        remaining = Math.max(400, remaining - (Date.now() - startedAt));
        toast.classList.add('is-paused');
    });
    toast.addEventListener('mouseleave', () => {
        toast.classList.remove('is-paused');
        startTimer(remaining);
    });

    region.appendChild(toast);

    // Keep at most 4 active notifications on screen
    const active = Array.from(region.children).filter(el => el.dataset.leaving !== '1');
    while (active.length > 4) {
        dismissToast(active.shift());
    }

    startTimer(durationMs);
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
        sessionFreedMb: 428.5,
        savingsHistory: [],
        pinned: new Set(['chrome.exe', 'discord.exe']),
        suspended: new Set(['spotify.exe']),
        rules: {
            periodic_trim: { 'chrome.exe': { enabled: true, interval: 15, last_run: Date.now() / 1000 } },
            ram_threshold: { enabled: true, threshold: 85, apps: ['chrome.exe', 'zen.exe'] },
            auto_trim: { enabled: false, threshold: 82, cooldown_minutes: 5, areas: ['standby_low'], last_run: 0 },
            exclusions: ['obs64.exe'],
            memory_areas: {
                standby_low: true,
                standby_full: false,
                modified: false,
                file_cache: false,
                combine_pages: false,
                working_sets: false
            },
            safety: {
                auto_resume_on_exit: true,
                game_mode_pause_trim: true,
                skip_foreground_on_trim_all: true
            },
            hotkey: { enabled: false, combo: 'Ctrl+Alt+M' },
            run_at_startup: false
        },
        cleanup: [
            { id: 'user_temp', label: 'User Temp Files', description: 'Temporary files in %TEMP%.', default_selected: true, requires_admin: false, mb: 312.4, file_count: 842 },
            { id: 'windows_temp', label: 'Windows Temp Files', description: 'System temporary files in %WINDIR%\\Temp.', default_selected: true, requires_admin: true, mb: 96.8, file_count: 134 },
            { id: 'browser_cache', label: 'Browser Cache', description: 'Disk and code caches for Edge, Chrome, Brave, and Firefox.', default_selected: true, requires_admin: false, mb: 628.2, file_count: 4210 },
            { id: 'crash_dumps', label: 'Crash Dumps', description: 'Application CrashDumps and Windows Minidump files.', default_selected: true, requires_admin: false, mb: 44.0, file_count: 5 },
            { id: 'recycle_bin', label: 'Recycle Bin', description: 'Deleted files waiting in the Windows Recycle Bin.', default_selected: false, requires_admin: false, mb: 185.6, file_count: 23 },
            { id: 'windows_update', label: 'Windows Update Cache', description: 'Downloaded update packages in SoftwareDistribution\\Download.', default_selected: false, requires_admin: true, mb: 410.0, file_count: 18 },
            { id: 'shader_cache', label: 'GPU Shader Cache', description: 'Direct3D, NVIDIA, and AMD compiled shader caches.', default_selected: false, requires_admin: false, mb: 129.3, file_count: 291 }
        ],
        presets: {
            'Gaming Mode': { 'chrome.exe': 'Suspend', 'discord.exe': 'Trim', 'spotify.exe': 'Suspend' },
            'Focus Clean': { 'chrome.exe': 'Trim', 'code.exe': 'Trim' },
            'Deep Freeze': { 'steam.exe': 'Trim & Suspend', 'discord.exe': 'Suspend' }
        },
        procs: [
            { name: 'zen.exe', memory: 2840.6, count: 20, cpu: 6.4, is_critical: false, high_churn: false },
            { name: 'chrome.exe', memory: 1420.5, count: 16, cpu: 12.8, is_critical: false, high_churn: true },
            { name: 'Discord.exe', memory: 618.2, count: 6, cpu: 4.1, is_critical: false, high_churn: false },
            { name: 'code.exe', memory: 892.4, count: 9, cpu: 2.3, is_critical: false, high_churn: false },
            { name: 'steam.exe', memory: 412.8, count: 4, cpu: 0.4, is_critical: false, high_churn: false },
            { name: 'spotify.exe', memory: 184.0, count: 5, cpu: 0.0, is_critical: false, high_churn: false },
            { name: 'NVIDIA Overlay.exe', memory: 310.5, count: 5, cpu: 1.2, is_critical: false, high_churn: false },
            { name: 'WhatsApp.Root.exe', memory: 148.2, count: 1, cpu: 0.2, is_critical: false, high_churn: false },
            { name: 'explorer.exe', memory: 215.4, count: 1, cpu: 0.8, is_critical: true, high_churn: false },
            { name: 'dwm.exe', memory: 164.0, count: 1, cpu: 2.4, is_critical: true, high_churn: false }
        ]
    };

    const makeBreakdown = () => {
        const totalMb = 16 * 1024;
        const usedMb = totalMb * (mockState.ramPct / 100);
        const remaining = Math.max(0, totalMb - usedMb);
        const standby = +(remaining * 0.56).toFixed(1);
        const modified = +(totalMb * 0.032).toFixed(1);
        const free = +(Math.max(0, remaining - standby)).toFixed(1);
        return {
            zero_mb: +(free * 0.25).toFixed(1),
            free_mb: +(free * 0.75).toFixed(1),
            modified_mb: modified,
            modified_no_write_mb: 12.4,
            standby_mb: standby,
            standby_low_priority_mb: +(standby * 0.28).toFixed(1),
            bad_mb: 0.0
        };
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
                    suspended_count: mockState.suspended.size,
                    mem_breakdown: makeBreakdown(),
                    privileges: { increase_quota: true, profile_single_process: true },
                    session_freed_mb: +mockState.sessionFreedMb.toFixed(1),
                    fullscreen_active: false
                };
            },
            get_memory_breakdown: async () => makeBreakdown(),
            get_savings_history: async () => mockState.savingsHistory.slice(),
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
                mockState.sessionFreedMb += freed;
                mockState.savingsHistory.push({ ts: Date.now() / 1000, action: 'trim', freed_mb: freed, app: name });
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
            set_run_at_startup: async (enabled) => {
                mockState.rules.run_at_startup = Boolean(enabled);
                return { success: true, enabled: Boolean(enabled) };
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
                const excl = new Set((mockState.rules.exclusions || []).map(x => String(x).toLowerCase()));
                mockState.procs.forEach(p => {
                    if ((!safe || !p.is_critical) && !mockState.suspended.has(p.name) && !excl.has(p.name.toLowerCase())) {
                        const f = +(p.memory * 0.18).toFixed(1);
                        p.memory = +(p.memory - f).toFixed(1);
                        freed += f;
                        count++;
                    }
                });
                mockState.sessionFreedMb += freed;
                mockState.savingsHistory.push({ ts: Date.now() / 1000, action: 'trim_all', freed_mb: +freed.toFixed(1) });
                return { success: true, count, freed_mb: +freed.toFixed(1) };
            },
            boost: async (safe) => {
                let wsFreed = 0;
                let count = 0;
                const excl = new Set((mockState.rules.exclusions || []).map(x => String(x).toLowerCase()));
                mockState.procs.forEach(p => {
                    if ((!safe || !p.is_critical) && !mockState.suspended.has(p.name) && !excl.has(p.name.toLowerCase())) {
                        const f = +(p.memory * 0.22).toFixed(1);
                        p.memory = +(p.memory - f).toFixed(1);
                        wsFreed += f;
                        count++;
                    }
                });
                const sbFreed = 612.0;
                const totalFreed = +(wsFreed + sbFreed).toFixed(1);
                mockState.ramPct = Math.max(32, mockState.ramPct - 9);
                mockState.sessionFreedMb += totalFreed;
                mockState.savingsHistory.push({ ts: Date.now() / 1000, action: 'boost', freed_mb: totalFreed });
                return {
                    success: true,
                    trimmed_count: count,
                    skipped: 0,
                    working_set_freed_mb: +wsFreed.toFixed(1),
                    standby_reclaimed_mb: sbFreed,
                    total_freed_mb: totalFreed,
                    area_results: [{ ok: true, area: 'standby_low', status: 0, error: null, pages_combined: 0 }]
                };
            },
            purge_memory: async () => {
                const areaMap = mockState.rules.memory_areas || { standby_low: true };
                const areas = Object.keys(areaMap).filter(k => areaMap[k]);
                const reclaimed = +(areas.length * 245.5).toFixed(1);
                mockState.sessionFreedMb += reclaimed;
                mockState.ramPct = Math.max(34, mockState.ramPct - 4);
                return {
                    results: areas.map(a => ({ ok: true, area: a, status: 0, error: null, pages_combined: a === 'combine_pages' ? 4820 : 0 })),
                    reclaimed_mb: reclaimed
                };
            },
            scan_cleanup: async () => mockState.cleanup.map(item => ({ ...item, bytes: Math.round(item.mb * 1024 * 1024) })),
            run_cleanup: async (ids) => {
                const selected = new Set(Array.isArray(ids) ? ids : []);
                const results = [];
                let totalFreed = 0;
                mockState.cleanup.forEach(item => {
                    if (!selected.has(item.id)) return;
                    const origCount = item.file_count;
                    const skipped = item.id === 'recycle_bin' ? 0 : Math.min(origCount, 3);
                    const freedMb = +(item.mb * 0.92).toFixed(1);
                    item.mb = +(Math.max(0, item.mb - freedMb)).toFixed(1);
                    item.file_count = skipped;
                    totalFreed += freedMb;
                    results.push({
                        id: item.id,
                        label: item.label,
                        freed_bytes: Math.round(freedMb * 1024 * 1024),
                        freed_mb: freedMb,
                        deleted_count: Math.max(0, origCount - skipped),
                        skipped_locked_count: skipped,
                        error: null
                    });
                });
                return {
                    results,
                    total_freed_bytes: Math.round(totalFreed * 1024 * 1024),
                    total_freed_mb: +totalFreed.toFixed(1)
                };
            },
            minimize_to_tray: async () => ({ success: true }),
            exit_app: async () => ({ success: true })
        }
    };
}
