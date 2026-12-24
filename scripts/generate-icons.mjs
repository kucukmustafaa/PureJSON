import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = path.resolve(__dirname, '..', 'icons');

fs.mkdirSync(ICONS_DIR, { recursive: true });

// Write crisp source SVG
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#13192b"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>
    <linearGradient id="border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
      <stop offset="50%" stop-color="#818cf8" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="#a855f7" stop-opacity="0.55"/>
    </linearGradient>
    <linearGradient id="prism" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#22d3ee"/>
      <stop offset="50%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#a78bfa"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#bg)"/>
  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#glow)"/>
  <rect x="5.5" y="5.5" width="117" height="117" rx="26.5" fill="none" stroke="url(#border)" stroke-width="3"/>
  <path d="M47 30C37 30 34 35 34 45V51C34 58 31 61 25 64C31 67 34 70 34 77V83C34 93 37 98 47 98"
        fill="none" stroke="url(#prism)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M81 30C91 30 94 35 94 45V51C94 58 97 61 103 64C97 67 94 70 94 77V83C94 93 91 98 81 98"
        fill="none" stroke="url(#prism)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <polygon points="64,46 77,64 64,82 51,64" fill="url(#prism)"/>
</svg>
`;

fs.writeFileSync(path.join(ICONS_DIR, 'icon.svg'), svg, 'utf8');

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixRgb(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdQuadBezier(px, py, x0, y0, x1, y1, x2, y2) {
  // High-accuracy polyline approximation (sufficient for crisp 4x supersampling)
  const steps = 16;
  let minD = Infinity;
  let px0 = x0;
  let py0 = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const it = 1 - t;
    const nx = it * it * x0 + 2 * it * t * x1 + t * t * x2;
    const ny = it * it * y0 + 2 * it * t * y1 + t * t * y2;
    const d = sdSegment(px, py, px0, py0, nx, ny);
    if (d < minD) minD = d;
    px0 = nx;
    py0 = ny;
  }
  return minD;
}

// Left curly brace in normalized [0..128] space
function sdLeftBrace(x, y) {
  let d = Infinity;
  d = Math.min(d, sdQuadBezier(x, y, 47, 30, 34, 30, 34, 45));
  d = Math.min(d, sdSegment(x, y, 34, 45, 34, 52));
  d = Math.min(d, sdQuadBezier(x, y, 34, 52, 34, 60, 25, 64));
  d = Math.min(d, sdQuadBezier(x, y, 25, 64, 34, 68, 34, 76));
  d = Math.min(d, sdSegment(x, y, 34, 76, 34, 83));
  d = Math.min(d, sdQuadBezier(x, y, 34, 83, 34, 98, 47, 98));
  return d;
}

function sdDiamond(x, y, cx, cy, rx, ry) {
  // Exact distance inside/outside diamond centered at (cx, cy)
  const dx = Math.abs(x - cx) / rx;
  const dy = Math.abs(y - cy) / ry;
  const k = (dx + dy - 1);
  // Scale back to approx Euclidean pixels
  const scale = (rx * ry) / Math.hypot(rx, ry);
  return k * scale;
}

function samplePixel(u, v) {
  // u, v in [0..128]
  const bgDist = sdRoundedBox(u, v, 64, 64, 60, 60, 28);
  const bgAlpha = clamp(0.5 - bgDist);
  if (bgAlpha <= 0) return [0, 0, 0, 0];

  const tDiag = clamp((u + v) / 256);
  // Dark slate -> deep indigo gradient
  let col = tDiag < 0.55
    ? mixRgb([15, 23, 42], [19, 25, 43], tDiag / 0.55)
    : mixRgb([19, 25, 43], [30, 27, 75], (tDiag - 0.55) / 0.45);

  // Subtle cyan center glow
  const glowDist = Math.hypot(u - 64, v - 58) / 68;
  const glow = clamp(1 - glowDist) ** 2 * 0.24;
  col = mixRgb(col, [56, 189, 248], glow);

  // Inner subtle rim border
  const rimDist = Math.abs(bgDist + 1.8) - 1.4;
  const rimAlpha = clamp(0.5 - rimDist);
  if (rimAlpha > 0) {
    const rimCol = tDiag < 0.5
      ? mixRgb([56, 189, 248], [129, 140, 248], tDiag * 2)
      : mixRgb([129, 140, 248], [168, 85, 247], (tDiag - 0.5) * 2);
    col = mixRgb(col, rimCol, rimAlpha * 0.55);
  }

  // Cyan -> Blue -> Violet prism gradient
  const pGrad = tDiag < 0.5
    ? mixRgb([34, 211, 238], [96, 165, 250], tDiag * 2)
    : mixRgb([96, 165, 250], [167, 139, 250], (tDiag - 0.5) * 2);

  // Soft outer glow behind emblem
  const dLeft = sdLeftBrace(u, v);
  const dRight = sdLeftBrace(128 - u, v);
  const dBraces = Math.min(dLeft, dRight);
  const dPrism = sdDiamond(u, v, 64, 64, 13, 19);

  const emblemGlow = clamp(1 - Math.min(Math.max(dBraces - 4.5, 0), Math.max(dPrism, 0)) / 18) ** 2 * 0.26;
  col = mixRgb(col, pGrad, emblemGlow);

  // Crisp braces stroke (width 9px => half-width 4.5px)
  const braceAlpha = clamp(0.5 - (dBraces - 4.6));
  if (braceAlpha > 0) {
    col = mixRgb(col, pGrad, braceAlpha);
  }

  // Center diamond prism
  const prismAlpha = clamp(0.5 - dPrism);
  if (prismAlpha > 0) {
    // Faceted highlight on upper-left facet for prism look
    const facet = (u < 64 && v < 64) ? 0.34 : (u >= 64 && v < 64) ? 0.14 : (u < 64 ? 0.04 : -0.1);
    const facetCol = facet >= 0
      ? mixRgb(pGrad, [255, 255, 255], facet)
      : mixRgb(pGrad, [15, 23, 42], -facet);
    col = mixRgb(col, facetCol, prismAlpha);
  }

  return [col[0], col[1], col[2], bgAlpha];
}

function renderIcon(size) {
  const ss = 4; // 4x4 supersampling
  const rgba = Buffer.alloc(size * size * 4);
  const inv = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = ((x + (sx + 0.5) / ss) / size) * 128;
          const v = ((y + (sy + 0.5) / ss) / size) * 128;
          const s = samplePixel(u, v);
          // Premultiply RGB during downsample
          r += s[0] * s[3];
          g += s[1] * s[3];
          b += s[2] * s[3];
          a += s[3];
        }
      }

      a *= inv;
      const idx = (y * size + x) * 4;
      if (a > 0) {
        rgba[idx] = Math.round(clamp((r * inv) / a, 0, 255));
        rgba[idx + 1] = Math.round(clamp((g * inv) / a, 0, 255));
        rgba[idx + 2] = Math.round(clamp((b * inv) / a, 0, 255));
        rgba[idx + 3] = Math.round(clamp(a * 255, 0, 255));
      }
    }
  }

  const outPath = path.join(ICONS_DIR, `icon-${size}.png`);
  fs.writeFileSync(outPath, encodePng(size, size, rgba));
  return outPath;
}

for (const size of [16, 32, 48, 128]) {
  const p = renderIcon(size);
  console.log(`Generated ${p}`);
}
