/* ==========================================================================
   AMC-CE Web Wiki - Detail Modal View Renderer Component
   ========================================================================== */

import { getThumbnailHtml, escapeHtml } from './dataLoader.js';
import { renderAmmoTab } from './ammoView.js';
import { FEATURE_TIPS, STAT_TIPS } from './tooltip.js';

const FOCUSABLE_SELECTOR = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

let currentTurret = null;
let currentMode = 'direct';
let lastFocusedElement = null;

export function openDetailModal(turret) {
    if (!isModalOpen()) {
        lastFocusedElement = document.activeElement;
    }
    currentTurret = turret;
    currentMode = turret.modes.direct ? 'direct' : 'indirect';

    const modal = document.getElementById('detail-modal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    lockBackgroundScroll();

    document.getElementById('modal-title').textContent = turret.label;
    document.getElementById('modal-category-badge').textContent = turret.category.toUpperCase();
    document.getElementById('modal-caliber').textContent = turret.caliber;

    const opEl = document.getElementById('modal-op-badge');
    const isAuto = turret.specialized?.operation?.isAuto;
    opEl.textContent = isAuto ? 'UNMANNED' : 'MANNED';

    // Compact badge strip in modal header with tooltips
    const badgesEl = document.getElementById('modal-badges-row');
    badgesEl.innerHTML = (turret.badges || []).map(b => {
        const tip = FEATURE_TIPS[b] || b;
        return `<span class="sys-tag" data-tip="${escapeHtml(tip)}">${escapeHtml(b)}</span>`;
    }).join('');

    renderModalThumbnail();
    setupModeSwitcher(turret);
    document.getElementById('ammo-count-badge').textContent = turret.ammunition ? turret.ammunition.length : 0;

    renderAllTabs();
    setActiveTab('tab-overview');

    document.addEventListener('keydown', trapFocus, true);
    modal.querySelector('.modal-body').scrollTop = 0;
    setTimeout(() => {
        if (isModalOpen()) modal.querySelector('.modal-dialog').focus();
    }, 0);
}

function renderModalThumbnail() {
    if (!currentTurret) return;
    const imgUrl = (currentMode === 'indirect' && currentTurret.indirectImageUrl)
        ? currentTurret.indirectImageUrl
        : currentTurret.imageUrl;
    const thumbContainer = document.getElementById('modal-thumb-container');
    thumbContainer.innerHTML = getThumbnailHtml(imgUrl, currentTurret.caliber, currentTurret.label, 'modal-full-thumb');
}

export function isModalOpen() {
    return document.getElementById('detail-modal').classList.contains('open');
}

export function closeDetailModal() {
    const modal = document.getElementById('detail-modal');
    if (!modal.classList.contains('open')) return;

    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    currentTurret = null;

    document.removeEventListener('keydown', trapFocus, true);
    unlockBackgroundScroll();

    if (lastFocusedElement && document.contains(lastFocusedElement)) {
        lastFocusedElement.focus();
    }
    lastFocusedElement = null;
}

function lockBackgroundScroll() {
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.setProperty('--scrollbar-gap', `${gap}px`);
    document.body.classList.add('modal-open');
}

function unlockBackgroundScroll() {
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('--scrollbar-gap');
}

function trapFocus(e) {
    if (e.key !== 'Tab') return;
    const dialog = document.querySelector('#detail-modal .modal-dialog');
    const items = [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)]
        .filter(el => el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    if (items.length === 0) return;

    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
}

function setupModeSwitcher(turret) {
    const container = document.getElementById('mode-switch-container');
    const directBtn = document.getElementById('mode-btn-direct');
    const indirectBtn = document.getElementById('mode-btn-indirect');

    if (turret.modes.direct && turret.modes.indirect) {
        container.style.display = 'flex';
        directBtn.classList.toggle('active', currentMode === 'direct');
        indirectBtn.classList.toggle('active', currentMode === 'indirect');
        directBtn.onclick = () => switchMode('direct');
        indirectBtn.onclick = () => switchMode('indirect');
    } else {
        container.style.display = 'none';
    }
}

function switchMode(mode) {
    currentMode = mode;
    document.getElementById('mode-btn-direct').classList.toggle('active', currentMode === 'direct');
    document.getElementById('mode-btn-indirect').classList.toggle('active', currentMode === 'indirect');
    renderModalThumbnail();
    renderBallisticsTab();
}

export function setActiveTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const selected = btn.dataset.tab === tabId;
        btn.classList.toggle('active', selected);
        btn.setAttribute('aria-selected', String(selected));
        btn.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === tabId);
    });
}

