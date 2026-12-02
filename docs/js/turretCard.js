/* ==========================================================================
   AMC-CE Web Wiki - Compact Turret Card Renderer (Right-Side North Thumbnail)
   ========================================================================== */

import { getThumbnailHtml, escapeHtml, formatCompactNum } from './dataLoader.js';
import { FEATURE_TIPS, STAT_TIPS } from './tooltip.js';

/**
 * Render a compact, monochrome, sharp-edged turret card with the AMC-layered
 * North-facing 50%-zoomed thumbnail docked on the right side.
 */
export function createTurretCard(turret, onSelectCard) {
    const card = document.createElement('article');
    card.className = 'turret-card';
    card.dataset.id = turret.id;
    card.id = `turret-card-${turret.id}`;

    const c = turret.common || {};
    const spec = turret.specialized || {};
    const op = spec.operation || {};
    const direct = turret.modes?.direct;
    const indirect = turret.modes?.indirect;
    const activeMode = direct || indirect || {};
    const verb = activeMode.verb || {};

    const safeLabel = escapeHtml(turret.label);

    // Operation & mode tags
    const opLabel = op.isAuto ? 'AUTO' : 'MANNED';
    const opTip = op.isAuto
        ? (op.hasFcs ? 'Unmanned automated mount (accepts FCS modules, EMP-stunnable).' : 'Unmanned automated mount.')
        : 'Manned mount requiring a colonist operator.';

    const modeTag = direct && indirect
        ? `<span class="micro-stamp inverted" data-tip="${escapeHtml(FEATURE_TIPS['Dual Mode'])}">DUAL</span>`
        : indirect
            ? `<span class="micro-stamp" data-tip="Indirect artillery fire mode only.">IND</span>`
            : '';

    // Range & cadence strip
    const rangeHtml = buildRangeStrip(direct, indirect, spec);

    // Protection concise value + tooltip
    const protInfo = getProtectionSummary(spec);

    // Compact 4x2 specs
    const hpStr = formatCompactNum(c.maxHitPoints || 0);
    const workStr = formatCompactNum(c.workToBuild || 0);
    const steelStr = c.steelCost ? formatCompactNum(c.steelCost) : '—';
    const powerStr = c.basePowerConsumption > 0 ? `${c.basePowerConsumption}W` : '0W';
    const magRldStr = activeMode.magazineSize
        ? `${activeMode.magazineSize}/${activeMode.reloadTime ?? 0}s`
        : '—';
    const cdStr = `${activeMode.turretCooldown ?? 0}s`;
    const sizeStr = Array.isArray(c.size) ? `${c.size[0]}×${c.size[1]}` : '3×3';

    // Compact shell list (top 3)
    const ammoHtml = buildCompactAmmoList(turret.ammunition);

    // Concise system tags with tooltips (no verbose text!)
    const sysTagsHtml = buildSystemTags(turret);

    // Right-side AMC-layered North-facing thumbnail (50% zoomed in via CSS)
    const thumbHtml = getThumbnailHtml(turret.imageUrl, turret.caliber, turret.label, 'thumb-north-zoom');

    card.innerHTML = `
        <div class="card-main">
            <header class="card-head">
                <div class="card-title-row">
                    <button type="button" class="card-title-btn" data-action="open-detail" title="${safeLabel}">
                        ${safeLabel}
                    </button>
                    <div class="card-head-stamps">
                        <span class="cal-stamp">${escapeHtml(turret.caliber)}</span>
                        ${modeTag}
                        <span class="micro-stamp" data-tip="${escapeHtml(opTip)}">${opLabel}</span>
                    </div>
                </div>
            </header>

            ${rangeHtml}

            <div class="card-kv-grid">
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.HP)}">
                    <span class="kv-k">HP</span><span class="kv-v">${hpStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.WORK)}">
                    <span class="kv-k">WORK</span><span class="kv-v">${workStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.STEEL)}">
                    <span class="kv-k">STEEL</span><span class="kv-v">${steelStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.PWR)}">
                    <span class="kv-k">PWR</span><span class="kv-v">${powerStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.MAG + ' / ' + STAT_TIPS.RLD)}">
                    <span class="kv-k">MAG/RLD</span><span class="kv-v">${magRldStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.CD)}">
                    <span class="kv-k">CD</span><span class="kv-v">${cdStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(STAT_TIPS.SIZE)}">
                    <span class="kv-k">SIZE</span><span class="kv-v">${sizeStr}</span>
                </div>
                <div class="kv-cell" data-tip="${escapeHtml(protInfo.tip)}">
                    <span class="kv-k">CREW</span><span class="kv-v">${escapeHtml(protInfo.val)}</span>
                </div>
            </div>

            ${ammoHtml}

            <div class="card-sys-row">
                <div class="sys-tags">${sysTagsHtml}</div>
                <span class="specs-cue" aria-hidden="true">SPECS &rarr;</span>
            </div>
        </div>

        <div class="card-thumb-col" data-tip="AMC-layered assembly facing North (50% zoom). Click card for full view.">
            <span class="compass-mark" aria-hidden="true">&blacktriangle; N</span>
            <div class="thumb-viewport">
                ${thumbHtml}
            </div>
        </div>
    `;

    // Whole-card click (ignoring text selection drags)
    let pointerOrigin = null;
    card.addEventListener('pointerdown', (e) => {
        pointerOrigin = { x: e.clientX, y: e.clientY };
    });

    card.addEventListener('click', (e) => {
        if (pointerOrigin && e.clientX !== 0) {
            const moved = Math.hypot(e.clientX - pointerOrigin.x, e.clientY - pointerOrigin.y);
            pointerOrigin = null;
            if (moved > 4) return;
        }
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && card.contains(selection.anchorNode)) {
            return;
        }
        onSelectCard(turret);
    });

    return card;
}

