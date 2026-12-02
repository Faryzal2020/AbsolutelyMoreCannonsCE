#!/usr/bin/env node
/**
 * Zero-dependency AMC Layering PNG Compositor for the Interactive Encyclopedia.
 *
 * Reads docs/data/turrets_data.json and composites each turret heading North (0°)
 * using the exact AMC Layering order and world-tile geometry from CompTurretBarrel.cs
 * and TurretEditor/ui/src/components/TextureInspector.jsx:
 *   Bottom -> Top: Base (0°) -> UnderBarrel (-90°) -> Barrel(s) (-90°) -> Top (-90°)
 *   (or Barrel(s) above Top when drawOnTop === true).
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_DIR = path.resolve(__dirname, '..');
const MOD_ROOT = path.resolve(SITE_DIR, '..');
const TEXTURES_DIR = path.join(MOD_ROOT, 'Common', 'Textures');
const DATA_JSON_PATH = path.join(SITE_DIR, 'data', 'turrets_data.json');
const OUTPUT_DIR = path.join(SITE_DIR, 'images', 'extracted');

const OUT_SIZE = 512;
const MARGIN_RATIO = 1.08; // 4% margin each side

// ============================================================================
// Pure-JS PNG Decoder & Encoder (supports color types 0, 2, 3, 4, 6; 8-bit)
// ============================================================================

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Not a PNG file: ${filePath}`);
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunk = buf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === 'PLTE') {
      palette = chunk;
    } else if (type === 'tRNS') {
      trns = chunk;
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, interlace=${interlace}) in ${filePath}`);
  }

  const channelsByType = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = channelsByType[colorType];
  if (!bpp) {
    throw new Error(`Unsupported PNG colorType=${colorType} in ${filePath}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[prevStart + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[prevStart + x - bpp] : 0;

      let out;
      if (filter === 0) out = val;
      else if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 0xff;
      else throw new Error(`Invalid PNG filter ${filter} in ${filePath}`);

      recon[rowStart + x] = out;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (colorType === 6) {
    rgba.set(recon);
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  } else if (colorType === 4) {
    for (let i = 0, j = 0; i < recon.length; i += 2, j += 4) {
      const g = recon[i];
      rgba[j] = g;
      rgba[j + 1] = g;
      rgba[j + 2] = g;
      rgba[j + 3] = recon[i + 1];
    }
  } else if (colorType === 0) {
    for (let i = 0, j = 0; i < recon.length; i++, j += 4) {
      const g = recon[i];
      rgba[j] = g;
      rgba[j + 1] = g;
      rgba[j + 2] = g;
      rgba[j + 3] = 255;
    }
  } else if (colorType === 3 && palette) {
    for (let i = 0, j = 0; i < recon.length; i++, j += 4) {
      const idx = recon[i];
      rgba[j] = palette[idx * 3] || 0;
      rgba[j + 1] = palette[idx * 3 + 1] || 0;
      rgba[j + 2] = palette[idx * 3 + 2] || 0;
      rgba[j + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
    }
  }

  // Compute tight non-transparent pixel bounding box (alpha > 32), ignoring isolated 1-2px edge export artifacts
  const rowHas = new Uint8Array(height);
  const colHas = new Uint8Array(width);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[rowOff + x * 4 + 3] > 32) {
        rowHas[y] = 1;
        colHas[x] = 1;
      }
    }
  }
  // Suppress isolated 1-2px artifact lines at the outermost 2px border if separated by >= 8 blank rows/cols
  const stripBorderNoise = (arr) => {
    const n = arr.length;
    for (let i = 0; i < Math.min(3, n); i++) {
      if (arr[i]) {
        let gap = 0;
        for (let k = i + 1; k < Math.min(n, i + 12); k++) {
          if (!arr[k]) gap++; else break;
        }
        if (gap >= 8) arr[i] = 0;
      }
    }
    for (let i = n - 1; i >= Math.max(0, n - 3); i--) {
      if (arr[i]) {
        let gap = 0;
        for (let k = i - 1; k >= Math.max(0, i - 12); k--) {
          if (!arr[k]) gap++; else break;
        }
        if (gap >= 8) arr[i] = 0;
      }
    }
  };
  stripBorderNoise(rowHas);
  stripBorderNoise(colHas);

  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let x = 0; x < width; x++) {
    if (colHas[x]) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
  }
  for (let y = 0; y < height; y++) {
    if (rowHas[y]) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }

  const hasPixels = maxX >= minX && maxY >= minY;
  return {
    width,
    height,
    rgba,
    bbox: hasPixels ? { minX, minY, maxX: maxX + 1, maxY: maxY + 1 } : null,
  };
}

function makeChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Use Sub filter (1) for noticeably smaller PNG output
  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const outRow = y * (rowBytes + 1);
    const inRow = y * rowBytes;
    raw[outRow] = 1; // Sub filter
    for (let i = 0; i < rowBytes; i++) {
      const left = i >= 4 ? rgba[inRow + i - 4] : 0;
      raw[outRow + 1 + i] = (rgba[inRow + i] - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ============================================================================
// Texture Loading & Caching
// ============================================================================

const textureCache = new Map();

function resolveTextureFile(texPath) {
  if (!texPath) return null;
  const clean = String(texPath).trim().replace(/\\/g, '/');
  const base = path.join(TEXTURES_DIR, ...clean.split('/'));
  for (const candidate of [`${base}.png`, `${base}_north.png`, `${base}_North.png`]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
    const files = fs.readdirSync(base).filter((f) => /\.png$/i.test(f)).sort();
    if (files.length > 0) {
      return path.join(base, files[0]);
    }
  }
  return null;
}

function loadTexture(texPath) {
  const file = resolveTextureFile(texPath);
  if (!file) return null;
  if (textureCache.has(file)) return textureCache.get(file);
  const decoded = decodePng(file);
  textureCache.set(file, decoded);
  return decoded;
}

// ============================================================================
// AMC Layering Renderer (Heading North, rotation = 0°)
// ============================================================================

/**
 * Compute world-space visible bounding box of a single layer instance.
 * World coords: +X = East (right), +Z = North (up).
 *
 * rotMode = 0   -> sprite unrotated (0° North): u in [0,1] -> X in [-dw/2, +dw/2], v in [0,1] -> Z in [+dh/2, -dh/2]
 * rotMode = -90 -> sprite rotated 90° CCW (-90°): East-facing sprite (+u) now points North (+Z):
 *                  u in [0,1] -> Z in [-dw/2, +dw/2], v in [0,1] -> X in [-dh/2, +dh/2]
 */
