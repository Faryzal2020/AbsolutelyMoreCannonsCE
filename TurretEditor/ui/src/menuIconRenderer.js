import { parseVec3, rotateVecXZ } from './openTopOverlay.js';

export const SUBFOLDER_ORDER = [
  'Autocannons',
  'Cannons',
  'Howitzers',
  'Naval Guns',
  'RotaryCannons',
  'Unmanned',
];

export const DEFAULT_ICON_CONFIG = {
  mode: 'direct',
  centerX: 0,
  centerY: 0,
  zoom: 1,
  rotation: 0, // 0° North (barrel pointing straight up, matching RimWorld MenuIcons)
  baseFacing: 'north',
  barrelFrame: 0,
  layers: {
    base: true,
    underBarrel: true,
    barrel: true,
    top: true,
  },
};

/** Parse "(x,y)" or "x,y" or single number "s" into [w, h] */
export function parseVec2(raw, fallback = [1, 1]) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'number') return [raw, raw];
  const s = String(raw).replace(/[()]/g, '').trim();
  if (!s) return fallback;
  const parts = s.split(',').map((p) => parseFloat(p.trim()));
  if (parts.length === 1 && Number.isFinite(parts[0])) {
    return [parts[0], parts[0]];
  }
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return [parts[0], parts[1]];
  }
  return fallback;
}

