/* ==========================================================================
   AMC-CE Web Wiki - Unified Multi-Select Filter, Grouping & Sort Module
   ========================================================================== */

export const DEFAULT_SORT = 'caliber-asc';

export const CATEGORY_ORDER = [
    'Autocannons',
    'Cannons',
    'Howitzers',
    'Naval Guns',
    'Rotary Cannons',
    'Unmanned',
];

export const ALL_FEATURES = [
    'Enclosed',
    'Open-Top Shield',
    'Suppression Immune',
    'Ammo Cook-Off',
    'FCS Compatible',
    'CIWS',
    'Cross-Map Shelling',
    'Airburst / Flak',
    'Guided / VLS',
    'Nuclear',
    'Variable RPM',
    'Selectable Burst',
    'Multi-Barrel',
    'Mid-Burst Tracking',
    'Preserve Ammo',
    'Spray Discipline',
    'Turret Clamping',
    'Fire Arc',
    'Stabilized Optics',
    'Night Vision',
    'Low-Light Optics',
    'Elevated LoS',
];

const state = {
    category: 'all',
    searchQuery: '',
    sort: DEFAULT_SORT,
    fireModes: new Set(),     // 'direct' | 'indirect' | 'dual'
    operations: new Set(),    // 'manned' | 'auto'
    powerStates: new Set(),   // 'unpowered' | 'powered'
    features: new Set(),      // feature badge names (match ALL)
    calMin: null,
    calMax: null,
    pwrMin: null,
    pwrMax: null,
    steelMin: null,
    steelMax: null,
    workMax: null,
    rangeMin: null,
};

export function getMaxRange(turret) {
    return [turret.modes?.direct, turret.modes?.indirect]
        .reduce((max, mode) => Math.max(max, mode?.verb?.range || 0), 0);
}

export function getCaliberMm(turret) {
    if (Number.isFinite(turret.caliberMm) && turret.caliberMm > 0) {
        return turret.caliberMm;
    }
    const match = /([\d.]+)\s*(mm|cm|in)?/i.exec(turret.caliber || '');
    if (!match) return 0;
    const val = parseFloat(match[1]);
    if (!Number.isFinite(val)) return 0;
    const unit = (match[2] || 'mm').toLowerCase();
    return val * (unit === 'cm' ? 10 : unit === 'in' ? 25.4 : 1);
}

export function getTurretFireModeKey(turret) {
    const hasD = Boolean(turret.modes?.direct);
    const hasI = Boolean(turret.modes?.indirect);
    if (hasD && hasI) return 'dual';
    if (hasI) return 'indirect';
    return 'direct';
}

const byName = (a, b) => a.label.localeCompare(b.label);

const SORTERS = {
    'caliber-asc': (a, b) => getCaliberMm(a) - getCaliberMm(b) || byName(a, b),
    'caliber-desc': (a, b) => getCaliberMm(b) - getCaliberMm(a) || byName(a, b),
    'name': byName,
    'hp-desc': (a, b) => (b.common?.maxHitPoints || 0) - (a.common?.maxHitPoints || 0) || byName(a, b),
    'hp-asc': (a, b) => (a.common?.maxHitPoints || 0) - (b.common?.maxHitPoints || 0) || byName(a, b),
    'range-desc': (a, b) => getMaxRange(b) - getMaxRange(a) || byName(a, b),
    'range-asc': (a, b) => getMaxRange(a) - getMaxRange(b) || byName(a, b),
    'cost-desc': (a, b) => (b.common?.workToBuild || 0) - (a.common?.workToBuild || 0) || byName(a, b),
    'cost-asc': (a, b) => (a.common?.workToBuild || 0) - (b.common?.workToBuild || 0) || byName(a, b),
    'steel-desc': (a, b) => (b.common?.steelCost || 0) - (a.common?.steelCost || 0) || byName(a, b),
    'steel-asc': (a, b) => (a.common?.steelCost || 0) - (b.common?.steelCost || 0) || byName(a, b),
};

function parseNum(v) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

export function getFilterState() {
    return state;
}

export function setCategory(cat) {
    state.category = cat || 'all';
}

export function getCategory() {
    return state.category;
}

export function setSearchQuery(q) {
    state.searchQuery = (q || '').trim().toLowerCase();
}

export function getSearchQuery() {
    return state.searchQuery;
}

export function setSort(sortKey) {
    state.sort = SORTERS[sortKey] ? sortKey : DEFAULT_SORT;
}

export function getSort() {
    return state.sort;
}

export function setSetFilter(key, values) {
    state[key] = new Set((values || []).filter(Boolean));
}

