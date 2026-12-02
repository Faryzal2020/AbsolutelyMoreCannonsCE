/* ==========================================================================
   AMC-CE Web Wiki - Main Application Module
   ========================================================================== */

import { loadTurretsData, escapeHtml } from './dataLoader.js';
import {
    ALL_FEATURES,
    CATEGORY_ORDER,
    getFilterState,
    setCategory, getCategory,
    setSearchQuery, getSearchQuery,
    setSort, getSort,
    toggleSetFilter, setNumericFilter,
    resetNonCategoryFilters, resetAllFilters,
    drawerFilterCount, totalActiveFilterCount, getActiveFilterChips,
    filterAndGroupTurrets, getCaliberMm,
    serializeToSearchParams, hydrateFromSearchParams, getFilterIdentityKey,
} from './filters.js';
import { createTurretCard } from './turretCard.js';
import { openDetailModal, closeDetailModal, isModalOpen, setActiveTab } from './detailView.js';
import { initTooltips, hideTooltip, FEATURE_TIPS } from './tooltip.js';

const SEARCH_DEBOUNCE_MS = 140;

let allTurrets = [];
let searchTimer = null;
let renderedKey = null;

document.addEventListener('DOMContentLoaded', initApp);

async function initApp() {
    initTooltips();
    buildFeatureFilterCheckboxes();

    const { turrets } = await loadTurretsData();
    allTurrets = turrets;

    setupSearchListeners();
    setupCategoryTabListeners();
    setupFilterPanelListeners();
    setupSortListeners();
    setupResetListeners();
    setupModalListeners();

    window.addEventListener('popstate', syncFromUrl);

    hydrateFromSearchParams(location.search);
    syncControlsToState();
    renderCatalog();
    openTurretFromHash();
}

/* --------------------------------------------------------------------------
   Build Dynamic Multi-Select Feature Checkboxes inside Unified Filter Panel
   -------------------------------------------------------------------------- */

function buildFeatureFilterCheckboxes() {
    const container = document.getElementById('filter-features');
    if (!container) return;

    container.innerHTML = ALL_FEATURES.map(feat => {
        const tip = FEATURE_TIPS[feat] || feat;
        return `
            <label class="f-check" data-tip="${escapeHtml(tip)}">
                <input type="checkbox" value="${escapeHtml(feat)}">
                <span>${escapeHtml(feat)}</span>
            </label>
        `;
    }).join('');
}

/* --------------------------------------------------------------------------
   Catalog Rendering (Grouped by Category on "All Turrets", Flat on Single Tab)
   -------------------------------------------------------------------------- */

function renderCatalog() {
    const catalog = document.getElementById('turret-catalog');
    const emptyState = document.getElementById('no-results');
    const counter = document.getElementById('turret-counter');

    const { grouped, groups, totalMatched, baseFiltered } = filterAndGroupTurrets(allTurrets);

    // Live category tab counts reflect active non-category filters
    updateCategoryTabCounts(baseFiltered);

    counter.innerHTML = `<strong>${totalMatched}</strong> / ${allTurrets.length} TURRETS`;

    const fragment = document.createDocumentFragment();

    if (grouped) {
        groups.forEach((group, idx) => {
            const section = document.createElement('section');
            section.className = 'category-section';
            section.setAttribute('aria-label', group.category);

            const cals = group.turrets.map(getCaliberMm).filter(c => c > 0);
            const minCal = cals.length ? Math.min(...cals) : 0;
            const maxCal = cals.length ? Math.max(...cals) : 0;
            const calSpan = minCal > 0
                ? (minCal === maxCal ? `${minCal}mm` : `${minCal}–${maxCal}mm`)
                : '';

            const numLabel = String(idx + 1).padStart(2, '0');
            const header = document.createElement('header');
            header.className = 'category-section-header';
            header.innerHTML = `
                <div class="cat-sec-left">
                    <span class="cat-sec-index">${numLabel}</span>
                    <h2 class="cat-sec-title">${escapeHtml(group.category)}</h2>
                </div>
                <div class="cat-sec-meta">
                    ${calSpan ? `<span class="cat-sec-span">${escapeHtml(calSpan)}</span>` : ''}
                    <span class="cat-sec-count">${group.turrets.length} ${group.turrets.length === 1 ? 'UNIT' : 'UNITS'}</span>
                </div>
            `;
            section.appendChild(header);

            const grid = document.createElement('div');
            grid.className = 'turret-grid';
            group.turrets.forEach(turret => {
                grid.appendChild(createTurretCard(turret, selectTurret, false));
            });
            section.appendChild(grid);
            fragment.appendChild(section);
        });
    } else if (groups.length > 0) {
        const grid = document.createElement('div');
        grid.className = 'turret-grid';
        groups[0].turrets.forEach(turret => {
            grid.appendChild(createTurretCard(turret, selectTurret, false));
        });
        fragment.appendChild(grid);
    }

    catalog.replaceChildren(fragment);
    emptyState.hidden = totalMatched > 0;
    renderedKey = getFilterIdentityKey();

    updateFilterAffordances();
}