/** Derive canonical MenuIcon texPath and filename from a turret record. */
export function resolveClientIconInfo(turret, baseName = '') {
  const rawIcon = String(turret?.textures?.icon || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  let texPath = rawIcon;
  if (!texPath || texPath === 'Things/Icons/MenuIcon') {
    const cleanBase = String(baseName || turret?.defName || 'Turret')
      .replace(/^Turret_/i, '')
      .replace(/_indirect_Base$/i, '')
      .replace(/_Base$/i, '');
    const isUnmanned = turret?.category?.toLowerCase() === 'unmanned' || /^U[0-9A-Za-z]/.test(cleanBase);
    const prefixed = /^[MU][0-9]/.test(cleanBase)
      ? cleanBase
      : `${isUnmanned ? 'U' : 'M'}${cleanBase}`;
    texPath = `Things/Icons/${prefixed}_MenuIcon`;
  }
  texPath = texPath.replace(/\.png$/i, '');
  const parts = texPath.split('/').filter(Boolean);
  const fileName = `${parts[parts.length - 1]}.png`;
  return {
    texPath,
    fileName,
    relPath: `Common/Textures/${parts.join('/')}.png`,
  };
}

/**
 * Group turrets by XML file into unique MenuIcon entries (1 per turret family),
 * ensuring Direct and Indirect variants are paired under one entry and never duplicated.
 */
export function buildTurretIconEntries(turrets) {
  const byFile = new Map();
  for (const t of turrets) {
    if (!t.filePath) continue;
    if (!byFile.has(t.filePath)) {
      const parts = t.filePath.split('/');
      const xmlFileName = parts[parts.length - 1];
      const baseName = xmlFileName.replace(/\.xml$/i, '');
      const folder = t.category || parts[parts.length - 2] || 'Other';
      byFile.set(t.filePath, {
        filePath: t.filePath,
        xmlFileName,
        baseName,
        folder,
        direct: null,
        indirect: null,
      });
    }
    const entry = byFile.get(t.filePath);
    if (t.mode === 'indirect') {
      entry.indirect = t;
    } else {
      entry.direct = t;
    }
  }

  const out = [];
  for (const entry of byFile.values()) {
    const defaultMode = entry.direct ? 'direct' : 'indirect';
    const primary = entry[defaultMode] || entry.direct || entry.indirect;
    if (!primary) continue;
    entry.defaultMode = defaultMode;
    entry.hasDirect = Boolean(entry.direct);
    entry.hasIndirect = Boolean(entry.indirect);
    entry.hasDualModes = Boolean(entry.direct && entry.indirect);
    entry.displayLabel = (primary.label || entry.baseName).replace(/\s*\(indirect\)\s*$/i, '');
    entry.defaultIcon = resolveClientIconInfo(primary, entry.baseName);
    out.push(entry);
  }

  out.sort((a, b) => {
    const ia = SUBFOLDER_ORDER.indexOf(a.folder);
    const ib = SUBFOLDER_ORDER.indexOf(b.folder);
    const fa = ia === -1 ? 999 : ia;
    const fb = ib === -1 ? 999 : ib;
    if (fa !== fb) return fa - fb;
    if (a.folder !== b.folder) return a.folder.localeCompare(b.folder);
    return a.xmlFileName.localeCompare(b.xmlFileName, undefined, { numeric: true });
  });
  return out;
}

/** Pick strictly ONE turret record ('direct' or 'indirect') for an entry + config. */
export function pickSingleModeTurret(entry, requestedMode) {
  if (!entry) return { mode: 'direct', turret: null };
  if (requestedMode === 'indirect' && entry.indirect) {
    return { mode: 'indirect', turret: entry.indirect };
  }
  if (requestedMode === 'direct' && entry.direct) {
    return { mode: 'direct', turret: entry.direct };
  }
  if (entry.direct) return { mode: 'direct', turret: entry.direct };
  if (entry.indirect) return { mode: 'indirect', turret: entry.indirect };
  return { mode: 'direct', turret: null };
}

/** Compute RimWorld world-space layer dimensions & offsets for a turret. */
export function getTurretSceneMeta(turret) {
  if (!turret) return null;
  const footprintSize = parseVec2(turret.size, [3, 3]);
  const baseDrawSize = parseVec2(turret.graphics?.drawSize, footprintSize);
  const topDrawSizeVal = Number(turret.stats?.topDrawSize);
  const topDrawSize = Number.isFinite(topDrawSizeVal) && topDrawSizeVal > 0
    ? [topDrawSizeVal, topDrawSizeVal]
    : baseDrawSize;
  const barrelDrawSizeVal = Number(turret.barrel?.drawSize);
  const barrelDrawSize = Number.isFinite(barrelDrawSizeVal) && barrelDrawSizeVal > 0
    ? [barrelDrawSizeVal, barrelDrawSizeVal]
    : topDrawSize;
  const barrelOffset = parseVec3(turret.barrel?.offset, [0, 0, 0]);
  const barrelAmount = Math.max(1, parseInt(turret.barrel?.barrelAmount ?? 1, 10) || 1);
  const barrelSpacing = Number(turret.barrel?.barrelSpacing ?? 1) || 1;
  const drawOnTop = Boolean(turret.barrel?.drawOnTop);
  const spinFrameCount = turret.barrel?.spinning?.enabled
    ? Math.max(1, parseInt(turret.barrel.spinning.frameCount ?? 4, 10) || 4)
    : 1;

  // Baseline span (in tiles) visible across the square icon when zoom = 1.0
  const defaultSpanTiles = Math.max(2, Math.max(footprintSize[0], footprintSize[1]) * 1.5);

  // Conservative upper bound on world extent across all sprites (used for Auto-Fit probe)
  const barrelReach = Math.hypot(barrelOffset[0], barrelOffset[2]) * 2
    + Math.max(barrelDrawSize[0], barrelDrawSize[1])
    + barrelAmount * barrelSpacing;
  const maxWorldSpan = Math.max(
    defaultSpanTiles,
    baseDrawSize[0],
    baseDrawSize[1],
    topDrawSize[0],
    topDrawSize[1],
    barrelReach,
  ) * 1.25;

  return {
    footprintSize,
    baseDrawSize,
    topDrawSize,
    barrelDrawSize,
    barrelOffset,
    barrelAmount,
    barrelSpacing,
    drawOnTop,
    spinFrameCount,
    defaultSpanTiles,
    maxWorldSpan,
  };
}

/** Return API URLs for each texture layer of a turret. */
export function getTurretLayerUrls(turret, config = DEFAULT_ICON_CONFIG) {
  if (!turret) return { base: null, underBarrel: null, barrel: null, top: null };
  const baseFacing = config?.baseFacing || 'north';
  const barrelFrame = Math.max(0, parseInt(config?.barrelFrame ?? 0, 10) || 0);
  return {
    base: turret.textures?.building
      ? `/api/texture?texPath=${encodeURIComponent(turret.textures.building)}&rot=${encodeURIComponent(baseFacing)}`
      : null,
    underBarrel: turret.barrel?.enabled && turret.barrel?.underGraphic?.texPath
      ? `/api/texture?texPath=${encodeURIComponent(turret.barrel.underGraphic.texPath)}`
      : null,
    barrel: turret.barrel?.enabled && turret.barrel?.graphic?.texPath
      ? `/api/texture?texPath=${encodeURIComponent(turret.barrel.graphic.texPath)}&frame=${barrelFrame}`
      : null,
    top: turret.textures?.weapon
      ? `/api/texture?texPath=${encodeURIComponent(turret.textures.weapon)}`
      : null,
  };
}

/**
 * Draw the composited turret layers onto a 2D canvas context with transparent background.
 * World point `(centerX, centerY)` is mapped to `(width/2, height/2)`.
 */
export function drawTurretLayers(ctx, width, height, turret, layerImages, config = DEFAULT_ICON_CONFIG, overrideTilePx = null) {
  const meta = getTurretSceneMeta(turret);
  if (!meta) return;

  const zoom = Math.max(0.05, Number(config?.zoom) || 1);
  const centerX = Number(config?.centerX) || 0;
  const centerY = Number(config?.centerY) || 0;
  const rotation = Number(config?.rotation) ?? 0;
  const layers = { ...DEFAULT_ICON_CONFIG.layers, ...(config?.layers || {}) };

  const visibleSpan = meta.defaultSpanTiles / zoom;
  const tilePx = overrideTilePx || (Math.min(width, height) / visibleSpan);

  const cx = width / 2 - centerX * tilePx;
  const cy = height / 2 + centerY * tilePx;

  const toScreen = (wx, wz) => ({
    x: cx + wx * tilePx,
    y: cy - wz * tilePx,
  });

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

  const drawSprite = (img, wx, wz, [dw, dh], rotationDeg) => {
    if (!img) return;
    const pos = toScreen(wx, wz);
    const wPx = dw * tilePx;
    const hPx = dh * tilePx;
    const rad = (rotationDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rad);
    ctx.drawImage(img, -wPx / 2, -hPx / 2, wPx, hPx);
    ctx.restore();
  };

  // RimWorld turret top/barrel textures face East (90°) natively, so 0° North = -90° sprite rotation
  const headSpriteRotation = rotation - 90;
  const angleRad = (rotation * Math.PI) / 180;
  const perpDir = { x: Math.cos(angleRad), z: -Math.sin(angleRad) };
  const rotatedBarrelOffset = rotateVecXZ(meta.barrelOffset[0], meta.barrelOffset[2], rotation);

  // 1. Base (fixed at 0° North)
  if (layers.base && layerImages.base) {
    drawSprite(layerImages.base, 0, 0, meta.baseDrawSize, 0);
  }

  // 2. Under-Barrel
  if (layers.underBarrel && turret.barrel?.enabled && layerImages.underBarrel) {
    drawSprite(
      layerImages.underBarrel,
      rotatedBarrelOffset.x,
      rotatedBarrelOffset.z,
      meta.barrelDrawSize,
      headSpriteRotation,
    );
  }

  const drawBarrels = () => {
    if (!layers.barrel || !turret.barrel?.enabled || !layerImages.barrel) return;
    const centerIndex = (meta.barrelAmount - 1) / 2;
    for (let i = 0; i < meta.barrelAmount; i++) {
      const lateral = (i - centerIndex) * meta.barrelSpacing;
      const bx = rotatedBarrelOffset.x + perpDir.x * lateral;
      const bz = rotatedBarrelOffset.z + perpDir.z * lateral;
      drawSprite(layerImages.barrel, bx, bz, meta.barrelDrawSize, headSpriteRotation);
    }
  };

  // 3a. Barrels below Top
  if (!meta.drawOnTop) drawBarrels();

  // 4. Turret Top
  if (layers.top && layerImages.top) {
    drawSprite(layerImages.top, 0, 0, meta.topDrawSize, headSpriteRotation);
  }

  // 3b. Barrels above Top
  if (meta.drawOnTop) drawBarrels();

  ctx.restore();
}

/**
 * Render a crisp MenuIcon canvas at `outputSize x outputSize` using supersampling + progressive
 * 2x step-down scaling so thin dark RimWorld outlines stay smooth at 64x64 / 128x128.
 */
export function renderSupersampledIconCanvas(turret, layerImages, config, outputSize = 64) {
  const target = Math.max(16, Math.min(2048, Math.round(outputSize)));
  let superSize = target;
  while (superSize < 512) superSize *= 2;
  superSize = Math.min(2048, Math.max(target, superSize));

  let curCanvas = document.createElement('canvas');
  curCanvas.width = superSize;
  curCanvas.height = superSize;
  const superCtx = curCanvas.getContext('2d');
  drawTurretLayers(superCtx, superSize, superSize, turret, layerImages, config);

  let curSize = superSize;
  while (curSize > target) {
    const nextSize = Math.max(target, Math.floor(curSize / 2));
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = nextSize;
    nextCanvas.height = nextSize;
    const nctx = nextCanvas.getContext('2d');
    nctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in nctx) nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(curCanvas, 0, 0, curSize, curSize, 0, 0, nextSize, nextSize);
    curCanvas = nextCanvas;
    curSize = nextSize;
  }

  return curCanvas;
}

