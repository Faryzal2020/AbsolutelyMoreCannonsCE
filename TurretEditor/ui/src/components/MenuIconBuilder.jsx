import React from 'react';
import { api } from '../api.js';
import { Button, Icon, Pill } from './ui.jsx';
import {
  SUBFOLDER_ORDER,
  DEFAULT_ICON_CONFIG,
  buildTurretIconEntries,
  pickSingleModeTurret,
  resolveClientIconInfo,
  getTurretSceneMeta,
  getTurretLayerUrls,
  drawTurretLayers,
  renderSupersampledIconCanvas,
  computeAutoFitFraming,
} from '../menuIconRenderer.js';

const OUTPUT_SIZES = [64, 128, 256, 512];

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function drawCheckerboard(ctx, width, height, cell = 12) {
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      const even = ((Math.floor(x / cell) + Math.floor(y / cell)) % 2) === 0;
      ctx.fillStyle = even ? '#252d3b' : '#1b222e';
      ctx.fillRect(x, y, cell, cell);
    }
  }
}

export default function MenuIconBuilder({ turrets, toast }) {
  const [sidebarSearch, setSidebarSearch] = React.useState('');
  const [collapsedFolders, setCollapsedFolders] = React.useState({});
  const [selectedFilePath, setSelectedFilePath] = React.useState('');

  // Per-turret configs keyed by filePath, hydrated from /api/menu-icons
  const [configsByFile, setConfigsByFile] = React.useState({});
  const [customizedSet, setCustomizedSet] = React.useState(() => new Set());
  const [serverIconMeta, setServerIconMeta] = React.useState({});
  const [outputSize, setOutputSize] = React.useState(64);
  const [removeDds, setRemoveDds] = React.useState(false);

  // Viewport visual aids (never exported into PNG)
  const [previewBg, setPreviewBg] = React.useState('rimworld'); // 'rimworld' | 'checker' | 'light'
  const [showGuides, setShowGuides] = React.useState(true);
  const [autoFitPadding, setAutoFitPadding] = React.useState(5); // percent (0..25)

  const [workingLabel, setWorkingLabel] = React.useState('');
  const [diskRev, setDiskRev] = React.useState(1);
  const [imageTick, setImageTick] = React.useState(0);

  const editorCanvasRef = React.useRef(null);
  const preview64Ref = React.useRef(null);
  const preview128Ref = React.useRef(null);
  const wrapRef = React.useRef(null);
  const dragRef = React.useRef(null);
  const imageCacheRef = React.useRef(new Map());
  const pendingSaveRef = React.useRef({});
  const saveTimerRef = React.useRef(null);

  // Group extracted turrets into unique icon entries (1 per turret XML file)
  const allEntries = React.useMemo(() => buildTurretIconEntries(turrets), [turrets]);

  const entriesByFolder = React.useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    const groups = new Map();
    for (const f of SUBFOLDER_ORDER) groups.set(f, []);

    for (const entry of allEntries) {
      if (q) {
        const hay = [
          entry.xmlFileName,
          entry.displayLabel,
          entry.folder,
          entry.defaultIcon.fileName,
          entry.direct?.defName || '',
          entry.indirect?.defName || '',
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (!groups.has(entry.folder)) groups.set(entry.folder, []);
      groups.get(entry.folder).push(entry);
    }

    return [...groups.entries()].filter(([, list]) => list.length > 0);
  }, [allEntries, sidebarSearch]);

  // Select first entry on initial load
  React.useEffect(() => {
    if (!selectedFilePath && allEntries.length > 0) {
      setSelectedFilePath(allEntries[0].filePath);
    }
  }, [allEntries, selectedFilePath]);

  // Load persisted configs + disk existence metadata from server
  const refreshServerIcons = React.useCallback(async () => {
    try {
      const res = await api.menuIcons();
      const cfgMap = {};
      const metaMap = {};
      const cust = new Set();
      for (const item of res.items || []) {
        cfgMap[item.filePath] = item.config;
        metaMap[item.filePath] = item.icon;
        if (item.customized) cust.add(item.filePath);
      }
      setConfigsByFile(cfgMap);
      setServerIconMeta(metaMap);
      setCustomizedSet(cust);
      if (res.settings) {
        if (res.settings.outputSize) setOutputSize(res.settings.outputSize);
        if (res.settings.removeDds !== undefined) setRemoveDds(Boolean(res.settings.removeDds));
      }
    } catch (err) {
      toast?.(err.message, 'bad');
    }
  }, [toast]);

  React.useEffect(() => {
    if (turrets.length > 0) {
      refreshServerIcons();
    }
  }, [turrets.length, refreshServerIcons]);

  // Flush any debounced config edits to SQLite
  const flushSaves = React.useCallback(async (extraSettings = null) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const patchConfigs = { ...pendingSaveRef.current };
    pendingSaveRef.current = {};
    if (Object.keys(patchConfigs).length === 0 && !extraSettings) return;
    try {
      const res = await api.saveMenuIconConfigs({
        configs: patchConfigs,
        settings: extraSettings,
      });
      const metaMap = {};
      const cust = new Set();
      for (const item of res.items || []) {
        metaMap[item.filePath] = item.icon;
        if (item.customized) cust.add(item.filePath);
      }
      setServerIconMeta(metaMap);
      setCustomizedSet(cust);
    } catch (err) {
      toast?.(err.message, 'bad');
    }
  }, [toast]);

  React.useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  const getConfigForEntry = React.useCallback((entry) => {
    if (!entry) return DEFAULT_ICON_CONFIG;
    const saved = configsByFile[entry.filePath];
    const base = {
      ...DEFAULT_ICON_CONFIG,
      mode: entry.defaultMode,
      ...(saved || {}),
      layers: {
        ...DEFAULT_ICON_CONFIG.layers,
        ...(saved?.layers || {}),
      },
    };
    const { mode } = pickSingleModeTurret(entry, base.mode);
    base.mode = mode;
    return base;
  }, [configsByFile]);

  const queueConfigUpdate = React.useCallback((filePath, nextCfg) => {
    setConfigsByFile((prev) => ({ ...prev, [filePath]: nextCfg }));
    setCustomizedSet((prev) => {
      const copy = new Set(prev);
      copy.add(filePath);
      return copy;
    });
    pendingSaveRef.current[filePath] = nextCfg;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      flushSaves();
    }, 300);
  }, [flushSaves]);

  const currentEntry = React.useMemo(
    () => allEntries.find((e) => e.filePath === selectedFilePath) || allEntries[0] || null,
    [allEntries, selectedFilePath],
  );

  const currentConfig = React.useMemo(
    () => getConfigForEntry(currentEntry),
    [currentEntry, getConfigForEntry],
  );

  const { mode: activeMode, turret: activeTurret } = React.useMemo(
    () => pickSingleModeTurret(currentEntry, currentConfig.mode),
    [currentEntry, currentConfig.mode],
  );

  const sceneMeta = React.useMemo(
    () => getTurretSceneMeta(activeTurret),
    [activeTurret],
  );

  const activeIconInfo = React.useMemo(() => {
    if (!currentEntry || !activeTurret) return null;
    const clientInfo = resolveClientIconInfo(activeTurret, currentEntry.baseName);
    const srv = serverIconMeta[currentEntry.filePath];
    return {
      ...clientInfo,
      existsPng: srv ? srv.existsPng : true,
      existsDds: srv ? srv.existsDds : false,
    };
  }, [currentEntry, activeTurret, serverIconMeta]);

  const updateCurrentConfig = React.useCallback((updater) => {
    if (!currentEntry) return;
    const prevCfg = getConfigForEntry(currentEntry);
    const rawNext = typeof updater === 'function' ? updater(prevCfg) : { ...prevCfg, ...updater };
    const { mode } = pickSingleModeTurret(currentEntry, rawNext.mode);
    const nextCfg = {
      ...prevCfg,
      ...rawNext,
      mode,
      layers: {
        ...prevCfg.layers,
        ...(rawNext.layers || {}),
      },
    };
    queueConfigUpdate(currentEntry.filePath, nextCfg);
  }, [currentEntry, getConfigForEntry, queueConfigUpdate]);

  const resetCurrentConfig = React.useCallback(async () => {
    if (!currentEntry) return;
    delete pendingSaveRef.current[currentEntry.filePath];
    try {
      const res = await api.saveMenuIconConfigs({ resetFilePaths: [currentEntry.filePath] });
      const cfgMap = {};
      const metaMap = {};
      const cust = new Set();
      for (const item of res.items || []) {
        cfgMap[item.filePath] = item.config;
        metaMap[item.filePath] = item.icon;
        if (item.customized) cust.add(item.filePath);
      }
      setConfigsByFile(cfgMap);
      setServerIconMeta(metaMap);
      setCustomizedSet(cust);
      toast?.(`Reset framing for ${currentEntry.displayLabel}.`, 'good');
    } catch (err) {
      toast?.(err.message, 'bad');
    }
  }, [currentEntry, toast]);

  // Promise-backed image cache for both live canvas drawing and batch export
  const ensureImageRecord = React.useCallback((url) => {
    if (!url) return null;
    const cache = imageCacheRef.current;
    if (cache.has(url)) return cache.get(url);

    let resolvePromise;
    const promise = new Promise((resolve) => { resolvePromise = resolve; });
    const record = { status: 'loading', img: null, promise };
    cache.set(url, record);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      record.status = 'loaded';
      record.img = img;
      setImageTick((n) => n + 1);
      resolvePromise(img);
    };
    img.onerror = () => {
      record.status = 'error';
      record.img = null;
      setImageTick((n) => n + 1);
      resolvePromise(null);
    };
    img.src = url;
    return record;
  }, []);

  const loadLayerImagesAsync = React.useCallback(async (turret, cfg) => {
    const urls = getTurretLayerUrls(turret, cfg);
    const keys = ['base', 'underBarrel', 'barrel', 'top'];
    const pairs = await Promise.all(keys.map(async (k) => {
      const rec = ensureImageRecord(urls[k]);
      if (!rec) return [k, null];
      if (rec.status === 'loaded') return [k, rec.img];
      const img = await rec.promise;
      return [k, img];
    }));
    return Object.fromEntries(pairs);
  }, [ensureImageRecord]);

  // Synchronously grab cached layer images for the active turret (triggers background load if missing)
  const activeLayerImages = React.useMemo(() => {
    if (!activeTurret) return { base: null, underBarrel: null, barrel: null, top: null };
    const urls = getTurretLayerUrls(activeTurret, currentConfig);
    return {
      base: ensureImageRecord(urls.base)?.img || null,
      underBarrel: ensureImageRecord(urls.underBarrel)?.img || null,
      barrel: ensureImageRecord(urls.barrel)?.img || null,
      top: ensureImageRecord(urls.top)?.img || null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTurret, currentConfig, ensureImageRecord, imageTick]);

  // Draw the main interactive framing canvas + the 1:1 / 2x export preview canvases
  React.useEffect(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas || !activeTurret || !sceneMeta) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const size = Math.max(260, Math.floor(Math.min(rect.width, rect.height)));
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    // Editor background (preview-only; exported PNGs are always transparent RGBA)
    if (previewBg === 'checker') {
      drawCheckerboard(ctx, size, size, 14);
    } else if (previewBg === 'light') {
      ctx.fillStyle = '#eef2f7';
      ctx.fillRect(0, 0, size, size);
    } else {
      // RimWorld Architect menu button dark slate tone
      ctx.fillStyle = '#1e242d';
      ctx.fillRect(0, 0, size, size);
    }

    // Draw composited turret layers
    drawTurretLayers(ctx, size, size, activeTurret, activeLayerImages, currentConfig);

    // Optional framing guides (never exported)
    if (showGuides) {
      const padPx = Math.round((clamp(autoFitPadding, 0, 30) / 100) * size);
      ctx.save();
      if (padPx > 2) {
        ctx.strokeStyle = previewBg === 'light' ? 'rgba(59, 130, 246, 0.35)' : 'rgba(125, 211, 252, 0.28)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(padPx + 0.5, padPx + 0.5, size - padPx * 2 - 1, size - padPx * 2 - 1);
      }

      // Center crosshair (marks the exact center of the exported icon)
      ctx.strokeStyle = previewBg === 'light' ? 'rgba(15, 23, 42, 0.28)' : 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Turret origin dot (world 0,0)
      const visibleSpan = sceneMeta.defaultSpanTiles / Math.max(0.05, Number(currentConfig.zoom) || 1);
      const tilePx = size / visibleSpan;
      const ox = size / 2 - (Number(currentConfig.centerX) || 0) * tilePx;
      const oy = size / 2 + (Number(currentConfig.centerY) || 0) * tilePx;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox, oy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Render live supersampled output preview onto 64x64 and 128x128 preview canvases
    const rendered = renderSupersampledIconCanvas(activeTurret, activeLayerImages, currentConfig, outputSize);
    for (const [ref, boxSize] of [[preview64Ref, 64], [preview128Ref, 128]]) {
      const pCanvas = ref.current;
      if (!pCanvas) continue;
      if (pCanvas.width !== boxSize || pCanvas.height !== boxSize) {
        pCanvas.width = boxSize;
        pCanvas.height = boxSize;
      }
      const pctx = pCanvas.getContext('2d');
      pctx.clearRect(0, 0, boxSize, boxSize);
      pctx.imageSmoothingEnabled = boxSize >= outputSize ? false : true;
      if ('imageSmoothingQuality' in pctx) pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(rendered, 0, 0, rendered.width, rendered.height, 0, 0, boxSize, boxSize);
    }
  }, [
    activeTurret,
    sceneMeta,
    activeLayerImages,
    currentConfig,
    outputSize,
    previewBg,
    showGuides,
    autoFitPadding,
    imageTick,
  ]);

  // Re-draw on window resize
  React.useEffect(() => {
    const onResize = () => setImageTick((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mouse wheel zoom inside the square composer viewport
  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
      updateCurrentConfig((prev) => ({
        ...prev,
        zoom: Number(clamp((Number(prev.zoom) || 1) * factor, 0.15, 12).toFixed(3)),
      }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [updateCurrentConfig]);

  // Drag-to-pan centerX / centerY directly on the square composer canvas
  const handleMouseDown = (e) => {
    if (e.button !== 0 || !sceneMeta || !editorCanvasRef.current) return;
    const rect = editorCanvasRef.current.getBoundingClientRect();
    const size = Math.max(1, Math.min(rect.width, rect.height));
    const zoom = Math.max(0.05, Number(currentConfig.zoom) || 1);
    const tilePx = size / (sceneMeta.defaultSpanTiles / zoom);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      centerX: Number(currentConfig.centerX) || 0,
      centerY: Number(currentConfig.centerY) || 0,
      tilePx,
    };
  };

  const handleMouseMove = (e) => {
    if (!dragRef.current) return;
    const { startX, startY, centerX, centerY, tilePx } = dragRef.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const nextX = clamp(centerX - dx / tilePx, -30, 30);
    const nextY = clamp(centerY + dy / tilePx, -30, 30);
    updateCurrentConfig((prev) => ({
      ...prev,
      centerX: Number(nextX.toFixed(3)),
      centerY: Number(nextY.toFixed(3)),
    }));
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  // Auto-Fit current turret using pixel alpha bounds
  const handleAutoFitCurrent = async () => {
    if (!currentEntry || !activeTurret) return;
    setWorkingLabel(`Auto-fitting ${currentEntry.displayLabel}...`);
    try {
      const imgs = await loadLayerImagesAsync(activeTurret, currentConfig);
      const fitted = computeAutoFitFraming(activeTurret, imgs, currentConfig, clamp(autoFitPadding, 0, 30) / 100);
      queueConfigUpdate(currentEntry.filePath, fitted);
    } finally {
      setWorkingLabel('');
    }
  };

  // Auto-Fit ALL turrets (each using its single configured mode)
  const handleAutoFitAll = async () => {
    if (allEntries.length === 0) return;
    const padRatio = clamp(autoFitPadding, 0, 30) / 100;
    const nextConfigs = {};
    try {
      for (let i = 0; i < allEntries.length; i++) {
        const entry = allEntries[i];
        setWorkingLabel(`Auto-fitting ${i + 1} / ${allEntries.length}: ${entry.displayLabel}...`);
        const cfg = getConfigForEntry(entry);
        const { mode, turret } = pickSingleModeTurret(entry, cfg.mode);
        if (!turret) continue;
        const imgs = await loadLayerImagesAsync(turret, cfg);
        nextConfigs[entry.filePath] = computeAutoFitFraming(turret, imgs, { ...cfg, mode }, padRatio);
      }
      setConfigsByFile((prev) => ({ ...prev, ...nextConfigs }));
      const res = await api.saveMenuIconConfigs({ configs: nextConfigs });
      const cust = new Set();
      for (const item of res.items || []) {
        if (item.customized) cust.add(item.filePath);
      }
      setCustomizedSet(cust);
      toast?.(`Auto-fitted center & zoom across ${Object.keys(nextConfigs).length} turrets.`, 'good');
    } catch (err) {
      toast?.(err.message, 'bad');
    } finally {
      setWorkingLabel('');
    }
  };

  // Bulk set mode on all dual-mode turrets (Direct OR Indirect — still strictly 1 per turret)
  const handleSetAllDualModes = async (targetMode) => {
    const dualEntries = allEntries.filter((e) => e.hasDualModes);
    if (dualEntries.length === 0) return;
    const patch = {};
    for (const entry of dualEntries) {
      const cfg = getConfigForEntry(entry);
      patch[entry.filePath] = { ...cfg, mode: targetMode };
    }
    setConfigsByFile((prev) => ({ ...prev, ...patch }));
    try {
      const res = await api.saveMenuIconConfigs({ configs: patch });
      const metaMap = {};
      const cust = new Set();
      for (const item of res.items || []) {
        metaMap[item.filePath] = item.icon;
        if (item.customized) cust.add(item.filePath);
      }
      setServerIconMeta(metaMap);
      setCustomizedSet(cust);
      toast?.(`Set all ${dualEntries.length} dual-mode turrets to ${targetMode === 'direct' ? 'Direct' : 'Indirect'} mode.`, 'good');
    } catch (err) {
      toast?.(err.message, 'bad');
    }
  };

  const handleOutputSizeChange = (size) => {
    setOutputSize(size);
    flushSaves({ outputSize: size });
  };

  const handleRemoveDdsChange = (checked) => {
    setRemoveDds(checked);
    flushSaves({ removeDds: checked });
  };

  // Render an array of turret entries into PNG payloads (1 single mode per entry, never both!)
  const renderBatchPayloads = async (entriesToRender) => {
    const items = [];
    for (let i = 0; i < entriesToRender.length; i++) {
      const entry = entriesToRender[i];
      const cfg = getConfigForEntry(entry);
      const { mode, turret } = pickSingleModeTurret(entry, cfg.mode);
      if (!turret) continue;
      setWorkingLabel(`Rendering ${i + 1} / ${entriesToRender.length}: ${entry.displayLabel} (${mode})...`);
      const imgs = await loadLayerImagesAsync(turret, cfg);
      const outCanvas = renderSupersampledIconCanvas(turret, imgs, cfg, outputSize);
      const iconInfo = resolveClientIconInfo(turret, entry.baseName);
      items.push({
        filePath: entry.filePath,
        mode,
        fileName: iconInfo.fileName,
        pngBase64: outCanvas.toDataURL('image/png'),
      });
    }
    return items;
  };

  // Save single or all turrets directly to Common/Textures/Things/Icons
  const handleExportToDisk = async (scope) => {
    const targets = scope === 'one' ? (currentEntry ? [currentEntry] : []) : allEntries;
    if (targets.length === 0) return;
    try {
      await flushSaves({ outputSize, removeDds });
      const renderedItems = await renderBatchPayloads(targets);
      setWorkingLabel(`Writing ${renderedItems.length} PNG(s) to Common/Textures/Things/Icons...`);
      const res = await api.exportMenuIcons({
        items: renderedItems.map(({ filePath, mode, pngBase64 }) => ({ filePath, mode, pngBase64 })),
        destination: 'disk',
        removeDds,
      });
      await refreshServerIcons();
      setDiskRev((n) => n + 1);
      const ddsNote = res.removedDds?.length ? ` (removed ${res.removedDds.length} stale .dds)` : '';
      if (res.count === 1) {
        const w = res.written[0];
        toast?.(`Saved ${w.relPath} (${w.width}×${w.height}, ${w.mode} mode)${ddsNote}.`, 'good');
      } else {
        toast?.(`Exported ${res.count} MenuIcons to Common/Textures/Things/Icons${ddsNote}.`, 'good');
      }
    } catch (err) {
      toast?.(err.message, 'bad');
    } finally {
      setWorkingLabel('');
    }
  };

  // Download single PNG or all-turrets ZIP in browser
  const handleBrowserDownload = async (scope) => {
    if (scope === 'one') {
      if (!currentEntry) return;
      try {
        await flushSaves({ outputSize, removeDds });
        const [item] = await renderBatchPayloads([currentEntry]);
        if (!item) return;
        const a = document.createElement('a');
        a.href = item.pngBase64;
        a.download = item.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast?.(`Downloaded ${item.fileName} (${item.mode} mode).`, 'good');
      } catch (err) {
        toast?.(err.message, 'bad');
      } finally {
        setWorkingLabel('');
      }
      return;
    }

    try {
      await flushSaves({ outputSize, removeDds });
      const renderedItems = await renderBatchPayloads(allEntries);
      setWorkingLabel(`Packing ${renderedItems.length} MenuIcons into ZIP...`);
      const blob = await api.exportMenuIconsZip({
        items: renderedItems.map(({ filePath, mode, pngBase64 }) => ({ filePath, mode, pngBase64 })),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'AMC_MenuIcons.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast?.(`Downloaded AMC_MenuIcons.zip (${renderedItems.length} icons, 1 mode per turret).`, 'good');
    } catch (err) {
      toast?.(err.message, 'bad');
    } finally {
      setWorkingLabel('');
    }
  };

  const toggleFolder = (folder) => {
    setCollapsedFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  };

  const dualCount = React.useMemo(() => allEntries.filter((e) => e.hasDualModes).length, [allEntries]);
  const dualIndirectCount = React.useMemo(
    () => allEntries.filter((e) => e.hasDualModes && getConfigForEntry(e).mode === 'indirect').length,
    [allEntries, getConfigForEntry],
  );
  const ddsTotalCount = React.useMemo(
    () => Object.values(serverIconMeta).filter((m) => m?.existsDds).length,
    [serverIconMeta],
  );

  const isMultiBase = Boolean(
    activeTurret?.textures?.building && /Base\/[MU]?[0-9]/i.test(activeTurret.textures.building),
  );
  const visibleSpanTiles = sceneMeta
    ? (sceneMeta.defaultSpanTiles / Math.max(0.05, Number(currentConfig.zoom) || 1))
    : 0;

  return (
    <div className="tex-inspector-layout menu-icon-layout">
      {/* LEFT SIDEBAR: 43 Unique Turrets (1 Icon per Turret) */}
      <aside className="panel tex-sidebar">
        <div className="panel-head">
          <h2>Turret Icons</h2>
          <span className="spacer" />
          <span className="muted" style={{ fontSize: 11.5 }}>
            {allEntries.length} Icons
          </span>
        </div>

        <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)' }}>
          <div className="search" style={{ minWidth: 0, padding: '5px 10px' }}>
            <Icon name="search" />
            <input
              type="text"
              placeholder="Filter turrets or icons..."
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="tex-file-tree">
          {entriesByFolder.map(([folder, list]) => {
            const collapsed = Boolean(collapsedFolders[folder]);
            return (
              <div key={folder} className="tex-folder-group">
                <button
                  type="button"
                  className="tex-folder-header"
                  onClick={() => toggleFolder(folder)}
                >
                  <span className="tex-folder-caret">{collapsed ? '▸' : '▾'}</span>
                  <strong>{folder}</strong>
                  <span className="spacer" />
                  <span className="pill">{list.length}</span>
                </button>
                {!collapsed && (
                  <ul className="tex-file-list">
                    {list.map((entry) => {
                      const active = entry.filePath === currentEntry?.filePath;
                      const cfg = getConfigForEntry(entry);
                      const { mode, turret } = pickSingleModeTurret(entry, cfg.mode);
                      const iconInfo = resolveClientIconInfo(turret, entry.baseName);
                      const isCustom = customizedSet.has(entry.filePath);
                      const srvMeta = serverIconMeta[entry.filePath];
                      const missingDisk = srvMeta && !srvMeta.existsPng;
                      return (
                        <li key={entry.filePath}>
                          <button
                            type="button"
                            className={`tex-file-item${active ? ' active' : ''}`}
                            onClick={() => setSelectedFilePath(entry.filePath)}
                          >
                            <div className="tex-file-main">
                              <span className="tex-file-name">
                                {isCustom && (
                                  <span
                                    title="Custom framing saved"
                                    style={{ color: 'var(--accent)', marginRight: 5 }}
                                  >
                                    ●
                                  </span>
                                )}
                                {entry.displayLabel}
                              </span>
                              {entry.hasDualModes ? (
                                <Pill
                                  tone={mode === 'direct' ? 'mint' : 'lilac'}
                                  title={`Dual-mode turret — exporting ${mode} mode only`}
                                >
                                  {mode === 'direct' ? 'Direct' : 'Indirect'}
                                </Pill>
                              ) : mode === 'indirect' ? (
                                <Pill tone="peach" title="Indirect-only turret">Ind</Pill>
                              ) : null}
                            </div>
                            <div className="tex-file-sub mono" style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                              <span>{iconInfo.fileName}</span>
                              {missingDisk && <span style={{ color: 'var(--warn)', fontWeight: 600 }}>new</span>}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* RIGHT WORKSPACE */}
      <section className="panel tex-workspace menu-icon-workspace">
        {/* Global Batch Export & Output Settings Bar */}
        <div className="icon-batch-bar">
          <div className="row" style={{ gap: 8 }}>
            <strong style={{ fontSize: 12, color: 'var(--ink-soft)', textTransform: 'uppercase' }}>
              Output Size:
            </strong>
            <div className="mode-switch" role="group" aria-label="Icon output size">
              {OUTPUT_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={outputSize === sz}
                  className={outputSize === sz ? 'live' : ''}
                  onClick={() => handleOutputSizeChange(sz)}
                  style={{ padding: '3px 10px', fontSize: 12 }}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          {dualCount > 0 && (
            <div className="row" style={{ gap: 6 }}>
              <span className="muted" style={{ fontSize: 12 }} title="Dual-mode turrets export strictly one mode at a time">
                Dual-Mode ({dualCount - dualIndirectCount}D / {dualIndirectCount}I):
              </span>
              <Button small onClick={() => handleSetAllDualModes('direct')} title="Set all dual-mode turrets to Direct Fire mode">
                All Dual → Direct
              </Button>
              <Button small onClick={() => handleSetAllDualModes('indirect')} title="Set all dual-mode turrets to Indirect Fire mode">
                All Dual → Indirect
              </Button>
            </div>
          )}

          <Button
            icon="target"
            small
            disabled={Boolean(workingLabel)}
            onClick={handleAutoFitAll}
            title="Scan opaque pixels and auto-fit center & zoom across all 43 turrets"
          >
            Auto-Fit All ({allEntries.length})
          </Button>

          <label
            className="tex-check"
            title="RimWorld DDS texture loaders prefer .dds over .png if a stale .dds exists alongside the updated .png"
          >
            <input
              type="checkbox"
              checked={removeDds}
              onChange={(e) => handleRemoveDdsChange(e.target.checked)}
            />
            <span style={{ fontSize: 12 }}>
              Delete stale <code>.dds</code> on save{ddsTotalCount ? ` (${ddsTotalCount})` : ''}
            </span>
          </label>

          <span className="spacer" />

          <Button
            icon="download"
            small
            disabled={Boolean(workingLabel) || allEntries.length === 0}
            onClick={() => handleBrowserDownload('all')}
            title="Render all turrets (one mode each) and download as AMC_MenuIcons.zip"
          >
            Download All (.zip)
          </Button>
          <Button
            icon="inject"
            variant="success"
            small
            disabled={Boolean(workingLabel) || allEntries.length === 0}
            onClick={() => handleExportToDisk('all')}
            title="Render all turrets (one mode each, never both) and write directly to Common/Textures/Things/Icons"
          >
            Save All ({allEntries.length}) to Icons Folder
          </Button>
        </div>

        {currentEntry && activeTurret && sceneMeta && activeIconInfo ? (
          <>
            {/* Selected Turret Header + Mode Switch + Individual Export */}
            <div className="panel-head tex-workspace-head">
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <h2 style={{ fontSize: 15 }}>{currentEntry.displayLabel}</h2>
                  <span className="mono muted">{activeTurret.defName}</span>
                  <Pill tone="blue">{currentEntry.folder}</Pill>
                </div>
                <div className="mono muted" style={{ fontSize: 11.5 }}>
                  Target: <strong style={{ color: 'var(--ink)' }}>{activeIconInfo.relPath}</strong>
                  {' · '}Source XML: {currentEntry.filePath}
                </div>
              </div>

              <span className="spacer" />

              {/* Strictly One Mode at a Time Selector */}
              <div className="row" style={{ gap: 6 }}>
                <span className="muted" style={{ fontSize: 12 }}>Export Mode:</span>
                {currentEntry.hasDualModes ? (
                  <div className="mode-switch" role="radiogroup" aria-label="Export mode for this turret">
                    <button
                      type="button"
                      aria-pressed={activeMode === 'direct'}
                      className={activeMode === 'direct' ? 'live' : ''}
                      onClick={() => updateCurrentConfig({ mode: 'direct' })}
                      title="Use Direct Fire textures when exporting this turret's MenuIcon"
                    >
                      Direct Mode
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeMode === 'indirect'}
                      className={activeMode === 'indirect' ? 'sandbox' : ''}
                      onClick={() => updateCurrentConfig({ mode: 'indirect' })}
                      title="Use Indirect Fire textures when exporting this turret's MenuIcon"
                    >
                      Indirect Mode
                    </button>
                  </div>
                ) : (
                  <Pill tone={activeMode === 'indirect' ? 'peach' : 'mint'}>
                    {activeMode === 'indirect' ? 'Indirect Only' : 'Direct Only'}
                  </Pill>
                )}
              </div>

              <Button
                icon="download"
                small
                disabled={Boolean(workingLabel)}
                onClick={() => handleBrowserDownload('one')}
                title={`Download ${activeIconInfo.fileName} (${outputSize}×${outputSize})`}
              >
                Download PNG
              </Button>
              <Button
                icon="check"
                variant="primary"
                small
                disabled={Boolean(workingLabel)}
                onClick={() => handleExportToDisk('one')}
                title={`Write ${activeIconInfo.relPath} directly on disk (${activeMode} mode)`}
              >
                Save Icon to Mod
              </Button>
            </div>

            {/* Main Split Body: Interactive Square Viewport (Left) + Preview & Controls (Right) */}
            <div className="icon-composer-grid">
              {/* LEFT: Interactive Drag/Zoom Square Framing Canvas */}
              <div className="icon-stage-col">
                <div className="icon-stage-toolbar">
                  <span className="muted" style={{ fontSize: 12 }}>Backdrop:</span>
                  <div className="mode-switch" role="group" aria-label="Preview backdrop">
                    <button
                      type="button"
                      aria-pressed={previewBg === 'rimworld'}
                      onClick={() => setPreviewBg('rimworld')}
                      style={{ padding: '2px 9px', fontSize: 11.5 }}
                    >
                      Architect Dark
                    </button>
                    <button
                      type="button"
                      aria-pressed={previewBg === 'checker'}
                      onClick={() => setPreviewBg('checker')}
                      style={{ padding: '2px 9px', fontSize: 11.5 }}
                    >
                      Checkerboard
                    </button>
                    <button
                      type="button"
                      aria-pressed={previewBg === 'light'}
                      onClick={() => setPreviewBg('light')}
                      style={{ padding: '2px 9px', fontSize: 11.5 }}
                    >
                      Light
                    </button>
                  </div>

                  <label className="tex-check" style={{ marginLeft: 6 }}>
                    <input
                      type="checkbox"
                      checked={showGuides}
                      onChange={(e) => setShowGuides(e.target.checked)}
                    />
                    <span style={{ fontSize: 12 }}>Framing Guides</span>
                  </label>

                  <span className="spacer" />
                  <span className="muted mono" style={{ fontSize: 11 }}>
                    Drag to pan · Scroll to zoom
                  </span>
                </div>

                <div className="icon-stage-body">
                  <div
                    ref={wrapRef}
                    className="icon-square-wrap"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                  >
                    <canvas ref={editorCanvasRef} className="icon-square-canvas" />
                  </div>
                </div>

                <div className="tex-footer">
                  <div className="tex-meta-item">
                    <span className="muted">Footprint:</span>{' '}
                    <strong className="mono">{sceneMeta.footprintSize[0]}×{sceneMeta.footprintSize[1]}</strong>
                  </div>
                  <div className="tex-meta-item">
                    <span className="muted">Visible Span:</span>{' '}
                    <strong className="mono">{visibleSpanTiles.toFixed(2)}×{visibleSpanTiles.toFixed(2)} tiles</strong>
                  </div>
                  <div className="tex-meta-item">
                    <span className="muted">Export PNG:</span>{' '}
                    <strong className="mono">{outputSize}×{outputSize} RGBA (transparent)</strong>
                  </div>
                  {workingLabel && (
                    <div className="tex-meta-item" style={{ marginLeft: 'auto', color: 'var(--accent-ink)', fontWeight: 600 }}>
                      {workingLabel}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: Actual-Size Comparison + Framing & Layer Controls */}
              <div className="icon-controls-col">
                {/* 1. Live Output vs Existing Disk Icon Comparison */}
                <div className="section slate" style={{ marginBottom: 12 }}>
                  <h3>Icon Comparison ({activeIconInfo.fileName})</h3>
                  <div className="icon-compare-row">
                    <div className="icon-preview-box">
                      <div className="icon-preview-frame" data-bg={previewBg} style={{ width: 64, height: 64 }}>
                        <canvas ref={preview64Ref} style={{ width: 64, height: 64, display: 'block' }} />
                      </div>
                      <div className="icon-preview-caption">New (64px UI)</div>
                    </div>

                    <div className="icon-preview-box">
                      <div className="icon-preview-frame" data-bg={previewBg} style={{ width: 96, height: 96 }}>
                        <canvas ref={preview128Ref} style={{ width: 96, height: 96, display: 'block' }} />
                      </div>
                      <div className="icon-preview-caption">New ({outputSize}×{outputSize})</div>
                    </div>

                    <div className="icon-preview-box">
                      <div className="icon-preview-frame" data-bg={previewBg} style={{ width: 96, height: 96 }}>
                        {activeIconInfo.existsPng ? (
                          <img
                            key={`${activeIconInfo.texPath}-${diskRev}`}
                            src={`/api/texture?texPath=${encodeURIComponent(activeIconInfo.texPath)}&t=${diskRev}`}
                            alt={activeIconInfo.fileName}
                            style={{ width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'auto' }}
                          />
                        ) : (
                          <span className="muted" style={{ fontSize: 11 }}>Missing</span>
                        )}
                      </div>
                      <div className="icon-preview-caption">
                        Current on Disk
                        {activeIconInfo.existsDds && (
                          <Pill tone="butter" title="A companion .dds file exists in Common/Textures/Things/Icons">.dds</Pill>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Center & Zoom Framing */}
                <div className="section blue" style={{ marginBottom: 12 }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Center & Zoom Framing</span>
                    <span className="spacer" />
                    <Button icon="target" small variant="primary" onClick={handleAutoFitCurrent}>
                      Auto-Fit Turret
                    </Button>
                    <Button icon="revert" small onClick={resetCurrentConfig} title="Reset this turret to default framing">
                      Reset
                    </Button>
                  </h3>

                  <div className="icon-slider-stack">
                    {/* Zoom */}
                    <div className="icon-slider-row">
                      <label>
                        Zoom Scale
                        <span className="muted mono">({visibleSpanTiles.toFixed(2)} tiles)</span>
                      </label>
                      <input
                        type="range"
                        min={0.2}
                        max={5}
                        step={0.02}
                        value={clamp(Number(currentConfig.zoom) || 1, 0.2, 5)}
                        onChange={(e) => updateCurrentConfig({ zoom: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        className="icon-num-input"
                        step={0.05}
                        min={0.05}
                        max={20}
                        value={currentConfig.zoom}
                        onChange={(e) => updateCurrentConfig({ zoom: clamp(Number(e.target.value) || 1, 0.05, 20) })}
                      />
                    </div>

                    {/* Center X */}
                    <div className="icon-slider-row">
                      <label>
                        Center X (tiles)
                        <button
                          type="button"
                          className="link-toggle"
                          style={{ padding: '0 6px', fontSize: 10.5 }}
                          onClick={() => updateCurrentConfig({ centerX: 0 })}
                          title="Snap horizontal center to 0"
                        >
                          0
                        </button>
                      </label>
                      <input
                        type="range"
                        min={-8}
                        max={8}
                        step={0.05}
                        value={clamp(Number(currentConfig.centerX) || 0, -8, 8)}
                        onChange={(e) => updateCurrentConfig({ centerX: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        className="icon-num-input"
                        step={0.05}
                        value={currentConfig.centerX}
                        onChange={(e) => updateCurrentConfig({ centerX: clamp(Number(e.target.value) || 0, -50, 50) })}
                      />
                    </div>

                    {/* Center Y */}
                    <div className="icon-slider-row">
                      <label>
                        Center Y (tiles)
                        <button
                          type="button"
                          className="link-toggle"
                          style={{ padding: '0 6px', fontSize: 10.5 }}
                          onClick={() => updateCurrentConfig({ centerY: 0 })}
                          title="Snap vertical center to 0"
                        >
                          0
                        </button>
                      </label>
                      <input
                        type="range"
                        min={-8}
                        max={8}
                        step={0.05}
                        value={clamp(Number(currentConfig.centerY) || 0, -8, 8)}
                        onChange={(e) => updateCurrentConfig({ centerY: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        className="icon-num-input"
                        step={0.05}
                        value={currentConfig.centerY}
                        onChange={(e) => updateCurrentConfig({ centerY: clamp(Number(e.target.value) || 0, -50, 50) })}
                      />
                    </div>

                    {/* Auto-Fit Margin */}
                    <div className="icon-slider-row">
                      <label>Auto-Fit Margin (%)</label>
                      <input
                        type="range"
                        min={0}
                        max={22}
                        step={1}
                        value={autoFitPadding}
                        onChange={(e) => setAutoFitPadding(Number(e.target.value))}
                      />
                      <input
                        type="number"
                        className="icon-num-input"
                        min={0}
                        max={30}
                        step={1}
                        value={autoFitPadding}
                        onChange={(e) => setAutoFitPadding(clamp(Number(e.target.value) || 0, 0, 30))}
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Orientation & Visible Texture Layers */}
                <div className="section">
                  <h3>Orientation & Texture Layers</h3>

                  <div className="icon-slider-stack" style={{ marginBottom: 12 }}>
                    <div className="icon-slider-row">
                      <label>Head Rotation (°)</label>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={1}
                        value={Number(currentConfig.rotation) || 0}
                        onChange={(e) => updateCurrentConfig({ rotation: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        className="icon-num-input"
                        min={0}
                        max={360}
                        step={5}
                        value={currentConfig.rotation}
                        onChange={(e) => updateCurrentConfig({ rotation: clamp(Number(e.target.value) || 0, 0, 360) })}
                      />
                    </div>

                    <div className="row" style={{ gap: 5 }}>
                      {[
                        { deg: 0, label: '0° N (Up)' },
                        { deg: 45, label: '45° NE' },
                        { deg: 90, label: '90° E' },
                        { deg: 180, label: '180° S' },
                        { deg: 270, label: '270° W' },
                        { deg: 315, label: '315° NW' },
                      ].map((p) => (
                        <button
                          key={p.deg}
                          type="button"
                          className="chip"
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          aria-pressed={Number(currentConfig.rotation) === p.deg}
                          onClick={() => updateCurrentConfig({ rotation: p.deg })}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="icon-layers-list">
                    <label className="tex-check">
                      <input
                        type="checkbox"
                        checked={Boolean(currentConfig.layers?.base)}
                        onChange={(e) => updateCurrentConfig({ layers: { base: e.target.checked } })}
                      />
                      <span>1. Base ({sceneMeta.baseDrawSize[0]}×{sceneMeta.baseDrawSize[1]})</span>
                      <span className="mono muted" style={{ marginLeft: 'auto' }}>
                        {activeTurret.textures?.building || 'none'}
                      </span>
                    </label>

                    <label className={`tex-check${!activeTurret.barrel?.underGraphic?.texPath ? ' disabled' : ''}`}>
                      <input
                        type="checkbox"
                        checked={Boolean(currentConfig.layers?.underBarrel)}
                        disabled={!activeTurret.barrel?.underGraphic?.texPath}
                        onChange={(e) => updateCurrentConfig({ layers: { underBarrel: e.target.checked } })}
                      />
                      <span>2. Under-Barrel</span>
                      <span className="mono muted" style={{ marginLeft: 'auto' }}>
                        {activeTurret.barrel?.underGraphic?.texPath || '—'}
                      </span>
                    </label>

                    <label className={`tex-check${!activeTurret.barrel?.graphic?.texPath ? ' disabled' : ''}`}>
                      <input
                        type="checkbox"
                        checked={Boolean(currentConfig.layers?.barrel)}
                        disabled={!activeTurret.barrel?.graphic?.texPath}
                        onChange={(e) => updateCurrentConfig({ layers: { barrel: e.target.checked } })}
                      />
                      <span>
                        {sceneMeta.drawOnTop ? '4. Barrel (On Top)' : '3. Barrel'} ({sceneMeta.barrelDrawSize[0]}×{sceneMeta.barrelDrawSize[1]})
                      </span>
                      <span className="mono muted" style={{ marginLeft: 'auto' }}>
                        {activeTurret.barrel?.graphic?.texPath || '—'}
                      </span>
                    </label>

                    <label className="tex-check">
                      <input
                        type="checkbox"
                        checked={Boolean(currentConfig.layers?.top)}
                        onChange={(e) => updateCurrentConfig({ layers: { top: e.target.checked } })}
                      />
                      <span>
                        {sceneMeta.drawOnTop ? '3. Turret Top' : '4. Turret Top'} ({sceneMeta.topDrawSize[0]}×{sceneMeta.topDrawSize[1]})
                      </span>
                      <span className="mono muted" style={{ marginLeft: 'auto' }}>
                        {activeTurret.textures?.weapon || 'none'}
                      </span>
                    </label>
                  </div>

                  {(isMultiBase || sceneMeta.spinFrameCount > 1) && (
                    <div className="row" style={{ marginTop: 10, gap: 12 }}>
                      {isMultiBase && (
                        <label className="row" style={{ gap: 6, fontSize: 12 }}>
                          <span className="muted">Base Facing:</span>
                          <select
                            value={currentConfig.baseFacing || 'north'}
                            onChange={(e) => updateCurrentConfig({ baseFacing: e.target.value })}
                            style={{ padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line-strong)' }}
                          >
                            <option value="north">North</option>
                            <option value="east">East</option>
                            <option value="south">South</option>
                            <option value="west">West</option>
                          </select>
                        </label>
                      )}
                      {sceneMeta.spinFrameCount > 1 && (
                        <label className="row" style={{ gap: 6, fontSize: 12 }}>
                          <span className="muted">Barrel Frame:</span>
                          <select
                            value={currentConfig.barrelFrame || 0}
                            onChange={(e) => updateCurrentConfig({ barrelFrame: Number(e.target.value) })}
                            style={{ padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line-strong)' }}
                          >
                            {Array.from({ length: sceneMeta.spinFrameCount }, (_, idx) => (
                              <option key={idx} value={idx}>Frame #{idx + 1}</option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="empty">Select a turret on the left to configure and export its MenuIcon.</div>
        )}
      </section>
    </div>
  );
}