function layerWorldBounds(tex, wx, wz, dw, dh, rotMode) {
  if (!tex || !tex.bbox) return null;
  const u0 = tex.bbox.minX / tex.width;
  const u1 = tex.bbox.maxX / tex.width;
  const v0 = tex.bbox.minY / tex.height;
  const v1 = tex.bbox.maxY / tex.height;

  if (rotMode === 0) {
    return {
      minX: wx + (u0 - 0.5) * dw,
      maxX: wx + (u1 - 0.5) * dw,
      minZ: wz + (0.5 - v1) * dh,
      maxZ: wz + (0.5 - v0) * dh,
    };
  }
  // rotMode === -90 (headSpriteRotation = 0 - 90 = -90°)
  // Screen local (dx, dy) from src local (lx, ly): dx = +ly, dy = -lx
  // World offset: dX = +dx = +ly = (v - 0.5) * dh, dZ = -dy = +lx = (u - 0.5) * dw
  return {
    minX: wx + (v0 - 0.5) * dh,
    maxX: wx + (v1 - 0.5) * dh,
    minZ: wz + (u0 - 0.5) * dw,
    maxZ: wz + (u1 - 0.5) * dw,
  };
}

/**
 * Sample a texture with premultiplied-alpha bilinear filtering at normalized (u, v) in [0, 1].
 */