function buildRangeStrip(direct, indirect, spec) {
    const items = [];
    if (direct) {
        const v = direct.verb || {};
        const rng = v.minRange > 0 ? `${v.minRange}–${v.range}c` : `${v.range || 0}c`;
        items.push(`<span class="rng-seg" data-tip="Direct fire effective range in map cells."><b>DIR</b> ${rng}</span>`);
    }
    if (indirect) {
        const v = indirect.verb || {};
        const rng = v.minRange > 0 ? `${v.minRange}–${v.range}c` : `${v.range || 0}c`;
        items.push(`<span class="rng-seg" data-tip="Indirect high-arc artillery range in map cells."><b>IND</b> ${rng}</span>`);
    }

    // Burst / RPM
    const primaryVerb = (direct || indirect)?.verb || {};
    const varRpm = spec.variableRpm;
    if (varRpm?.maxRPMs?.length) {
        const maxR = Math.max(...varRpm.maxRPMs);
        items.push(`<span class="rng-seg" data-tip="${escapeHtml(FEATURE_TIPS['Variable RPM'])}"><b>RPM</b> ${varRpm.maxRPMs.join('/')}</span>`);
    } else if (primaryVerb.burstShotCount > 1) {
        const rpmStr = primaryVerb.calculatedRPM ? ` @${primaryVerb.calculatedRPM}` : '';
        items.push(`<span class="rng-seg" data-tip="Burst shot count and cyclic rate of fire (RPM)."><b>BST</b> ${primaryVerb.burstShotCount}&times;${rpmStr}</span>`);
    }

    // Traverse speed
    const turn = spec.nonSnapRotation?.turnSpeedDegreesPerSec;
    if (turn > 0) {
        items.push(`<span class="rng-seg" data-tip="${escapeHtml(STAT_TIPS.TRAVERSE)}"><b>TRV</b> ${turn}&deg;/s</span>`);
    }

    return `<div class="card-range-strip">${items.join('')}</div>`;
}