function renderAllTabs() {
    renderOverviewTab();
    renderBallisticsTab();
    renderSpecializedTab();
    renderAmmoTab(currentTurret);
}

function row(label, val, tip = '') {
    const tipAttr = tip ? ` data-tip="${escapeHtml(tip)}"` : '';
    const lblClass = tip ? 'data-label has-tip' : 'data-label';
    return `<div class="data-row"><span class="${lblClass}"${tipAttr}>${escapeHtml(label)}</span><span class="data-val">${val}</span></div>`;
}

/* --------------------------------------------------------------------------
   Tab 1: Overview & Construction Costs
   -------------------------------------------------------------------------- */
function renderOverviewTab() {
    const container = document.getElementById('tab-overview');
    const t = currentTurret;
    const c = t.common || {};
    const op = t.specialized?.operation || {};

    const costsHtml = Object.entries(c.costList || {}).map(([item, count]) => `
        <div class="cost-chip">
            <span class="cost-chip-item">${escapeHtml(item)}</span>
            <span class="cost-chip-count">&times;${count}</span>
        </div>
    `).join('');

    const researchHtml = (c.researchPrerequisites || []).map(r =>
        `<span class="sys-tag">${escapeHtml(r)}</span>`
    ).join('') || '<span class="data-val">None</span>';

    container.innerHTML = `
        ${t.description ? `<div class="desc-strip">${escapeHtml(t.description)}</div>` : ''}

        <div class="detail-grid">
            <div class="detail-panel">
                <div class="detail-panel-title">STRUCTURE &amp; FOOTPRINT</div>
                ${row('Max HP', `${c.maxHitPoints} HP`, STAT_TIPS.HP)}
                ${row('Work to Build', `${(c.workToBuild || 0).toLocaleString()} ticks`, STAT_TIPS.WORK)}
                ${row('Mass / Bulk', `${c.mass} kg / ${c.bulk}`)}
                ${row('Footprint', `${c.size[0]} &times; ${c.size[1]} cells`, STAT_TIPS.SIZE)}
                ${row('Power Draw', c.basePowerConsumption > 0 ? `${c.basePowerConsumption} W` : 'Unpowered', STAT_TIPS.PWR)}
                ${row('Flammability', `${Math.round((c.flammability ?? 0.7) * 100)}%`)}
                ${row('Construction Skill', c.constructionSkillPrerequisite > 0 ? `Lv ${c.constructionSkillPrerequisite}` : 'None')}
                ${row('Terrain', escapeHtml(c.terrainAffordanceNeeded || 'Heavy'))}
                ${op.isAuto ? row('EMP / Breakdown', `${op.empVulnerable ? 'EMP Stunnable' : 'EMP Immune'} / ${op.breakdownable ? 'Yes' : 'No'}`, STAT_TIPS.EMP) : ''}
            </div>

            <div class="detail-panel">
                <div class="detail-panel-title">RESEARCH &amp; MATERIALS</div>
                <div class="sub-block">
                    <div class="sub-label">RESEARCH PREREQUISITES</div>
                    <div class="chip-wrap">${researchHtml}</div>
                </div>
                <div class="sub-block">
                    <div class="sub-label">COST LIST</div>
                    <div class="cost-chips">${costsHtml || '<span class="data-val">None</span>'}</div>
                </div>
                <div class="sub-block">
                    <div class="sub-label">DEF IDENTIFIER</div>
                    <div class="mono-code">${escapeHtml(t.defName)}</div>
                </div>
            </div>
        </div>
    `;
}

/* --------------------------------------------------------------------------
   Tab 2: Ballistics & Optics
   -------------------------------------------------------------------------- */
