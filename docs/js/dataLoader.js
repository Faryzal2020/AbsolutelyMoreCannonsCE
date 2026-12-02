/* ==========================================================================
   AMC-CE Web Wiki - Data Loader & Formatting Helpers
   ========================================================================== */

let turretsData = [];
let metadata = {};

export async function loadTurretsData() {
    try {
        const response = await fetch('data/turrets_data.json');
        if (!response.ok) {
            throw new Error(`Failed to load turrets data (HTTP ${response.status})`);
        }
        const json = await response.json();
        turretsData = json.turrets || [];
        metadata = {
            generatedAt: json.generatedAt,
            totalTurrets: json.totalTurrets,
            categoryOrder: json.categoryOrder,
        };
        return { turrets: turretsData, metadata };
    } catch (error) {
        console.error('DataLoader Error:', error);
        return { turrets: [], metadata: { error: error.message } };
    }
}

export function getTurrets() {
    return turretsData;
}

export function getTurretById(id) {
    return turretsData.find(t => t.id === id || t.defName === id);
}

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatCompactNum(n) {
    if (!Number.isFinite(n)) return '0';
    if (n >= 10000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
    return n.toLocaleString();
}

export function getThumbnailHtml(imageUrl, caliber, title, extraClass = '') {
    const placeholder = `
        <div class="placeholder-thumb"${imageUrl ? ' hidden' : ''}>
            <span class="placeholder-caliber">${escapeHtml(caliber)}</span>
        </div>
    `;

    if (!imageUrl) return placeholder;

    return `
        <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)} (North-facing AMC composite)"
             class="card-thumb-img ${extraClass}" loading="lazy"
             onerror="this.hidden=true;this.nextElementSibling.hidden=false">
        ${placeholder}
    `;
}