function updateCategoryTabCounts(baseFiltered) {
    const counts = { all: baseFiltered.length };
    for (const cat of CATEGORY_ORDER) counts[cat] = 0;
    for (const t of baseFiltered) {
        counts[t.category] = (counts[t.category] || 0) + 1;
    }

    document.querySelectorAll('#category-tabs .tab-count').forEach(el => {
        const key = el.dataset.countFor;
        el.textContent = String(counts[key] ?? 0);
    });
}

function updateFilterAffordances() {
    const drawerCount = drawerFilterCount();
    const totalCount = totalActiveFilterCount();

    const filterBtn = document.getElementById('filter-panel-btn');
    const countBadge = document.getElementById('filter-btn-count');
    filterBtn.classList.toggle('has-active', drawerCount > 0);
    countBadge.hidden = drawerCount === 0;
    countBadge.textContent = String(drawerCount);

    const summary = document.getElementById('filter-panel-summary');
    summary.textContent = drawerCount === 0
        ? 'No filters active'
        : `${drawerCount} active filter${drawerCount === 1 ? '' : 's'}`;

    const resetBtn = document.getElementById('reset-filters');
    resetBtn.hidden = totalCount === 0;

    // Render removable active filter chips in the status bar
    const chipsWrap = document.getElementById('active-filter-chips');
    const chips = getActiveFilterChips();
    if (chips.length === 0) {
        chipsWrap.hidden = true;
        chipsWrap.replaceChildren();
    } else {
        chipsWrap.hidden = false;
        const frag = document.createDocumentFragment();
        chips.forEach(chip => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'active-chip';
            btn.innerHTML = `<span>${escapeHtml(chip.label)}</span><span class="active-chip-x" aria-hidden="true">&times;</span>`;
            btn.setAttribute('aria-label', `Remove filter ${chip.label}`);
            btn.addEventListener('click', () => {
                chip.remove();
                syncControlsToState();
                commitFilterState();
            });
            frag.appendChild(btn);
        });
        chipsWrap.replaceChildren(frag);
    }
}

/* --------------------------------------------------------------------------
   URL State Sync
   -------------------------------------------------------------------------- */

function buildUrl(hash = '') {
    const query = serializeToSearchParams().toString();
    return `${location.pathname}${query ? `?${query}` : ''}${hash}`;
}

function commitFilterState() {
    history.replaceState(null, '', buildUrl());
    renderCatalog();
}

function syncControlsToState() {
    const st = getFilterState();

    // Category tabs
    document.querySelectorAll('#category-tabs .cat-tab').forEach(tab => {
        const active = tab.dataset.category === st.category;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
    });

    // Search & sort
    const searchInput = document.getElementById('search-input');
    searchInput.value = st.searchQuery;
    document.getElementById('clear-search').hidden = !st.searchQuery;
    document.getElementById('sort-select').value = st.sort;

    // Drawer checkboxes
    document.querySelectorAll('#filter-firemodes input[type="checkbox"]').forEach(cb => {
        cb.checked = st.fireModes.has(cb.value);
    });
    document.querySelectorAll('#filter-operation input[type="checkbox"]').forEach(cb => {
        cb.checked = st.operations.has(cb.value);
    });
    document.querySelectorAll('#filter-power-state input[type="checkbox"]').forEach(cb => {
        cb.checked = st.powerStates.has(cb.value);
    });
    document.querySelectorAll('#filter-features input[type="checkbox"]').forEach(cb => {
        cb.checked = st.features.has(cb.value);
    });

    // Drawer numeric inputs
    const numMap = {
        'f-cal-min': st.calMin,
        'f-cal-max': st.calMax,
        'f-pwr-min': st.pwrMin,
        'f-pwr-max': st.pwrMax,
        'f-steel-min': st.steelMin,
        'f-steel-max': st.steelMax,
        'f-work-max': st.workMax,
        'f-range-min': st.rangeMin,
    };
    for (const [id, val] of Object.entries(numMap)) {
        const el = document.getElementById(id);
        if (el) el.value = val !== null ? String(val) : '';
    }
}

function syncFromUrl() {
    hydrateFromSearchParams(location.search);
    syncControlsToState();

    if (getFilterIdentityKey() !== renderedKey) {
        renderCatalog();
    } else {
        updateFilterAffordances();
    }

    const id = turretIdFromHash();
    const turret = id ? allTurrets.find(t => t.id === id) : null;
    if (turret) openDetailModal(turret);
    else closeDetailModal();
}

function turretIdFromHash() {
    return location.hash.startsWith('#turret-') ? location.hash.slice('#turret-'.length) : '';
}

function openTurretFromHash() {
    const id = turretIdFromHash();
    const turret = id ? allTurrets.find(t => t.id === id) : null;
    if (turret) openDetailModal(turret);
}

/* --------------------------------------------------------------------------
   Detail Modal Coordination
   -------------------------------------------------------------------------- */