function getProtectionSummary(spec) {
    if (spec.operation?.isAuto) {
        return {
            val: spec.operation.hasFcs ? 'FCS' : 'AUTO',
            tip: spec.operation.hasFcs
                ? 'Unmanned turret with internal Fire Control System upgrade bay.'
                : 'Unmanned automated turret (no crew exposed).',
        };
    }
    const enc = spec.enclosed;
    if (!enc) {
        return { val: 'OPEN', tip: 'Unshielded open mount — operator has no turret armor cover.' };
    }
    if (enc.isOpenTop) {
        return {
            val: `${enc.shieldArmor || 0}mm`,
            tip: `Open-Top Gun Shield: ${enc.shieldArmor || 0}mm RHA across ${enc.shieldArc || 0}° arc (height ${enc.shieldHeight || 0}m).`,
        };
    }
    return {
        val: `${Math.round(enc.bulletProtection)}% ENC`,
        tip: `Enclosed Armor: ${enc.bulletProtection}% Bullet / ${enc.explosiveProtection}% Blast / ${enc.flameProtection}% Flame / ${enc.temperatureProtection}% Temp protection.`,
    };
}

function buildCompactAmmoList(ammunitions) {
    if (!ammunitions || ammunitions.length === 0) return '';

    const rows = ammunitions.slice(0, 3).map(ammo => {
        const p = ammo.projectile || {};
        const dmg = p.damageAmountBase || 0;
        const ap = p.armorPenetrationSharp ? `${p.armorPenetrationSharp}mm` : null;
        const rad = p.explosionRadius ? `R${p.explosionRadius}` : null;

        const flags = [];
        if (p.nuclear) flags.push(`<span class="ammo-flag" data-tip="${escapeHtml(FEATURE_TIPS['Nuclear'])}">NUK</span>`);
        if (p.airburst) flags.push(`<span class="ammo-flag" data-tip="Airburst (${escapeHtml(p.airburst.type || 'Flak')})">AB</span>`);
        if (p.guided) flags.push(`<span class="ammo-flag" data-tip="${escapeHtml(FEATURE_TIPS['Guided / VLS'])}">GLD</span>`);
        if (p.shellingProps) flags.push(`<span class="ammo-flag" data-tip="Cross-map shelling up to ${p.shellingProps.range} world tiles.">SHL</span>`);

        const shortName = shortenAmmoLabel(ammo.label, ammo.ammoClass);
        const metrics = [`${dmg} ${p.damageDef || ''}`.trim(), ap, rad].filter(Boolean).join(' · ');

        return `
            <div class="ammo-mini-row">
                <span class="ammo-mini-name" data-tip="${escapeHtml(ammo.label)} (${escapeHtml(ammo.ammoClass)})">${escapeHtml(shortName)}</span>
                <span class="ammo-mini-right">
                    ${flags.join('')}
                    <span class="ammo-mini-val">${escapeHtml(metrics)}</span>
                </span>
            </div>
        `;
    }).join('');

    const extra = ammunitions.length > 3
        ? `<div class="ammo-mini-more">+${ammunitions.length - 3} more shell types</div>`
        : '';

    return `<div class="card-ammo-mini">${rows}${extra}</div>`;
}

function shortenAmmoLabel(label, ammoClass) {
    if (!label) return ammoClass || 'Shell';
    // Strip redundant leading caliber like "155mm Howitzer shell (HE)" -> "HE" or clean concise name
    const paren = /\(([^)]+)\)\s*$/.exec(label);
    if (paren) return paren[1];
    return label.replace(/^\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?\s*(?:mm|cm)\w*\s*/i, '').trim() || label;
}