function sampleBilinear(tex, u, v, outRgba) {
  const fx = u * tex.width - 0.5;
  const fy = v * tex.height - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;

  let pr = 0, pg = 0, pb = 0, pa = 0;
  const w = tex.width;
  const h = tex.height;
  const data = tex.rgba;

  for (let dy = 0; dy <= 1; dy++) {
    const sy = y0 + dy;
    if (sy < 0 || sy >= h) continue;
    const wy = dy === 0 ? (1 - ty) : ty;
    const rowOff = sy * w * 4;
    for (let dx = 0; dx <= 1; dx++) {
      const sx = x0 + dx;
      if (sx < 0 || sx >= w) continue;
      const weight = wy * (dx === 0 ? (1 - tx) : tx);
      const idx = rowOff + sx * 4;
      const a = data[idx + 3] / 255;
      if (a > 0) {
        const wa = weight * a;
        pr += data[idx] * wa;
        pg += data[idx + 1] * wa;
        pb += data[idx + 2] * wa;
        pa += wa;
      }
    }
  }

  if (pa <= 1e-6) {
    outRgba[3] = 0;
    return;
  }
  outRgba[0] = pr / pa;
  outRgba[1] = pg / pa;
  outRgba[2] = pb / pa;
  outRgba[3] = pa;
}

/**
 * Draw one layer onto dstRgba (size outSize x outSize) using world viewport (cxWorld, czWorld, tilePx).
 */
function drawLayer(dstRgba, outSize, cxWorld, czWorld, tilePx, tex, wx, wz, dw, dh, rotMode) {
  if (!tex || !tex.bbox) return;
  const b = layerWorldBounds(tex, wx, wz, dw, dh, rotMode);
  if (!b) return;

  const halfOut = outSize / 2;
  const pxMin = Math.max(0, Math.floor(halfOut + (b.minX - cxWorld) * tilePx) - 1);
  const pxMax = Math.min(outSize - 1, Math.ceil(halfOut + (b.maxX - cxWorld) * tilePx) + 1);
  const pyMin = Math.max(0, Math.floor(halfOut - (b.maxZ - czWorld) * tilePx) - 1);
  const pyMax = Math.min(outSize - 1, Math.ceil(halfOut - (b.minZ - czWorld) * tilePx) + 1);

  const sample = new Float32Array(4);

  for (let py = pyMin; py <= pyMax; py++) {
    const worldZ = czWorld - (py + 0.5 - halfOut) / tilePx;
    const dZ = worldZ - wz;
    const rowOff = py * outSize * 4;

    for (let px = pxMin; px <= pxMax; px++) {
      const worldX = cxWorld + (px + 0.5 - halfOut) / tilePx;
      const dX = worldX - wx;

      let u, v;
      if (rotMode === 0) {
        u = dX / dw + 0.5;
        v = 0.5 - dZ / dh;
      } else {
        // Inverse of dX = (v - 0.5) * dh, dZ = (u - 0.5) * dw
        u = dZ / dw + 0.5;
        v = dX / dh + 0.5;
      }

      if (u < 0 || u > 1 || v < 0 || v > 1) continue;

      sampleBilinear(tex, u, v, sample);
      const srcA = sample[3];
      if (srcA <= 0.002) continue;

      const idx = rowOff + px * 4;
      const dstA = dstRgba[idx + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 1e-6) continue;

      const invOutA = 1 / outA;
      const dstFactor = dstA * (1 - srcA);
      dstRgba[idx] = Math.min(255, Math.round((sample[0] * srcA + dstRgba[idx] * dstFactor) * invOutA));
      dstRgba[idx + 1] = Math.min(255, Math.round((sample[1] * srcA + dstRgba[idx + 1] * dstFactor) * invOutA));
      dstRgba[idx + 2] = Math.min(255, Math.round((sample[2] * srcA + dstRgba[idx + 2] * dstFactor) * invOutA));
      dstRgba[idx + 3] = Math.min(255, Math.round(outA * 255));
    }
  }
}