/**
 * Inspect the actual non-transparent pixels of the composited turret layers to compute
 * an optimal `(centerX, centerY, zoom)` that centers and fits the artwork cleanly.
 */
export function computeAutoFitFraming(turret, layerImages, currentConfig = DEFAULT_ICON_CONFIG, paddingRatio = 0.05) {
  const meta = getTurretSceneMeta(turret);
  if (!meta) return currentConfig;

  const probeSize = 512;
  const probeTilePx = probeSize / meta.maxWorldSpan;
  const canvas = document.createElement('canvas');
  canvas.width = probeSize;
  canvas.height = probeSize;
  const ctx = canvas.getContext('2d');

  drawTurretLayers(
    ctx,
    probeSize,
    probeSize,
    turret,
    layerImages,
    { ...currentConfig, centerX: 0, centerY: 0, zoom: 1 },
    probeTilePx,
  );

  const { data } = ctx.getImageData(0, 0, probeSize, probeSize);
  let minX = probeSize;
  let minY = probeSize;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < probeSize; y++) {
    const rowOff = y * probeSize * 4;
    for (let x = 0; x < probeSize; x++) {
      const alpha = data[rowOff + x * 4 + 3];
      if (alpha > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { ...currentConfig, centerX: 0, centerY: 0, zoom: 1 };
  }

  const minWX = (minX - probeSize / 2) / probeTilePx;
  const maxWX = (maxX + 1 - probeSize / 2) / probeTilePx;
  const maxWZ = (probeSize / 2 - minY) / probeTilePx;
  const minWZ = (probeSize / 2 - (maxY + 1)) / probeTilePx;

  let centerX = (minWX + maxWX) / 2;
  const centerY = (minWZ + maxWZ) / 2;
  // Snap near-zero X to 0 so symmetric turrets stay perfectly centered horizontally
  if (Math.abs(centerX) < 0.03) centerX = 0;

  const contentSpan = Math.max(0.25, maxWX - minWX, maxWZ - minWZ);
  const fillRatio = Math.max(0.4, Math.min(0.98, 1 - 2 * paddingRatio));
  const neededSpan = contentSpan / fillRatio;
  const zoom = Math.max(0.15, Math.min(12, meta.defaultSpanTiles / neededSpan));

  return {
    ...currentConfig,
    centerX: Number(centerX.toFixed(3)),
    centerY: Number(centerY.toFixed(3)),
    zoom: Number(zoom.toFixed(3)),
  };
}