function renderBallisticsTab() {
    const container = document.getElementById('tab-ballistics');
    const t = currentTurret;
    const modeData = t.modes[currentMode];
    const spec = t.specialized || {};

    if (!modeData) {
        container.innerHTML = `<div class="empty-state"><h3>NO DATA</h3><p>Unavailable for ${escapeHtml(currentMode)} mode.</p></div>`;
        return;
    }

    const verb = modeData.verb || {};
    const rangeStr = verb.minRange ? `${verb.minRange} &ndash; ${verb.range} cells` : `${verb.range || 0} cells`;
    const rpmStr = verb.calculatedRPM ? `${verb.calculatedRPM} RPM` : '&mdash;';
    const chargesStr = (modeData.chargeSpeeds || []).length ? modeData.chargeSpeeds.join(', ') : 'Fixed';

    container.innerHTML = `
        <div class="detail-grid">
            <div class="detail-panel">
                <div class="detail-panel-title">FIRE CONTROL (${currentMode.toUpperCase()})</div>
                ${row('Range', rangeStr)}
                ${row('Warmup', `${verb.warmupTime || 0} s`)}
                ${row('Turret Cooldown', `${modeData.turretCooldown || 0} s`, STAT_TIPS.CD)}
                ${row('Magazine / Reload', `${modeData.magazineSize || 0} rds / ${modeData.reloadTime || 0} s`, `${STAT_TIPS.MAG} ${STAT_TIPS.RLD}`)}
                ${row('Burst Count', `${verb.burstShotCount || 1} shots`)}
                ${row('Shot Interval', `${verb.ticksBetweenBurstShots || 0} ticks (${((verb.ticksBetweenBurstShots || 0) / 60).toFixed(2)} s)`)}
                ${row('Cyclic RoF', rpmStr)}
                ${row('Propellant Charges', escapeHtml(chargesStr))}
            </div>

            <div class="detail-panel">
                <div class="detail-panel-title">ACCURACY &amp; OPTICS</div>
                ${row('Sights Efficiency', `${Math.round((modeData.sightsEfficiency || 1) * 100)}%`, STAT_TIPS.SIGHTS)}
                ${row('Shot Spread', `${modeData.shotSpread}`, STAT_TIPS.SPREAD)}
                ${row('Sway Factor', `${modeData.swayFactor}`, STAT_TIPS.SWAY)}
                ${row('Recoil Amount', `${verb.recoilAmount || 0}`)}
                ${row('Circular Error', `${verb.circularError || 0}`, STAT_TIPS.CE)}
                ${row('Indirect Penalty', `${verb.indirectFirePenalty || 0}`)}
                ${row('Line of Sight', verb.requireLineOfSight ? 'Required' : 'No (Indirect)')}
                ${spec.nightVision ? row('Night Vision', `${spec.nightVision}%`, FEATURE_TIPS['Night Vision']) : ''}
                ${spec.lightPenalty ? row('Low-Light Optics', `${spec.lightPenalty.litPenaltyMultiplier}x lit / ${spec.lightPenalty.darkPenaltyMultiplier}x dark (&lt;${spec.lightPenalty.pitchDarkGlowThreshold}%)`, FEATURE_TIPS['Low-Light Optics']) : ''}
                ${spec.accuracyOverride ? row('Accuracy Override', `-${spec.accuracyOverride.swayReduction}% sway / -${spec.accuracyOverride.recoilReduction}% rec / -${spec.accuracyOverride.spreadReduction}% spr`, FEATURE_TIPS['Stabilized Optics']) : ''}
            </div>
        </div>
    `;
}

/* --------------------------------------------------------------------------
   Tab 3: All XML Comps & ModExtensions (Compact Tables + Tooltips)
   -------------------------------------------------------------------------- */
