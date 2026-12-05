import fs from 'node:fs';
import path from 'node:path';
import { TEXTURES_DIR, rel } from '../paths.js';
import { getMeta, setMeta } from '../db.js';
import { listTurrets } from './turretService.js';
import { zip } from '../xlsx.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GLOBAL_SETTINGS_META_KEY = 'menu_icon_settings';

export const DEFAULT_ICON_LAYERS = {
  base: true,
  underBarrel: true,
  barrel: true,
  top: true,
};

export const DEFAULT_GLOBAL_SETTINGS = {
  outputSize: 64,
  removeDds: false,
};

/**
 * Derive the canonical RimWorld icon texPath and disk filename for a turret XML entry.
 * Uses `<uiIconPath>` when set (e.g. `Things/Icons/M127mmMark16_MenuIcon`), or derives
 * `Things/Icons/<M|U><BaseName>_MenuIcon` as a safe fallback.
 */
export function resolveIconTarget(turret, baseName = '') {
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

  // Strip accidental .png suffix if present in XML
  texPath = texPath.replace(/\.png$/i, '');
  const parts = texPath.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`Unsafe icon path: ${texPath}`);
  }
  const iconBaseName = parts[parts.length - 1];
  const fileName = `${iconBaseName}.png`;
  const relSubPath = parts.join('/');
  const absPngPath = path.resolve(TEXTURES_DIR, ...parts) + '.png';
  const absDdsPath = path.resolve(TEXTURES_DIR, ...parts) + '.dds';
  const texturesRoot = path.resolve(TEXTURES_DIR);
  if (!absPngPath.startsWith(texturesRoot)) {
    throw new Error(`Icon path escapes Textures root: ${texPath}`);
  }

  return {
    texPath: relSubPath,
    iconBaseName,
    fileName,
    relPath: rel(absPngPath),
    absPngPath,
    absDdsPath,
    existsPng: fs.existsSync(absPngPath),
    existsDds: fs.existsSync(absDdsPath),
  };
}

/**
 * Group extracted turrets by XML file so each turret family maps 1-to-1 to a single MenuIcon.
 * Dual-mode turrets expose both `direct` and `indirect` candidates, while strictly one mode
 * is active/exported at any time.
 */
export function groupTurretsForIcons(turrets) {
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
    const group = byFile.get(t.filePath);
    if (t.mode === 'indirect') {
      group.indirect = t;
    } else {
      group.direct = t;
    }
  }

  const out = [];
  for (const group of byFile.values()) {
    const defaultMode = group.direct ? 'direct' : 'indirect';
    const primary = group[defaultMode] || group.direct || group.indirect;
    if (!primary) continue;
    const displayLabel = (primary.label || group.baseName).replace(/\s*\(indirect\)\s*$/i, '');
    const icon = resolveIconTarget(primary, group.baseName);
    out.push({
      ...group,
      displayLabel,
      hasDirect: Boolean(group.direct),
      hasIndirect: Boolean(group.indirect),
      hasDualModes: Boolean(group.direct && group.indirect),
      defaultMode,
      icon,
    });
  }

  out.sort((a, b) => (
    a.folder.localeCompare(b.folder)
    || a.xmlFileName.localeCompare(b.xmlFileName, undefined, { numeric: true })
  ));
  return out;
}

export function defaultConfigForEntry(entry) {
  return {
    mode: entry?.defaultMode || 'direct',
    centerX: 0,
    centerY: 0,
    zoom: 1,
    rotation: 0, // 0° North (barrel pointing up, matching RimWorld MenuIcons)
    baseFacing: 'north',
    barrelFrame: 0,
    layers: { ...DEFAULT_ICON_LAYERS },
  };
}

export function normalizeConfig(raw = {}, entry = null) {
  const base = defaultConfigForEntry(entry);
  let mode = raw.mode === 'indirect' ? 'indirect' : raw.mode === 'direct' ? 'direct' : base.mode;
  if (entry) {
    if (mode === 'direct' && !entry.hasDirect && entry.hasIndirect) mode = 'indirect';
    if (mode === 'indirect' && !entry.hasIndirect && entry.hasDirect) mode = 'direct';
  }

  const num = (v, fallback, min = -Infinity, max = Infinity) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const rawLayers = raw.layers && typeof raw.layers === 'object' ? raw.layers : {};
  const baseFacing = ['north', 'east', 'south', 'west'].includes(raw.baseFacing) ? raw.baseFacing : 'north';

  return {
    mode,
    centerX: Number(num(raw.centerX, 0, -50, 50).toFixed(4)),
    centerY: Number(num(raw.centerY, 0, -50, 50).toFixed(4)),
    zoom: Number(num(raw.zoom, 1, 0.05, 20).toFixed(4)),
    rotation: Number(num(raw.rotation, 0, 0, 360).toFixed(2)),
    baseFacing,
    barrelFrame: Math.max(0, parseInt(raw.barrelFrame ?? 0, 10) || 0),
    layers: {
      base: rawLayers.base !== undefined ? Boolean(rawLayers.base) : true,
      underBarrel: rawLayers.underBarrel !== undefined ? Boolean(rawLayers.underBarrel) : true,
      barrel: rawLayers.barrel !== undefined ? Boolean(rawLayers.barrel) : true,
      top: rawLayers.top !== undefined ? Boolean(rawLayers.top) : true,
    },
  };
}

