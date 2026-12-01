/**
 * Manned <-> Unmanned turret variant mismatch analyzer and directional sync service.
 *
 * Side A is always the Manned turret (`Turret_<stem>`), Side B is always the
 * Unmanned counterpart (`Turret_U<stem>`).
 *
 * Directional selection rule per parameter row:
 *   checkA && !checkB  -> copy A (Manned) value to B (Unmanned)
 *  !checkA &&  checkB  -> copy B (Unmanned) value to A (Manned)
 *   both or neither    -> keep both A and B unchanged
 */

import {
  FIELDS, FIELD_BY_KEY, COMPONENT_TOGGLES, TOGGLE_BY_KEY, getPath, setPath,
} from '../xml/fieldMap.js';
import { sameValue, costsEqual } from './diffService.js';
import { listTurrets, getTurret, updateTurret } from './turretService.js';

/**
 * Identity, variant-exclusive routing, texture-path, and manned/unmanned-only
 * keys that must never be cross-copied between Manned and Unmanned defs.
 */
const EXCLUDED_KEYS = new Set([
  'label',
  'weaponDefName',
  'designatorDropdown',
  'researchPrerequisites',
  'designationCategory',
  'textures.building',
  'textures.icon',
  'textures.weapon',
  'barrel.graphic.texPath',
  'barrel.underGraphic.texPath',
  // Mode-swap targets point to each variant's own alternate def.
  'comps.hasModeSwap',
  'comps.swapAltDef',
  'comps.swapGizmoLabel',
  'comps.swapGizmoDesc',
  'comps.swapGizmoIcon',
  // Manned-only / Unmanned-only architecture markers & crew cabin fields.
  'comps.isManned',
  'hasInteractionCell',
  'interactionCellOffset',
  'comps.hasFcs',
  'comps.hasSuppressionImmunity',
  'comps.preventOperatorSuppression',
  'comps.enclosed.enabled',
  'comps.enclosed.bulletProtection',
  'comps.enclosed.explosiveProtection',
  'comps.enclosed.flameProtection',
  'comps.enclosed.meleeProtection',
  'comps.enclosed.temperatureProtection',
  'comps.enclosed.generalProtection',
  'comps.enclosed.hidePawnGraphics',
  'comps.enclosed.centerPawnPosition',
  'comps.enclosed.seatOffset',
  'comps.enclosed.shieldArc',
  'comps.enclosed.shieldHeight',
  'comps.enclosed.shieldArmor',
]);

/**
 * Parameters that intentionally differ between Manned and Unmanned variants
 * (economy, durability, electrical draw, FCS/optics accuracy, autoloader mag).
 * Hidden by default so the analyzer focuses on parameters that should match,
 * and surfaced when `includeBalance` is enabled.
 */
const BALANCE_KEYS = new Set([
  'stats.maxHitPoints',
  'stats.workToBuild',
  'stats.constructionSkill',
  'stats.aimingAccuracy',
  'stats.shootingAccuracyTurret',
  'comps.isPowered',
  'comps.powerWatts',
  'comps.powerCompClass',
  'ballistics.warmupTime',
  'ballistics.sightsEfficiency',
  'ballistics.swayFactor',
  'gun.nightVisionEfficiency',
  'lightPenalty.enabled',
  'lightPenalty.pitchDarkGlowThreshold',
  'lightPenalty.litPenaltyMultiplier',
  'lightPenalty.darkPenaltyMultiplier',
  'ammo.magazineSize',
  'ammo.reloadTime',
  'cookOff.maxExplosiveRadius',
  'cookOff.maxDamage',
  'costs',
]);