function selectTurret(turret) {
    hideTooltip();
    history.pushState({ turretId: turret.id }, '', buildUrl(`#turret-${turret.id}`));
    openDetailModal(turret);
}

function dismissTurret() {
    if (!isModalOpen()) return;
    hideTooltip();
    closeDetailModal();
    if (history.state && history.state.turretId) {
        history.back();
    } else {
        history.replaceState(null, '', buildUrl());
    }
}

/* --------------------------------------------------------------------------
   Event Listeners
   -------------------------------------------------------------------------- */

function setupSearchListeners() {
    const searchInput = document.getElementById('search-input');
    const clearBtn = document.getElementById('clear-search');

    searchInput.addEventListener('input', (e) => {
        const value = e.target.value;
        clearBtn.hidden = !value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            setSearchQuery(value);
            commitFilterState();
        }, SEARCH_DEBOUNCE_MS);
    });

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && searchInput.value) {
            e.stopPropagation();
            clearSearch();
        }
    });

    clearBtn.addEventListener('click', clearSearch);
}

function clearSearch() {
    const searchInput = document.getElementById('search-input');
    clearTimeout(searchTimer);
    searchInput.value = '';
    document.getElementById('clear-search').hidden = true;
    setSearchQuery('');
    commitFilterState();
    searchInput.focus();
}

function setupCategoryTabListeners() {
    const tabs = [...document.querySelectorAll('#category-tabs .cat-tab')];
    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => {
            setCategory(tab.dataset.category);
            syncControlsToState();
            commitFilterState();
        });

        tab.addEventListener('keydown', (e) => {
            const offset = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!offset) return;
            e.preventDefault();
            const next = tabs[(index + offset + tabs.length) % tabs.length];
            setCategory(next.dataset.category);
            syncControlsToState();
            commitFilterState();
            next.focus();
        });
    });
}

function setupFilterPanelListeners() {
    const toggleBtn = document.getElementById('filter-panel-btn');
    const panel = document.getElementById('unified-filter-panel');
    const closeBtn = document.getElementById('panel-close-btn');
    const clearPanelBtn = document.getElementById('panel-reset-btn');

    const setOpen = (open) => {
        panel.hidden = !open;
        toggleBtn.setAttribute('aria-expanded', String(open));
        toggleBtn.classList.toggle('open', open);
        if (!open) hideTooltip();
    };

    toggleBtn.addEventListener('click', () => setOpen(panel.hidden));
    closeBtn.addEventListener('click', () => setOpen(false));

    clearPanelBtn.addEventListener('click', () => {
        resetNonCategoryFilters();
        syncControlsToState();
        commitFilterState();
    });

    // Escape closes filter drawer when modal is closed
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !panel.hidden && !isModalOpen()) {
            setOpen(false);
            toggleBtn.focus();
        }
    });

    // Checkbox bindings
    const bindChecks = (containerId, filterKey) => {
        const wrap = document.getElementById(containerId);
        if (!wrap) return;
        wrap.addEventListener('change', (e) => {
            if (e.target.matches('input[type="checkbox"]')) {
                toggleSetFilter(filterKey, e.target.value);
                commitFilterState();
            }
        });
    };

    bindChecks('filter-firemodes', 'fireModes');
    bindChecks('filter-operation', 'operations');
    bindChecks('filter-power-state', 'powerStates');
    bindChecks('filter-features', 'features');

    // Numeric range bindings (debounced slightly for smooth typing)
    const numBindings = [
        ['f-cal-min', 'calMin'],
        ['f-cal-max', 'calMax'],
        ['f-pwr-min', 'pwrMin'],
        ['f-pwr-max', 'pwrMax'],
        ['f-steel-min', 'steelMin'],
        ['f-steel-max', 'steelMax'],
        ['f-work-max', 'workMax'],
        ['f-range-min', 'rangeMin'],
    ];
    let numTimer = null;
    for (const [id, key] of numBindings) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.addEventListener('input', () => {
            clearTimeout(numTimer);
            numTimer = setTimeout(() => {
                setNumericFilter(key, el.value);
                commitFilterState();
            }, 150);
        });
    }
}

function setupSortListeners() {
    document.getElementById('sort-select').addEventListener('change', (e) => {
        setSort(e.target.value);
        commitFilterState();
    });
}

function setupResetListeners() {
    document.getElementById('reset-filters').addEventListener('click', () => {
        resetAllFilters();
        syncControlsToState();
        commitFilterState();
        document.getElementById('search-input').focus();
    });
}

function setupModalListeners() {
    const backdrop = document.getElementById('detail-modal');
    document.getElementById('modal-close').addEventListener('click', dismissTurret);

    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) dismissTurret();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isModalOpen()) dismissTurret();
    });

    const tabs = [...document.querySelectorAll('.tab-btn')];
    tabs.forEach((btn, index) => {
        btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
        btn.addEventListener('keydown', (e) => {
            const offset = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!offset) return;
            e.preventDefault();
            const next = tabs[(index + offset + tabs.length) % tabs.length];
            setActiveTab(next.dataset.tab);
            next.focus();
        });
    });
}