export function getGlobalSettings(db) {
  const raw = getMeta(db, GLOBAL_SETTINGS_META_KEY);
  if (!raw) return { ...DEFAULT_GLOBAL_SETTINGS };
  try {
    const parsed = JSON.parse(raw);
    const size = parseInt(parsed.outputSize, 10);
    return {
      outputSize: Number.isFinite(size) && size >= 16 && size <= 2048 ? size : DEFAULT_GLOBAL_SETTINGS.outputSize,
      removeDds: Boolean(parsed.removeDds),
    };
  } catch {
    return { ...DEFAULT_GLOBAL_SETTINGS };
  }
}

export function saveGlobalSettings(db, patch = {}) {
  const current = getGlobalSettings(db);
  const next = { ...current };
  if (patch.outputSize !== undefined) {
    const size = parseInt(patch.outputSize, 10);
    if (Number.isFinite(size) && size >= 16 && size <= 2048) next.outputSize = size;
  }
  if (patch.removeDds !== undefined) {
    next.removeDds = Boolean(patch.removeDds);
  }
  setMeta(db, GLOBAL_SETTINGS_META_KEY, JSON.stringify(next));
  return next;
}

export function listMenuIcons(db) {
  const turrets = listTurrets(db);
  const groups = groupTurretsForIcons(turrets);
  const savedRows = db.all('SELECT file_path, config_json, updated_at FROM menu_icon_configs');
  const savedMap = new Map();
  for (const row of savedRows) {
    try {
      savedMap.set(row.file_path, {
        config: JSON.parse(row.config_json),
        updatedAt: row.updated_at,
      });
    } catch {
      // Ignore malformed JSON row
    }
  }

  const items = groups.map((entry) => {
    const saved = savedMap.get(entry.filePath);
    const config = normalizeConfig(saved?.config || {}, entry);
    const chosenTurret = entry[config.mode] || entry[entry.defaultMode];
    const icon = resolveIconTarget(chosenTurret, entry.baseName);
    return {
      filePath: entry.filePath,
      xmlFileName: entry.xmlFileName,
      baseName: entry.baseName,
      folder: entry.folder,
      displayLabel: entry.displayLabel,
      hasDirect: entry.hasDirect,
      hasIndirect: entry.hasIndirect,
      hasDualModes: entry.hasDualModes,
      defaultMode: entry.defaultMode,
      directDefName: entry.direct?.defName || null,
      indirectDefName: entry.indirect?.defName || null,
      activeDefName: chosenTurret?.defName || null,
      icon: {
        texPath: icon.texPath,
        fileName: icon.fileName,
        relPath: icon.relPath,
        existsPng: icon.existsPng,
        existsDds: icon.existsDds,
      },
      customized: Boolean(saved),
      updatedAt: saved?.updatedAt || null,
      config,
    };
  });

  return {
    ok: true,
    count: items.length,
    settings: getGlobalSettings(db),
    items,
  };
}

/**
 * Upsert per-turret MenuIcon configurations (`{ configs: { [filePath]: config }, settings?: {...} }`).
 */
export function updateMenuIconConfigs(db, { configs = {}, resetFilePaths = [], settings = null } = {}) {
  const turrets = listTurrets(db);
  const groups = groupTurretsForIcons(turrets);
  const byFile = new Map(groups.map((g) => [g.filePath, g]));
  const now = new Date().toISOString();

  let updated = 0;
  let reset = 0;

  db.transaction(() => {
    if (Array.isArray(resetFilePaths)) {
      for (const fp of resetFilePaths) {
        const res = db.run('DELETE FROM menu_icon_configs WHERE file_path = ?', String(fp));
        reset += res.changes || 0;
      }
    }

    if (configs && typeof configs === 'object') {
      for (const [filePath, rawCfg] of Object.entries(configs)) {
        const entry = byFile.get(filePath);
        if (!entry) continue;
        const normalized = normalizeConfig(rawCfg, entry);
        db.run(
          `INSERT INTO menu_icon_configs(file_path, config_json, updated_at)
           VALUES(?, ?, ?)
           ON CONFLICT(file_path) DO UPDATE SET
             config_json = excluded.config_json,
             updated_at = excluded.updated_at`,
          filePath,
          JSON.stringify(normalized),
          now,
        );
        updated++;
      }
    }

    if (settings && typeof settings === 'object') {
      saveGlobalSettings(db, settings);
    }
  })();

  return {
    ...listMenuIcons(db),
    updated,
    reset,
  };
}