export const GROUP_META = [
  { id: 'footprint', label: 'Footprint, Base Scale & Placement', tone: 'blue' },
  { id: 'barrel', label: 'Barrel Rig, Recoil & Firing Flash', tone: 'butter' },
  { id: 'smoker', label: 'Smoke & Shockwave Simulation', tone: 'peach' },
  { id: 'mount', label: 'Mount Mechanics, Traverse & Cook-off', tone: 'mint' },
  { id: 'weapon', label: 'Weapon Def, Ballistics & Comps', tone: 'lilac' },
  { id: 'balance', label: 'Variant Balance, Cost & FCS (Intentional)', tone: 'slate' },
];

function groupForKey(key, tier) {
  if (tier === 'balance') return 'balance';
  if (
    key === 'size' || key === 'fillPercent' || key === 'terrainAffordanceNeeded'
    || key === 'passability' || key === 'pathCost' || key === 'placeWorkers'
    || key.startsWith('graphics.') || key.startsWith('building.')
    || key === 'stats.topDrawSize' || key === 'stats.mass' || key === 'stats.bulk'
    || key === 'stats.flammability' || key === 'stats.beauty'
  ) {
    return 'footprint';
  }
  if (key === 'comps.hasTurretBarrel' || key.startsWith('barrel.')) {
    return 'barrel';
  }
  if (key.startsWith('smoker.')) {
    return 'smoker';
  }
  if (
    key === 'stats.cooldownTime'
    || key.startsWith('comps.accuracy.') || key.startsWith('viewTransfer.')
    || key.startsWith('tracking.') || key.startsWith('nonSnap.')
    || key.startsWith('spray.') || key === 'comps.hasSprayDiscipline'
    || key === 'comps.hasPreserveAmmo' || key === 'comps.hasFireArc'
    || key.startsWith('comps.fireArc.') || key.startsWith('tracer.')
    || key.startsWith('cookOff.')
  ) {
    return 'mount';
  }
  return 'weapon';
}

function tierForKey(key, mode) {
  if (BALANCE_KEYS.has(key)) return 'balance';
  // Direct-fire maxRange is frequently boosted by unmanned FCS optics, whereas
  // indirect mortar maxRange is fixed by propellant charges and must match.
  if (key === 'ballistics.maxRange' && mode !== 'indirect') return 'balance';
  return 'shared';
}

/**
 * Given a defName (either `Turret_<stem>` or `Turret_U<stem>`), compute the
 * counterpart defName candidate.
 */
export function counterpartDefName(defName) {
  if (!defName || !defName.startsWith('Turret_')) return null;
  const rest = defName.slice('Turret_'.length);
  if (/^U[0-9A-Za-z]/.test(rest)) {
    return `Turret_${rest.slice(1)}`;
  }
  return `Turret_U${rest}`;
}

export function isUnmannedDefName(defName) {
  return Boolean(defName && /^Turret_U[0-9A-Za-z]/.test(defName));
}

/**
 * Resolve the `{ manned, unmanned }` pair for any turret defName (manned or unmanned).
 * Returns null if the turret does not have an unmanned/manned counterpart.
 */
export function resolveVariantPairFromList(turrets, defName) {
  const byDef = new Map(turrets.map((t) => [t.defName, t]));
  const target = byDef.get(defName);
  if (!target) return null;

  let manned = null;
  let unmanned = null;

  if (isUnmannedDefName(target.defName)) {
    unmanned = target;
    const mName = counterpartDefName(target.defName);
    manned = mName ? byDef.get(mName) || null : null;
  } else {
    manned = target;
    const uName = counterpartDefName(target.defName);
    unmanned = uName ? byDef.get(uName) || null : null;
  }

  if (!manned || !unmanned) return null;

  // Check if a dual-mode sibling (Direct <-> Indirect) also has a variant pair.
  let directPairDef = manned.mode === 'direct' ? manned.defName : '';
  let indirectPairDef = manned.mode === 'indirect' ? manned.defName : '';
  if (manned.linkedModeDef && byDef.has(manned.linkedModeDef)) {
    const altManned = byDef.get(manned.linkedModeDef);
    const altUnmannedName = counterpartDefName(altManned.defName);
    if (altUnmannedName && byDef.has(altUnmannedName)) {
      if (altManned.mode === 'indirect') indirectPairDef = altManned.defName;
      else directPairDef = altManned.defName;
    }
  }

  return {
    manned,
    unmanned,
    mode: manned.mode,
    directPairDef: directPairDef || null,
    indirectPairDef: indirectPairDef || null,
  };
}

