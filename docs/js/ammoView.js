/* ==========================================================================
   AMC-CE Web Wiki - Ammunition & Shell Breakdown Component
   ========================================================================== */

import { escapeHtml } from './dataLoader.js';
import { FEATURE_TIPS } from './tooltip.js';

export function renderAmmoTab(turret) {
    const container = document.getElementById('tab-ammo');
    const ammunitions = turret.ammunition || [];

    if (ammunitions.length === 0) {
        container.innerHTML = `<div class="empty-state"><h3>NO AMMUNITION</h3><p>No linked AmmoSet found.</p></div>`;
        return;
    }

    const cardsHtml = ammunitions.map(createAmmoCardHtml).join('');
    const tableHtml = createAmmoMatrixTableHtml(ammunitions);

    container.innerHTML = `
        <div class="ammo-grid">${cardsHtml}</div>
        <div class="ammo-matrix-section">
            <div class="detail-panel-title">COMPARATIVE SHELL MATRIX</div>
            ${tableHtml}
        </div>
    `;
}

function createAmmoCardHtml(ammo) {
    const p = ammo.projectile || {};
    const recipe = ammo.recipe || {};

    const sharpAp = p.armorPenetrationSharp ? `${p.armorPenetrationSharp}mm` : null;
    const bluntAp = p.armorPenetrationBlunt ? `${Math.round(p.armorPenetrationBlunt)} MPa` : null;

    const extras = [];
    if (p.secondaryExplosive) {
        extras.push(`<div class="data-row"><span class="data-label">Sec. Blast</span><span class="data-val">${p.secondaryExplosive.damage} ${escapeHtml(p.secondaryExplosive.damageDef)} (R${p.secondaryExplosive.radius}m)</span></div>`);
    }
    if (p.damageRadius > 0) {
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="Silent area-of-effect impact suppression &amp; damage radius.">Damage Radius</span><span class="data-val">${p.damageRadius} cells</span></div>`);
    }
    if (p.fragments?.fragmentList?.length) {
        const fragsStr = p.fragments.fragmentList.map(f => `${f.count}&times; ${escapeHtml(f.type.replace('Fragment_', ''))}`).join(', ');
        extras.push(`<div class="data-row"><span class="data-label">Fragments</span><span class="data-val">${fragsStr}</span></div>`);
    }
    if (p.airburst) {
        const abDetail = p.airburst.type === 'Altitude'
            ? `Alt ${p.airburst.burstAltitude}m`
            : `Prox ${p.airburst.proximityRadius || 0}c`;
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="${escapeHtml(FEATURE_TIPS['Airburst / Flak'])}">Airburst</span><span class="data-val">${escapeHtml(p.airburst.type || 'Flak')} (${abDetail}, arm ${p.airburst.armingTicks || 0}t)</span></div>`);
    }
    if (p.guided) {
        const vls = p.guided.vlsLaunchAngle ? `VLS ${p.guided.vlsLaunchAngle}° · ` : '';
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="${escapeHtml(FEATURE_TIPS['Guided / VLS'])}">Guidance</span><span class="data-val">${vls}Acc ${p.guided.homingAcceleration} / Retgt ${p.guided.retargetRadius}c</span></div>`);
    }
    if (p.nuclear) {
        const n = p.nuclear;
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="${escapeHtml(FEATURE_TIPS['Nuclear'])}">Nuclear 4-Zone</span><span class="data-val">Core ${n.zone1CoreRadius}c / Blast ${n.zone2OuterRadius}c / EMP ${n.zone3EmpRadius}c / Rad ${n.zone4FalloutRadius}c (${n.zone4DurationHours}h)</span></div>`);
    }
    if (p.shellingProps) {
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="${escapeHtml(FEATURE_TIPS['Cross-Map Shelling'])}">Shelling</span><span class="data-val">${p.shellingProps.range} tiles (${p.shellingProps.tilesPerTick} t/t)</span></div>`);
    }
    if (p.chargeBoost) {
        extras.push(`<div class="data-row"><span class="data-label has-tip" data-tip="Forces higher artillery charge level for steeper trajectories.">Charge Boost</span><span class="data-val">+${p.chargeBoost}</span></div>`);
    }

    const yieldCount = recipe.products ? Object.values(recipe.products)[0] || 1 : 1;
    const ingStr = recipe.ingredients?.length
        ? recipe.ingredients.map(i => `${i.count}&times; ${escapeHtml(i.item)}`).join(', ')
        : 'None';

    return `
        <article class="ammo-card">
            <header class="ammo-card-header">
                <div>
                    <h4 class="ammo-name">${escapeHtml(ammo.label)}</h4>
                    <span class="ammo-class-tag">${escapeHtml(ammo.ammoClass)}</span>
                </div>
                <div class="ap-badges">
                    ${sharpAp ? `<span class="mono-tag inverted" data-tip="Sharp Armor Penetration (mm RHA)">${sharpAp}</span>` : ''}
                    ${bluntAp ? `<span class="mono-tag" data-tip="Blunt Armor Penetration (MPa)">${bluntAp}</span>` : ''}
                </div>
            </header>

            <div class="ammo-kv-row">
                <div class="kv-cell"><span class="kv-k">VEL</span><span class="kv-v">${p.speed || 0} m/s</span></div>
                <div class="kv-cell"><span class="kv-k">DMG</span><span class="kv-v">${p.damageAmountBase || 0} ${escapeHtml(p.damageDef || '')}</span></div>
                <div class="kv-cell"><span class="kv-k">BLAST</span><span class="kv-v">${p.explosionRadius ? p.explosionRadius + 'm' : 'Direct'}</span></div>
                <div class="kv-cell"><span class="kv-k">VALUE</span><span class="kv-v">$${ammo.marketValue || 0}</span></div>
            </div>

            <div class="ammo-extra-list">
                ${extras.join('')}
                <div class="data-row"><span class="data-label">Mass / Bulk</span><span class="data-val">${ammo.mass} kg / ${ammo.bulk}</span></div>
            </div>

            <div class="ammo-recipe-bar">
                <span class="recipe-yield">CRAFT &times;${yieldCount} (${recipe.workAmount ? recipe.workAmount.toLocaleString() + 't' : 'N/A'})</span>
                <span class="recipe-ing">${ingStr}</span>
            </div>
        </article>
    `;
}

function createAmmoMatrixTableHtml(ammunitions) {
    const rowsHtml = ammunitions.map(ammo => {
        const p = ammo.projectile || {};
        const recipe = ammo.recipe || {};
        const yieldCount = recipe.products ? Object.values(recipe.products)[0] || 1 : 1;
        const workPerRound = recipe.workAmount ? Math.round(recipe.workAmount / yieldCount) : 0;
        const specials = [
            p.nuclear ? 'NUK' : null,
            p.airburst ? 'AB' : null,
            p.guided ? 'GLD' : null,
            p.shellingProps ? `SHL ${p.shellingProps.range}t` : null,
        ].filter(Boolean).join(' ');

        return `
            <tr>
                <td><strong>${escapeHtml(ammo.label)}</strong></td>
                <td>${escapeHtml(ammo.ammoClass)}</td>
                <td>${p.speed || 0}</td>
                <td><strong>${p.damageAmountBase || 0}</strong> ${escapeHtml(p.damageDef || '')}</td>
                <td>${p.armorPenetrationSharp ? p.armorPenetrationSharp + 'mm' : '&mdash;'}</td>
                <td>${p.armorPenetrationBlunt ? Math.round(p.armorPenetrationBlunt) + ' MPa' : '&mdash;'}</td>
                <td>${p.explosionRadius ? p.explosionRadius + 'm' : '&mdash;'}</td>
                <td>${specials || '&mdash;'}</td>
                <td>$${ammo.marketValue || 0}</td>
                <td>${workPerRound ? workPerRound + 't' : '&mdash;'}</td>
            </tr>
        `;
    }).join('');

    return `
        <div class="ammo-matrix-wrapper" tabindex="0" role="region" aria-label="Comparative shell matrix">
            <table class="ammo-matrix-table">
                <thead>
                    <tr>
                        <th>SHELL</th>
                        <th>CLASS</th>
                        <th>VEL (m/s)</th>
                        <th>DAMAGE</th>
                        <th>SHARP AP</th>
                        <th>BLUNT AP</th>
                        <th>BLAST</th>
                        <th>SPECIAL</th>
                        <th>VALUE</th>
                        <th>WORK/RD</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
}