function decodePngBase64(dataUrlOrBase64) {
  if (typeof dataUrlOrBase64 !== 'string' || !dataUrlOrBase64.trim()) {
    throw new Error('Missing PNG image payload.');
  }
  const stripped = dataUrlOrBase64.replace(/^data:image\/png;base64,/i, '').trim();
  const buf = Buffer.from(stripped, 'base64');
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG payload (signature mismatch).');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width < 8 || height < 8 || width > 4096 || height > 4096) {
    throw new Error(`Invalid PNG dimensions (${width}x${height}).`);
  }
  return { buf, width, height };
}

/**
 * Validate and export rendered MenuIcon PNGs.
 * Enforces strictly ONE mode ('direct' or 'indirect') per turret — never both in a single export.
 */
export function exportMenuIcons(db, { items, destination = 'disk', removeDds = false } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('Export request must include a non-empty items array.');
    err.statusCode = 400;
    throw err;
  }
  if (destination !== 'disk' && destination !== 'zip') {
    const err = new Error(`Unsupported destination "${destination}". Use "disk" or "zip".`);
    err.statusCode = 400;
    throw err;
  }

  const turrets = listTurrets(db);
  const groups = groupTurretsForIcons(turrets);
  const byFile = new Map(groups.map((g) => [g.filePath, g]));

  const seenFiles = new Set();
  const seenTargets = new Set();
  const prepared = [];

  for (const item of items) {
    const filePath = String(item?.filePath || '').trim();
    const mode = String(item?.mode || '').trim();

    if (!filePath || !byFile.has(filePath)) {
      const err = new Error(`Unknown turret filePath: "${filePath}".`);
      err.statusCode = 400;
      throw err;
    }
    if (seenFiles.has(filePath)) {
      const err = new Error(
        `Duplicate turret "${filePath}" in export batch. Only one mode (direct or indirect) may be exported per turret, never both.`,
      );
      err.statusCode = 400;
      throw err;
    }
    seenFiles.add(filePath);

    if (mode !== 'direct' && mode !== 'indirect') {
      const err = new Error(`Invalid mode "${mode}" for "${filePath}". Must be "direct" or "indirect".`);
      err.statusCode = 400;
      throw err;
    }

    const entry = byFile.get(filePath);
    const chosenTurret = entry[mode];
    if (!chosenTurret) {
      const available = entry.hasDirect ? 'direct' : 'indirect';
      const err = new Error(`Turret "${entry.baseName}" does not have "${mode}" mode (available: "${available}").`);
      err.statusCode = 400;
      throw err;
    }

    const icon = resolveIconTarget(chosenTurret, entry.baseName);
    const targetKey = icon.absPngPath.toLowerCase();
    if (seenTargets.has(targetKey)) {
      const err = new Error(
        `Conflicting target icon "${icon.fileName}". Only one image may be exported per MenuIcon.`,
      );
      err.statusCode = 400;
      throw err;
    }
    seenTargets.add(targetKey);

    let decoded;
    try {
      decoded = decodePngBase64(item.pngBase64);
    } catch (decodeErr) {
      const err = new Error(`${entry.baseName}: ${decodeErr.message}`);
      err.statusCode = 400;
      throw err;
    }

    prepared.push({
      filePath,
      mode,
      defName: chosenTurret.defName,
      icon,
      buf: decoded.buf,
      width: decoded.width,
      height: decoded.height,
    });
  }

  if (destination === 'zip') {
    const archive = zip(prepared.map((p) => ({
      name: p.icon.fileName,
      data: p.buf,
    })));
    return {
      kind: 'zip',
      count: prepared.length,
      buffer: archive,
    };
  }

  const written = [];
  const removedDds = [];
  for (const p of prepared) {
    fs.mkdirSync(path.dirname(p.icon.absPngPath), { recursive: true });
    fs.writeFileSync(p.icon.absPngPath, p.buf);
    if (removeDds && fs.existsSync(p.icon.absDdsPath)) {
      fs.unlinkSync(p.icon.absDdsPath);
      removedDds.push(rel(p.icon.absDdsPath));
    }
    written.push({
      filePath: p.filePath,
      defName: p.defName,
      mode: p.mode,
      fileName: p.icon.fileName,
      relPath: p.icon.relPath,
      width: p.width,
      height: p.height,
      bytes: p.buf.length,
    });
  }

  return {
    kind: 'disk',
    ok: true,
    count: written.length,
    written,
    removedDds,
  };
}