/** Walk `field.gate` ancestors and return the ordered list of gate keys (outermost first). */
export function gateChainFor(key) {
  const chain = [];
  let cur = FIELD_BY_KEY.get(key);
  const seen = new Set();
  while (cur?.gate && !seen.has(cur.gate)) {
    seen.add(cur.gate);
    chain.unshift(cur.gate);
    cur = FIELD_BY_KEY.get(cur.gate);
  }
  return chain;
}

export function isGateOpen(turret, key) {
  for (const gateKey of gateChainFor(key)) {
    if (!Boolean(getPath(turret, gateKey))) return false;
  }
  return true;
}

function buildDescriptorCatalogue(mode) {
  const descriptors = [];

  for (const toggle of COMPONENT_TOGGLES) {
    if (EXCLUDED_KEYS.has(toggle.key)) continue;
    const tier = tierForKey(toggle.key, mode);
    descriptors.push({
      key: toggle.key,
      label: `${toggle.label} (Enabled)`,
      type: 'bool',
      doc: toggle.doc || 'building',
      gate: null,
      isToggle: true,
      cls: toggle.cls,
      xmlPath: `${toggle.container} > li[Class*=${toggle.cls}]`,
      tier,
      group: groupForKey(toggle.key, tier),
    });
  }

  for (const field of FIELDS) {
    if (EXCLUDED_KEYS.has(field.key)) continue;
    const tier = tierForKey(field.key, mode);
    descriptors.push({
      key: field.key,
      label: field.label,
      type: field.type,
      doc: field.doc || 'building',
      gate: field.gate || null,
      isToggle: false,
      xmlPath: field.attr ? `@${field.attr}` : field.path.map((s) => (s.cls ? `li[${s.cls}]` : s.tag)).join(' > '),
      tier,
      group: groupForKey(field.key, tier),
    });
  }

  descriptors.push({
    key: 'costs',
    label: 'Resource Cost List',
    type: 'costList',
    doc: 'building',
    gate: null,
    isToggle: false,
    xmlPath: 'costList',
    tier: 'balance',
    group: 'balance',
  });

  return descriptors;
}

/**
 * Analyze every parameter between Manned (A) and Unmanned (B).
 */
export function analyzePairRecords(manned, unmanned, {
  includeBalance = false,
  includeMatching = false,
} = {}) {
  const mode = manned.mode;
  const descriptors = buildDescriptorCatalogue(mode);

  const items = [];
  let sharedMismatchCount = 0;
  let sharedMatchCount = 0;
  let balanceMismatchCount = 0;

  for (const desc of descriptors) {
    const gateOpenA = isGateOpen(manned, desc.key);
    const gateOpenB = isGateOpen(unmanned, desc.key);

    // Skip sub-fields when the parent comp/block is disabled on BOTH turrets.
    if (!gateOpenA && !gateOpenB) continue;

    let valueA;
    let valueB;
    let same;

    if (desc.key === 'costs') {
      valueA = manned.costs || [];
      valueB = unmanned.costs || [];
      same = costsEqual(valueA, valueB);
    } else if (desc.isToggle) {
      valueA = Boolean(getPath(manned, desc.key));
      valueB = Boolean(getPath(unmanned, desc.key));
      same = valueA === valueB;
    } else {
      valueA = gateOpenA ? getPath(manned, desc.key) : null;
      valueB = gateOpenB ? getPath(unmanned, desc.key) : null;
      if (gateOpenA !== gateOpenB) {
        // When one side's parent comp is disabled, only surface child fields
        // that actually carry a configured value on the enabled side.
        const activeVal = gateOpenA ? valueA : valueB;
        const isBlank = activeVal === null || activeVal === undefined || activeVal === '' || activeVal === false;
        if (isBlank) continue;
        same = false;
      } else {
        same = sameValue(valueA, valueB, desc.type);
      }
    }

    if (desc.tier === 'shared') {
      if (same) sharedMatchCount++;
      else sharedMismatchCount++;
    } else if (!same) {
      balanceMismatchCount++;
    }

    if (desc.tier === 'balance' && !includeBalance) continue;
    if (same && !includeMatching) continue;

    items.push({
      ...desc,
      valueA,
      valueB,
      gateOpenA,
      gateOpenB,
      same,
    });
  }

  const groups = GROUP_META
    .map((g) => ({
      ...g,
      items: items.filter((item) => item.group === g.id),
    }))
    .filter((g) => g.items.length > 0);

  return {
    mode,
    summary: {
      sharedMismatchCount,
      sharedMatchCount,
      balanceMismatchCount,
      shownCount: items.length,
    },
    groups,
    items,
  };
}