function renderSpecializedTab() {
    const container = document.getElementById('tab-specialized');
    const spec = currentTurret.specialized || {};
    const panels = [];

    // 1. Crew Protection & Suppression
    if (spec.enclosed || spec.suppressionImmunity) {
        const enc = spec.enclosed;
        const rows = [];
        if (enc) {
            if (enc.isOpenTop) {
                rows.push(row('Mount Type', 'Open-Top Gun Shield', FEATURE_TIPS['Open-Top Shield']));
                rows.push(row('Shield Armor', `${enc.shieldArmor ?? 0} mm RHA`));
                rows.push(row('Shield Arc / Height', `${enc.shieldArc ?? 0}&deg; / ${enc.shieldHeight ?? 0} m`));
            } else {
                rows.push(row('Mount Type', 'Enclosed Armored Gunhouse', FEATURE_TIPS['Enclosed']));
            }
            if (enc.bulletProtection > 0) rows.push(row('Bullet / Explosive', `${enc.bulletProtection}% / ${enc.explosiveProtection}%`));
            if (enc.flameProtection > 0 || enc.meleeProtection > 0) rows.push(row('Flame / Melee', `${enc.flameProtection}% / ${enc.meleeProtection}%`));
            if (enc.temperatureProtection > 0) rows.push(row('Temperature', `${enc.temperatureProtection}%`));
        }
        if (spec.suppressionImmunity) {
            rows.push(row('Suppression Immunity', 'Active', FEATURE_TIPS['Suppression Immune']));
        }
        panels.push(makePanel('CREW PROTECTION', rows.join('')));
    }

    // 2. Ammo Cook-Off
    if (spec.cookOff) {
        const co = spec.cookOff;
        const rows = [
            row('Max Blast', `${co.maxDamage} dmg / ${co.maxExplosiveRadius}c radius`, FEATURE_TIPS['Ammo Cook-Off']),
            row('Penetration Window', `${co.minPenForCookOff}–${co.highPenForCookOff} mm RHA`),
            row('HP Trigger / Fire', `&le;${co.hitPointsPercentThreshold}% HP / ${co.chanceToStartFire}% ignite`),
            row('Base Ammo Rack', co.hasBaseAmmoRack ? 'Yes (-65% risk, +50% pen req)' : 'No (Turret Ready Rack)', STAT_TIPS.BASE_RACK),
            row('Destroys Turret', co.destroyTurretOnCookOff ? 'Yes' : 'No'),
        ];
        panels.push(makePanel('AMMO COOK-OFF RISK', rows.join('')));
    }

    // 3. Traverse, Mount Physics & Clamping
    if (spec.nonSnapRotation || spec.barrelPhysics || spec.recoilPhysics || spec.clamping || spec.fireArc) {
        const rows = [];
        if (spec.nonSnapRotation) {
            rows.push(row('Traverse Speed', `${spec.nonSnapRotation.turnSpeedDegreesPerSec}&deg;/s`, STAT_TIPS.TRAVERSE));
        }
        if (spec.barrelPhysics) {
            const bp = spec.barrelPhysics;
            if (bp.barrelHeight) rows.push(row('Barrel Pivot Height', `${bp.barrelHeight} m`, STAT_TIPS.BARREL_H));
            rows.push(row('Control Mode', escapeHtml(bp.controlMode), STAT_TIPS.CTRL_MODE));
            if (bp.actuatorStrength) rows.push(row('Actuator Strength', `${bp.actuatorStrength}`, STAT_TIPS.ACTUATOR));
            if (bp.turretHeadWeight) rows.push(row('Turret Head Weight', `${bp.turretHeadWeight}`, STAT_TIPS.HEAD_WT));
        }
        if (spec.recoilPhysics) {
            const rp = spec.recoilPhysics;
            rows.push(row('Recoil Settle / Vib', `${rp.baseSettleShots} shots / ${rp.steadyStateVibration}x steady`, 'Mounted recoil impulse physics (TurretRecoilExtension).'));
        }
        if (spec.clamping) {
            const cl = spec.clamping;
            rows.push(row('Clamping Tolerance', `&plusmn;${cl.maxRotationDeviation}&deg; rot / &plusmn;${cl.maxVerticalDeviation}&deg; elev`, FEATURE_TIPS['Turret Clamping']));
        }
        if (spec.fireArc) {
            rows.push(row('Fire Arc', `${spec.fireArc.spanMin}&deg; – ${spec.fireArc.spanMax}&deg; (&plusmn;${spec.fireArc.maxSpanDeviation}&deg;)`, FEATURE_TIPS['Fire Arc']));
        }
        panels.push(makePanel('MOUNT, TRAVERSE & CLAMPING', rows.join('')));
    }

    // 4. Targeting, FCS & Optics Systems
    if (spec.operation?.hasFcs || spec.ammoPreservation || spec.viewTransfer || spec.fireModes || spec.prioritizeClosest || spec.chargeBoost) {
        const rows = [];
        if (spec.operation?.hasFcs) rows.push(row('FCS Bay', 'Compatible', FEATURE_TIPS['FCS Compatible']));
        if (spec.ammoPreservation?.enableMidBurstTracking) rows.push(row('Mid-Burst Tracking', 'Enabled', FEATURE_TIPS['Mid-Burst Tracking']));
        if (spec.ammoPreservation?.preserveAmmo) rows.push(row('Preserve Ammo', 'Active', FEATURE_TIPS['Preserve Ammo']));
        if (spec.ammoPreservation?.sprayDiscipline) {
            rows.push(row('Spray Discipline', `${spec.ammoPreservation.shotsPerTarget || 10} shots / ${spec.ammoPreservation.cycleConeDegrees || 10}&deg; cone`, FEATURE_TIPS['Spray Discipline']));
        }
        if (spec.viewTransfer) {
            rows.push(row('Elevated LoS', `Origin: ${spec.viewTransfer.transferViewOrigin ? 'Turret' : 'Pawn'} / No Self-Occlude: ${spec.viewTransfer.ignoreSelfOcclusion ? 'Yes' : 'No'}`, FEATURE_TIPS['Elevated LoS']));
        }
        if (spec.prioritizeClosest) {
            rows.push(row('Target Priority', `Closest (${spec.prioritizeClosest.visionConeDegrees}&deg; cone, ${spec.prioritizeClosest.commitmentSeconds}s lock)`, 'CompProperties_TurretPrioritizeClosest reduces erratic target switching.'));
        }
        if (spec.fireModes) {
            rows.push(row('AI Fire Mode', `${escapeHtml(spec.fireModes.aiAimMode || 'Standard')}${spec.fireModes.aiUseBurstMode ? ' (Burst)' : ''}`));
        }
        if (spec.chargeBoost) {
            rows.push(row('Charge Boost', `+${spec.chargeBoost.chargeOffset} charge tier`, 'Forces higher artillery propellant charge for steeper arcs.'));
        }
        panels.push(makePanel('TARGETING & FIRE CONTROL', rows.join('')));
    }

    // 5. Special Ordnance: CIWS, Rotary, Multi-Barrel, Cross-Map Shelling, Smoke
    if (spec.ciws || spec.variableRpm || spec.multiBarrel || spec.shellingProps || spec.smoker) {
        const rows = [];
        if (spec.ciws) {
            rows.push(row('CIWS Interception', `${spec.ciws.interceptionRange}c (${(spec.ciws.targets || []).join(', ')})`, FEATURE_TIPS['CIWS']));
            rows.push(row('CIWS Burst', `${spec.ciws.burstCount} rds @ ${spec.ciws.ticksBetweenShots}t/shot`));
        }
        if (spec.variableRpm) {
            const vr = spec.variableRpm;
            if (vr.maxRPMs?.length) rows.push(row('Selectable RPM', `${vr.maxRPMs.join(' / ')} RPM`, FEATURE_TIPS['Variable RPM']));
            if (vr.selectableBurstCounts?.length) rows.push(row('Selectable Bursts', `${vr.selectableBurstCounts.join(' / ')} rds`, FEATURE_TIPS['Selectable Burst']));
            if (vr.spinningEnabled) rows.push(row('Rotary Cluster', `${vr.rotaryBarrels} barrels (spindown ${vr.spinDownTime}s)`));
        }
        if (spec.multiBarrel) {
            rows.push(row('Multi-Barrel', `${spec.multiBarrel.barrelAmount}&times; (${spec.multiBarrel.sequentialFiring ? 'Sequential' : 'Simultaneous'})`, FEATURE_TIPS['Multi-Barrel']));
        }
        if (spec.shellingProps) {
            rows.push(row('Cross-Map Shelling', `${spec.shellingProps.range} world tiles (${spec.shellingProps.tilesPerTick} t/tick)`, FEATURE_TIPS['Cross-Map Shelling']));
        }
        if (spec.smoker) {
            const fx = [
                spec.smoker.muzzle ? 'Muzzle' : null,
                spec.smoker.heat ? 'Heat' : null,
                spec.smoker.shockwave ? `Shockwave (${spec.smoker.shockwaveRadius}c)` : null,
            ].filter(Boolean).join(', ');
            rows.push(row('Smoke / Blast FX', fx));
        }
        panels.push(makePanel('WEAPON DRIVE & SPECIAL', rows.join('')));
    }

    container.innerHTML = panels.length
        ? `<div class="detail-grid">${panels.join('')}</div>`
        : `<div class="empty-state"><h3>STANDARD MOUNT</h3><p>No specialized components attached.</p></div>`;
}

function makePanel(title, bodyHtml) {
    return `
        <div class="detail-panel">
            <div class="detail-panel-title">${title}</div>
            ${bodyHtml}
        </div>
    `;
}