function buildLayerOps(spec) {
  const ops = [];
  const [bw, bh] = spec.baseDrawSize || spec.footprintSize || [3, 3];
  const [tw, th] = spec.topDrawSize || [bw, bh];
  const [brw, brh] = spec.barrelDrawSize || [tw, th];
  const [ox, , oz] = spec.barrelOffset || [0, 0, 0];
  const barrelAmount = Math.max(1, spec.barrelAmount || 1);
  const barrelSpacing = spec.barrelSpacing || 1;
  const drawOnTop = Boolean(spec.drawOnTop);

  // 1. Base (0° North)
  const baseTex = loadTexture(spec.baseTex);
  if (baseTex) {
    ops.push({ tex: baseTex, wx: 0, wz: 0, dw: bw, dh: bh, rot: 0 });
  }

  // 2. UnderBarrel (-90°, pointing North)
  const underTex = loadTexture(spec.underBarrelTex);
  if (underTex) {
    ops.push({ tex: underTex, wx: ox, wz: oz, dw: brw, dh: brh, rot: -90 });
  }

  const pushBarrels = () => {
    const barrelTex = loadTexture(spec.barrelTex);
    if (!barrelTex) return;
    const centerIndex = (barrelAmount - 1) / 2;
    for (let i = 0; i < barrelAmount; i++) {
      const lateral = (i - centerIndex) * barrelSpacing;
      ops.push({ tex: barrelTex, wx: ox + lateral, wz: oz, dw: brw, dh: brh, rot: -90 });
    }
  };

  // 3a. Barrel(s) below Top when drawOnTop === false
  if (!drawOnTop) pushBarrels();

  // 4. Top (-90°, pointing North)
  const topTex = loadTexture(spec.topTex);
  if (topTex) {
    ops.push({ tex: topTex, wx: 0, wz: 0, dw: tw, dh: th, rot: -90 });
  }

  // 3b. Barrel(s) above Top when drawOnTop === true
  if (drawOnTop) pushBarrels();

  return ops;
}

function compositeTurret(spec, outputPath) {
  const ops = buildLayerOps(spec);
  if (ops.length === 0) return false;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const op of ops) {
    const b = layerWorldBounds(op.tex, op.wx, op.wz, op.dw, op.dh, op.rot);
    if (!b) continue;
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minZ < minZ) minZ = b.minZ;
    if (b.maxZ > maxZ) maxZ = b.maxZ;
  }

  if (!Number.isFinite(minX) || maxX <= minX || maxZ <= minZ) return false;

  const spanW = maxX - minX;
  const spanH = maxZ - minZ;
  const worldSpan = Math.max(spanW, spanH) * MARGIN_RATIO;
  const cxWorld = (minX + maxX) / 2;
  const czWorld = (minZ + maxZ) / 2;
  const tilePx = OUT_SIZE / worldSpan;

  const dstRgba = new Uint8Array(OUT_SIZE * OUT_SIZE * 4);
  for (const op of ops) {
    drawLayer(dstRgba, OUT_SIZE, cxWorld, czWorld, tilePx, op.tex, op.wx, op.wz, op.dw, op.dh, op.rot);
  }

  const pngBuf = encodePng(OUT_SIZE, OUT_SIZE, dstRgba);
  fs.writeFileSync(outputPath, pngBuf);
  return true;
}

// ============================================================================
// Main
// ============================================================================

function main() {
  if (!fs.existsSync(DATA_JSON_PATH)) {
    console.error(`Missing ${DATA_JSON_PATH}. Run extract_turrets.py first.`);
    process.exit(1);
  }
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const data = JSON.parse(fs.readFileSync(DATA_JSON_PATH, 'utf8'));
  let count = 0;
  const t0 = Date.now();

  for (const turret of data.turrets || []) {
    const primarySpec = turret.layers?.direct || turret.layers?.indirect;
    if (primarySpec) {
      const outPath = path.join(SITE_DIR, turret.imageUrl);
      if (compositeTurret(primarySpec, outPath)) {
        count++;
      } else {
        console.warn(`WARN: No layers composited for ${turret.id}`);
      }
    }

    if (turret.layers?.indirect && turret.indirectImageUrl && turret.indirectImageUrl !== turret.imageUrl) {
      const outPath = path.join(SITE_DIR, turret.indirectImageUrl);
      if (compositeTurret(turret.layers.indirect, outPath)) {
        count++;
      }
    }
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`SUCCESS: Composited ${count} AMC-layered North-facing turret thumbnails in ${elapsed}s.`);
}

main();
