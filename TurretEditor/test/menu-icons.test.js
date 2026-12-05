import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFixture, startApp } from './helpers.js';
import {
  buildTurretIconEntries,
  pickSingleModeTurret,
  resolveClientIconInfo,
  getTurretSceneMeta,
} from '../ui/src/menuIconRenderer.js';

/** Build a minimal valid RGBA PNG buffer of size width x height for testing exports. */
function makeTinyPng(width = 64, height = 64) {
  const crcTable = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c;
    }
    return t;
  })();
  const crc32 = (buf) => {
    let c = -1;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  // Each scanline: 1 filter byte (0) + width * 4 RGBA bytes
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const px = row + 1 + x * 4;
      raw[px] = 120;
      raw[px + 1] = 140;
      raw[px + 2] = 160;
      raw[px + 3] = 255;
    }
  }
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test('MenuIcon Builder API, persistence, and single-mode export enforcement', async (t) => {
  const fixture = makeFixture();
  // Seed one Graphic_Multi _north.png texture in the throwaway fixture to verify /api/texture fallback
  const mstaDir = fixture.file('Common/Textures/Things/Building/5x5Base');
  fs.mkdirSync(mstaDir, { recursive: true });
  fs.writeFileSync(path.join(mstaDir, 'M152mmMsta_north.png'), makeTinyPng(64, 64));

  const app = await startApp();
  t.after(async () => { await app.close(); fixture.cleanup(); });
  await app.post('/api/extract');

  await t.test('GET /api/texture resolves Graphic_Multi _north.png textures', async () => {
    const res = await app.fastify.inject({
      method: 'GET',
      url: '/api/texture?texPath=Things%2FBuilding%2F5x5Base%2FM152mmMsta',
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'image/png');
  });

  await t.test('GET /api/menu-icons groups dual-mode XMLs into 1 unique MenuIcon entry per turret', async () => {
    const { status, body } = await app.get('/api/menu-icons');
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.count, 43);

    // Every entry maps to a distinct icon fileName in Common/Textures/Things/Icons
    const fileNames = body.items.map((i) => i.icon.fileName);
    assert.equal(new Set(fileNames).size, body.items.length, 'no duplicate MenuIcon filenames');

    const naval = body.items.find((i) => i.xmlFileName === '127mmMark16.xml');
    assert.ok(naval);
    assert.equal(naval.hasDualModes, true);
    assert.equal(naval.icon.fileName, 'M127mmMark16_MenuIcon.png');
    assert.equal(naval.icon.relPath, 'Common/Textures/Things/Icons/M127mmMark16_MenuIcon.png');
    assert.equal(naval.config.mode, 'direct');

    const karl = body.items.find((i) => i.xmlFileName === '600mmKarlGerat.xml');
    assert.ok(karl);
    assert.equal(karl.hasDirect, false);
    assert.equal(karl.hasIndirect, true);
    assert.equal(karl.config.mode, 'indirect');
    assert.equal(karl.icon.fileName, 'M600mmKarlGerat_MenuIcon.png');
  });

  await t.test('PUT /api/menu-icons/configs persists per-turret center, zoom & mode across XML re-extraction', async () => {
    const { body: initial } = await app.get('/api/menu-icons');
    const naval = initial.items.find((i) => i.xmlFileName === '127mmMark16.xml');

    const { status, body: updated } = await app.put('/api/menu-icons/configs', {
      configs: {
        [naval.filePath]: {
          mode: 'indirect',
          centerX: 0.25,
          centerY: 1.45,
          zoom: 1.85,
          rotation: 0,
          layers: { base: false, underBarrel: true, barrel: true, top: true },
        },
      },
      settings: { outputSize: 128, removeDds: true },
    });
    assert.equal(status, 200);
    assert.equal(updated.updated, 1);
    assert.equal(updated.settings.outputSize, 128);
    assert.equal(updated.settings.removeDds, true);

    // Re-extract XML and verify menu_icon_configs survived
    await app.post('/api/extract');
    const { body: afterExtract } = await app.get('/api/menu-icons');
    const navalAfter = afterExtract.items.find((i) => i.xmlFileName === '127mmMark16.xml');
    assert.equal(navalAfter.customized, true);
    assert.equal(navalAfter.config.mode, 'indirect');
    assert.equal(navalAfter.config.centerX, 0.25);
    assert.equal(navalAfter.config.centerY, 1.45);
    assert.equal(navalAfter.config.zoom, 1.85);
    assert.equal(navalAfter.config.layers.base, false);
    assert.equal(navalAfter.activeDefName, 'Turret_127mmMark16_indirect_Base');
  });

  await t.test('POST /api/menu-icons/export writes individual turret icon with proper name and optional .dds cleanup', async () => {
    const { body: list } = await app.get('/api/menu-icons');
    const naval = list.items.find((i) => i.xmlFileName === '127mmMark16.xml');
    const pngBase64 = `data:image/png;base64,${makeTinyPng(128, 128).toString('base64')}`;

    // Seed a stale .dds companion file to verify optional cleanup
    const iconsDir = fixture.file('Common/Textures/Things/Icons');
    fs.mkdirSync(iconsDir, { recursive: true });
    fs.writeFileSync(path.join(iconsDir, 'M127mmMark16_MenuIcon.dds'), Buffer.from('DDS '));

    const { status, body } = await app.post('/api/menu-icons/export', {
      items: [{ filePath: naval.filePath, mode: 'indirect', pngBase64 }],
      destination: 'disk',
      removeDds: true,
    });
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.count, 1);
    assert.equal(body.written[0].fileName, 'M127mmMark16_MenuIcon.png');
    assert.equal(body.written[0].relPath, 'Common/Textures/Things/Icons/M127mmMark16_MenuIcon.png');
    assert.equal(body.written[0].width, 128);
    assert.equal(body.removedDds.length, 1);
    assert.equal(fixture.exists('Common/Textures/Things/Icons/M127mmMark16_MenuIcon.png'), true);
    assert.equal(fixture.exists('Common/Textures/Things/Icons/M127mmMark16_MenuIcon.dds'), false);
  });

  await t.test('POST /api/menu-icons/export rejects exporting both direct and indirect for the same turret', async () => {
    const { body: list } = await app.get('/api/menu-icons');
    const naval = list.items.find((i) => i.xmlFileName === '127mmMark16.xml');
    const pngBase64 = makeTinyPng(64, 64).toString('base64');

    const { status, body } = await app.post('/api/menu-icons/export', {
      items: [
        { filePath: naval.filePath, mode: 'direct', pngBase64 },
        { filePath: naval.filePath, mode: 'indirect', pngBase64 },
      ],
    });
    assert.equal(status, 400);
    assert.equal(body.ok, false);
    assert.match(body.error, /never both/i);

    // Also reject invalid mode for a single-mode turret (e.g. indirect on 20mmFlak38)
    const flak = list.items.find((i) => i.xmlFileName === '20mmFlak38.xml');
    const badMode = await app.post('/api/menu-icons/export', {
      items: [{ filePath: flak.filePath, mode: 'indirect', pngBase64 }],
    });
    assert.equal(badMode.status, 400);
    assert.equal(badMode.body.ok, false);
  });

  await t.test('POST /api/menu-icons/export exports all 43 turrets (one mode each) to disk and as a ZIP archive', async () => {
    const { body: list } = await app.get('/api/menu-icons');
    const pngBase64 = makeTinyPng(64, 64).toString('base64');
    const batchItems = list.items.map((item) => ({
      filePath: item.filePath,
      mode: item.config.mode,
      pngBase64,
    }));

    const diskRes = await app.post('/api/menu-icons/export', {
      items: batchItems,
      destination: 'disk',
    });
    assert.equal(diskRes.status, 200);
    assert.equal(diskRes.body.count, 43);
    assert.equal(fixture.exists('Common/Textures/Things/Icons/M20mmFlak38_MenuIcon.png'), true);
    assert.equal(fixture.exists('Common/Textures/Things/Icons/U127mmMark16_MenuIcon.png'), true);

    const zipRes = await app.fastify.inject({
      method: 'POST',
      url: '/api/menu-icons/export',
      payload: { items: batchItems, destination: 'zip' },
    });
    assert.equal(zipRes.statusCode, 200);
    assert.equal(zipRes.headers['content-type'], 'application/zip');
    assert.equal(zipRes.rawPayload.readUInt32LE(0), 0x04034b50); // ZIP PK\x03\x04 magic
  });

  await t.test('pure renderer helpers group entries and enforce single-mode selection cleanly', async () => {
    const { body } = await app.get('/api/turrets');
    const entries = buildTurretIconEntries(body.turrets);
    assert.equal(entries.length, 43);

    const gvozdika = entries.find((e) => e.xmlFileName === '122mmGvozdika.xml');
    assert.equal(gvozdika.hasDualModes, true);
    assert.equal(pickSingleModeTurret(gvozdika, 'direct').turret.defName, 'Turret_122mmGvozdika_Base');
    assert.equal(pickSingleModeTurret(gvozdika, 'indirect').turret.defName, 'Turret_122mmGvozdika_indirect_Base');

    const karl = entries.find((e) => e.xmlFileName === '600mmKarlGerat.xml');
    assert.equal(pickSingleModeTurret(karl, 'direct').mode, 'indirect', 'falls back to sole available mode');

    const info = resolveClientIconInfo(gvozdika.direct, gvozdika.baseName);
    assert.equal(info.fileName, 'M122mmGvozdika_MenuIcon.png');

    const meta = getTurretSceneMeta(gvozdika.direct);
    assert.ok(meta.defaultSpanTiles > 0);
    assert.ok(meta.topDrawSize[0] > 0);
  });
});