function buildSystemTags(turret) {
    const spec = turret.specialized || {};
    const tags = [];
    const add = (label, tip) => {
        tags.push(`<span class="sys-tag" data-tip="${escapeHtml(tip)}">${escapeHtml(label)}</span>`);
    };

    if (spec.ciws) {
        add(`CIWS ${spec.ciws.interceptionRange}c`, `CIWS intercepts ${(spec.ciws.targets || ['Projectiles']).join(' & ')} up to ${spec.ciws.interceptionRange} cells.`);
    }
    if (spec.shellingProps) {
        add(`SHELL ${spec.shellingProps.range}t`, `Cross-map shelling up to ${spec.shellingProps.range} world tiles (${spec.shellingProps.tilesPerTick} t/tick).`);
    }
    if (turret.badges?.includes('Nuclear')) {
        add('NUCLEAR', FEATURE_TIPS['Nuclear']);
    }
    if (turret.badges?.includes('Guided / VLS')) {
        add('GUIDED', FEATURE_TIPS['Guided / VLS']);
    }
    if (turret.badges?.includes('Airburst / Flak')) {
        add('AIRBURST', FEATURE_TIPS['Airburst / Flak']);
    }
    if (spec.operation?.hasFcs) {
        add('FCS', FEATURE_TIPS['FCS Compatible']);
    }
    if (spec.multiBarrel) {
        const seq = spec.multiBarrel.sequentialFiring ? 'alternating' : 'salvo';
        add(`${spec.multiBarrel.barrelAmount}× BRL`, `${spec.multiBarrel.barrelAmount} parallel barrels (${seq} fire).`);
    }
    if (spec.enclosed?.isOpenTop) {
        add(`SHD ${spec.enclosed.shieldArc || 0}°`, `Open-top gun shield: ${spec.enclosed.shieldArmor || 0}mm RHA, ${spec.enclosed.shieldArc || 0}° arc, ${spec.enclosed.shieldHeight || 0}m tall.`);
    }
    if (spec.suppressionImmunity) {
        add('NO-SUPP', FEATURE_TIPS['Suppression Immune']);
    }
    if (spec.cookOff) {
        const rack = spec.cookOff.hasBaseAmmoRack ? ' [Deep Base Rack: -65% risk]' : '';
        add('COOK-OFF', `Ammo cook-off risk at ≤${spec.cookOff.hitPointsPercentThreshold}% HP (≥${spec.cookOff.minPenForCookOff}mm pen): up to ${spec.cookOff.maxDamage} dmg / ${spec.cookOff.maxExplosiveRadius}c radius.${rack}`);
    }
    if (spec.accuracyOverride) {
        const a = spec.accuracyOverride;
        add('STAB', `Accuracy Override: -${a.swayReduction}% sway, -${a.recoilReduction}% recoil, -${a.spreadReduction}% spread.`);
    }
    if (spec.nightVision) {
        add(`NV ${spec.nightVision}%`, `Night Vision optics (${spec.nightVision}% darkness mitigation).`);
    }
    if (spec.lightPenalty) {
        add('LO-LIGHT', `Low-Light Optics: ${spec.lightPenalty.litPenaltyMultiplier}x lighting penalty down to ${spec.lightPenalty.pitchDarkGlowThreshold}% glow.`);
    }
    if (spec.clamping) {
        add(`CLAMP ±${spec.clamping.maxRotationDeviation}°`, `Turret Clamping: max ±${spec.clamping.maxRotationDeviation}° rot / ±${spec.clamping.maxVerticalDeviation}° elev deviation.`);
    }
    if (spec.fireArc) {
        add(`ARC ${spec.fireArc.spanMin}–${spec.fireArc.spanMax}°`, FEATURE_TIPS['Fire Arc']);
    }
    if (spec.ammoPreservation?.enableMidBurstTracking) {
        add('TRACK', FEATURE_TIPS['Mid-Burst Tracking']);
    }
    if (spec.ammoPreservation?.preserveAmmo) {
        add('PRSV', FEATURE_TIPS['Preserve Ammo']);
    }
    if (spec.ammoPreservation?.sprayDiscipline) {
        add('SPRAY', `Spray Discipline: ${spec.ammoPreservation.shotsPerTarget || 10} shots/target within ${spec.ammoPreservation.cycleConeDegrees || 10}° cone.`);
    }
    if (spec.viewTransfer) {
        add('LoS+', FEATURE_TIPS['Elevated LoS']);
    }
    if (spec.variableRpm?.selectableBurstCounts?.length) {
        add(`BST ${spec.variableRpm.selectableBurstCounts.join('/')}`, FEATURE_TIPS['Selectable Burst']);
    }

    // Cap visible chips cleanly at 7 with an overflow tooltip listing the rest
    const MAX_VISIBLE = 7;
    if (tags.length > MAX_VISIBLE) {
        const extraCount = tags.length - MAX_VISIBLE;
        const hiddenBadges = (turret.badges || []).slice(MAX_VISIBLE).join(', ');
        return tags.slice(0, MAX_VISIBLE).join('') +
            `<span class="sys-tag muted" data-tip="Additional systems: ${escapeHtml(hiddenBadges || 'Click to view all')}">+${extraCount}</span>`;
    }

    return tags.length ? tags.join('') : `<span class="sys-tag muted">STD</span>`;
}