export function toggleSetFilter(key, value) {
    if (state[key].has(value)) state[key].delete(value);
    else state[key].add(value);
    return state[key].has(value);
}

export function setNumericFilter(key, rawValue) {
    state[key] = parseNum(rawValue);
}

export function resetNonCategoryFilters() {
    state.fireModes.clear();
    state.operations.clear();
    state.powerStates.clear();
    state.features.clear();
    state.calMin = null;
    state.calMax = null;
    state.pwrMin = null;
    state.pwrMax = null;
    state.steelMin = null;
    state.steelMax = null;
    state.workMax = null;
    state.rangeMin = null;
}

export function resetAllFilters() {
    state.category = 'all';
    state.searchQuery = '';
    resetNonCategoryFilters();
}

/** Count of non-category drawer filters currently active (shown on the Filter button badge). */
export function drawerFilterCount() {
    let n = state.fireModes.size + state.operations.size + state.powerStates.size + state.features.size;
    if (state.calMin !== null || state.calMax !== null) n++;
    if (state.pwrMin !== null || state.pwrMax !== null) n++;
    if (state.steelMin !== null || state.steelMax !== null) n++;
    if (state.workMax !== null) n++;
    if (state.rangeMin !== null) n++;
    return n;
}

/** Total count of all active filters including search and category tab. */
export function totalActiveFilterCount() {
    return drawerFilterCount() + (state.category !== 'all' ? 1 : 0) + (state.searchQuery ? 1 : 0);
}

/** Produce structured chip descriptors for all active non-category filters (for quick removal). */
export function getActiveFilterChips() {
    const chips = [];
    const modeLabels = { direct: 'Direct Only', indirect: 'Indirect Only', dual: 'Dual Mode' };
    for (const m of state.fireModes) chips.push({ label: modeLabels[m] || m, remove: () => state.fireModes.delete(m) });

    const opLabels = { manned: 'Manned', auto: 'Unmanned' };
    for (const o of state.operations) chips.push({ label: opLabels[o] || o, remove: () => state.operations.delete(o) });

    const pwrLabels = { unpowered: 'Unpowered', powered: 'Powered' };
    for (const p of state.powerStates) chips.push({ label: pwrLabels[p] || p, remove: () => state.powerStates.delete(p) });

    if (state.calMin !== null || state.calMax !== null) {
        chips.push({
            label: `Cal ${state.calMin ?? 0}–${state.calMax ?? '∞'}mm`,
            remove: () => { state.calMin = null; state.calMax = null; },
        });
    }
    if (state.pwrMin !== null || state.pwrMax !== null) {
        chips.push({
            label: `Pwr ${state.pwrMin ?? 0}–${state.pwrMax ?? '∞'}W`,
            remove: () => { state.pwrMin = null; state.pwrMax = null; },
        });
    }
    if (state.steelMin !== null || state.steelMax !== null) {
        chips.push({
            label: `Steel ${state.steelMin ?? 0}–${state.steelMax ?? '∞'}`,
            remove: () => { state.steelMin = null; state.steelMax = null; },
        });
    }
    if (state.workMax !== null) {
        chips.push({ label: `Work ≤${state.workMax.toLocaleString()}`, remove: () => { state.workMax = null; } });
    }
    if (state.rangeMin !== null) {
        chips.push({ label: `Range ≥${state.rangeMin}c`, remove: () => { state.rangeMin = null; } });
    }
    for (const f of state.features) {
        chips.push({ label: f, remove: () => state.features.delete(f) });
    }
    return chips;
}

/** Match turret against all non-category filters (used both for results and live category tab counts). */
export function matchesNonCategoryFilters(turret) {
    if (state.fireModes.size > 0) {
        if (!state.fireModes.has(getTurretFireModeKey(turret))) return false;
    }

    if (state.operations.size > 0) {
        const opKey = turret.specialized?.operation?.isAuto ? 'auto' : 'manned';
        if (!state.operations.has(opKey)) return false;
    }

    const power = turret.common?.basePowerConsumption || 0;
    if (state.powerStates.size > 0) {
        const pKey = power > 0 ? 'powered' : 'unpowered';
        if (!state.powerStates.has(pKey)) return false;
    }

    const cal = getCaliberMm(turret);
    if (state.calMin !== null && cal < state.calMin) return false;
    if (state.calMax !== null && cal > state.calMax) return false;

    if (state.pwrMin !== null && power < state.pwrMin) return false;
    if (state.pwrMax !== null && power > state.pwrMax) return false;

    const steel = turret.common?.steelCost || 0;
    if (state.steelMin !== null && steel < state.steelMin) return false;
    if (state.steelMax !== null && steel > state.steelMax) return false;

    const work = turret.common?.workToBuild || 0;
    if (state.workMax !== null && work > state.workMax) return false;

    if (state.rangeMin !== null && getMaxRange(turret) < state.rangeMin) return false;

    if (state.features.size > 0) {
        const badges = turret.badges || [];
        for (const f of state.features) {
            if (!badges.includes(f)) return false;
        }
    }

    if (state.searchQuery) {
        const q = state.searchQuery;
        const hit =
            (turret.label || '').toLowerCase().includes(q) ||
            (turret.caliber || '').toLowerCase().includes(q) ||
            (turret.category || '').toLowerCase().includes(q) ||
            (turret.description || '').toLowerCase().includes(q) ||
            (turret.badges || []).some(b => b.toLowerCase().includes(q)) ||
            (turret.ammunition || []).some(a =>
                (a.label || '').toLowerCase().includes(q) ||
                (a.ammoClass || '').toLowerCase().includes(q)
            );
        if (!hit) return false;
    }

    return true;
}