/**
 * List all Manned <-> Unmanned pairs in the database with mismatch summaries.
 */
export function listVariantPairs(db) {
  const turrets = listTurrets(db);
  const pairs = [];
  for (const t of turrets) {
    if (isUnmannedDefName(t.defName)) continue;
    const pair = resolveVariantPairFromList(turrets, t.defName);
    if (!pair) continue;
    const analysis = analyzePairRecords(pair.manned, pair.unmanned);
    pairs.push({
      mannedDefName: pair.manned.defName,
      mannedLabel: pair.manned.label,
      mannedCategory: pair.manned.category,
      mannedModified: Boolean(pair.manned.modified),
      unmannedDefName: pair.unmanned.defName,
      unmannedLabel: pair.unmanned.label,
      unmannedModified: Boolean(pair.unmanned.modified),
      mode: pair.mode,
      directPairDef: pair.directPairDef,
      indirectPairDef: pair.indirectPairDef,
      sharedMismatchCount: analysis.summary.sharedMismatchCount,
      sharedMatchCount: analysis.summary.sharedMatchCount,
      balanceMismatchCount: analysis.summary.balanceMismatchCount,
    });
  }
  return pairs;
}

/**
 * Analyze the Manned <-> Unmanned pair for `defName` (accepts either side's defName).
 */
export function analyzeVariantForDef(db, defName, options = {}) {
  const turrets = listTurrets(db);
  const pair = resolveVariantPairFromList(turrets, defName);
  if (!pair) return null;

  const report = analyzePairRecords(pair.manned, pair.unmanned, options);
  return {
    manned: {
      defName: pair.manned.defName,
      label: pair.manned.label,
      category: pair.manned.category,
      filePath: pair.manned.filePath,
      weaponDefName: pair.manned.weaponDefName,
      modified: Boolean(pair.manned.modified),
    },
    unmanned: {
      defName: pair.unmanned.defName,
      label: pair.unmanned.label,
      category: pair.unmanned.category,
      filePath: pair.unmanned.filePath,
      weaponDefName: pair.unmanned.weaponDefName,
      modified: Boolean(pair.unmanned.modified),
    },
    directPairDef: pair.directPairDef,
    indirectPairDef: pair.indirectPairDef,
    ...report,
  };
}

/**
 * Build partial patches for Side A (Manned) and Side B (Unmanned) from user
 * checkbox selections.
 *
 * Truth table per selection `{ key, checkA, checkB }`:
 *   checkA && !checkB  -> copy A value into B
 *  !checkA &&  checkB  -> copy B value into A
 *   both or neither    -> leave both unchanged
 */