/**
 * Filter turrets and return either:
 * - grouped array `[{ category, turrets }]` when category === 'all' (ordered by CATEGORY_ORDER, sorted within each group)
 * - single group `[{ category: state.category, turrets }]` when a specific category tab is active.
 */
export function filterAndGroupTurrets(allTurrets) {
    const sorter = SORTERS[state.sort] || SORTERS[DEFAULT_SORT];
    const baseFiltered = allTurrets.filter(matchesNonCategoryFilters);

    if (state.category === 'all') {
        const byCat = new Map();
        for (const cat of CATEGORY_ORDER) byCat.set(cat, []);
        for (const t of baseFiltered) {
            if (!byCat.has(t.category)) byCat.set(t.category, []);
            byCat.get(t.category).push(t);
        }
        const groups = [];
        for (const [category, list] of byCat.entries()) {
            if (list.length === 0) continue;
            list.sort(sorter);
            groups.push({ category, turrets: list });
        }
        return { grouped: true, groups, totalMatched: baseFiltered.length, baseFiltered };
    }

    const catList = baseFiltered.filter(t => t.category === state.category);
    catList.sort(sorter);
    return {
        grouped: false,
        groups: catList.length ? [{ category: state.category, turrets: catList }] : [],
        totalMatched: catList.length,
        baseFiltered,
    };
}

export function serializeToSearchParams() {
    const p = new URLSearchParams();
    if (state.category !== 'all') p.set('cat', state.category);
    if (state.searchQuery) p.set('q', state.searchQuery);
    if (state.sort !== DEFAULT_SORT) p.set('sort', state.sort);
    if (state.fireModes.size) p.set('mode', [...state.fireModes].join(','));
    if (state.operations.size) p.set('op', [...state.operations].join(','));
    if (state.powerStates.size) p.set('pwr', [...state.powerStates].join(','));
    if (state.features.size) p.set('feat', [...state.features].join('|'));
    if (state.calMin !== null) p.set('cmin', String(state.calMin));
    if (state.calMax !== null) p.set('cmax', String(state.calMax));
    if (state.pwrMin !== null) p.set('pmin', String(state.pwrMin));
    if (state.pwrMax !== null) p.set('pmax', String(state.pwrMax));
    if (state.steelMin !== null) p.set('smin', String(state.steelMin));
    if (state.steelMax !== null) p.set('smax', String(state.steelMax));
    if (state.workMax !== null) p.set('wmax', String(state.workMax));
    if (state.rangeMin !== null) p.set('rmin', String(state.rangeMin));
    return p;
}

export function hydrateFromSearchParams(searchStr) {
    const p = new URLSearchParams(searchStr);
    setCategory(p.get('cat') || 'all');
    setSearchQuery(p.get('q') || '');
    setSort(p.get('sort'));
    setSetFilter('fireModes', (p.get('mode') || '').split(','));
    setSetFilter('operations', (p.get('op') || '').split(','));
    setSetFilter('powerStates', (p.get('pwr') || '').split(','));
    setSetFilter('features', (p.get('feat') || '').split('|'));
    setNumericFilter('calMin', p.get('cmin'));
    setNumericFilter('calMax', p.get('cmax'));
    setNumericFilter('pwrMin', p.get('pmin'));
    setNumericFilter('pwrMax', p.get('pmax'));
    setNumericFilter('steelMin', p.get('smin'));
    setNumericFilter('steelMax', p.get('smax'));
    setNumericFilter('workMax', p.get('wmax'));
    setNumericFilter('rangeMin', p.get('rmin'));
}

export function getFilterIdentityKey() {
    return serializeToSearchParams().toString();
}