export function computeVariantSyncPatches(manned, unmanned, selections = []) {
  const patchA = {};
  const patchB = {};
  const appliedToA = [];
  const appliedToB = [];
  const unchanged = [];

  // Map explicit toggle decisions so auto-gate opening never contradicts an explicit toggle=false.
  const explicitForA = new Map();
  const explicitForB = new Map();

  for (const sel of selections) {
    if (!sel || typeof sel.key !== 'string') continue;
    const key = sel.key;
    if (EXCLUDED_KEYS.has(key)) continue;

    const a = Boolean(sel.checkA);
    const b = Boolean(sel.checkB);

    if ((a && b) || (!a && !b)) {
      unchanged.push(key);
      continue;
    }

    if (a && !b) explicitForB.set(key, true);
    if (!a && b) explicitForA.set(key, true);
  }

  const copyKey = (key, source, target, targetPatch, explicitTargetMap, recordList) => {
    if (key === 'costs') {
      const nextCosts = (source.costs || []).map((c) => ({ thingDef: c.thingDef, count: c.count }));
      targetPatch.costs = nextCosts;
      recordList.push({ key, from: target.costs || [], to: nextCosts });
      return;
    }

    if (TOGGLE_BY_KEY.has(key)) {
      const to = Boolean(getPath(source, key));
      const from = Boolean(getPath(target, key));
      setPath(targetPatch, key, to);
      recordList.push({ key, from, to });
      return;
    }

    const field = FIELD_BY_KEY.get(key);
    if (!field) return;

    const sourceOpen = isGateOpen(source, key);
    const to = sourceOpen ? getPath(source, key) : null;
    const from = isGateOpen(target, key) ? getPath(target, key) : null;
    setPath(targetPatch, key, to);

    // If copying an active value onto a side whose parent comp/sub-block was
    // disabled, open its gate chain unless the user explicitly copied false to that gate.
    const hasValue = to !== null && to !== undefined && to !== '';
    if (sourceOpen && hasValue) {
      for (const gateKey of gateChainFor(key)) {
        if (!Boolean(getPath(target, gateKey)) && !explicitTargetMap.has(gateKey)) {
          setPath(targetPatch, gateKey, true);
        }
      }
    }

    recordList.push({ key, from, to });
  };

  for (const sel of selections) {
    if (!sel || typeof sel.key !== 'string') continue;
    const { key } = sel;
    if (EXCLUDED_KEYS.has(key)) continue;

    const a = Boolean(sel.checkA);
    const b = Boolean(sel.checkB);
    if ((a && b) || (!a && !b)) continue;

    if (a && !b) {
      copyKey(key, manned, unmanned, patchB, explicitForB, appliedToB);
    } else if (!a && b) {
      copyKey(key, unmanned, manned, patchA, explicitForA, appliedToA);
    }
  }

  return { patchA, patchB, appliedToA, appliedToB, unchanged };
}

/**
 * Apply directional checkbox selections in a single database transaction.
 */
export function applyVariantSync(db, { defName, selections = [] }) {
  const turrets = listTurrets(db);
  const pair = resolveVariantPairFromList(turrets, defName);
  if (!pair) return null;

  const { patchA, patchB, appliedToA, appliedToB, unchanged } = computeVariantSyncPatches(
    pair.manned,
    pair.unmanned,
    selections,
  );

  let updatedManned = getTurret(db, pair.manned.defName);
  let updatedUnmanned = getTurret(db, pair.unmanned.defName);

  db.transaction(() => {
    if (Object.keys(patchA).length > 0) {
      updatedManned = updateTurret(db, pair.manned.defName, patchA);
    }
    if (Object.keys(patchB).length > 0) {
      updatedUnmanned = updateTurret(db, pair.unmanned.defName, patchB);
    }
  })();

  return {
    ok: true,
    manned: updatedManned,
    unmanned: updatedUnmanned,
    appliedToA,
    appliedToB,
    unchangedCount: unchanged.length,
  };
}
