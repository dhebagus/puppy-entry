// Draw the Cutest Puppy — a program that draws ONE cute puppy entirely in code.
// Pure Node 22 stdlib: own software rasterizer + hand-rolled PNG encoder.
// No network, no external assets, fully deterministic (no random, no clock).
// Output: /output/entry.png (or $MAKEFUN_OUTPUT_DIR/entry.png), 1024x1024 PNG.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import * as crypto from "node:crypto";

const W = 1024;
const H = 1024;
const MAX_BYTES = 1_048_576;

// ---------------------------------------------------------------------------
// Pixel buffer (RGB, row-major)
// ---------------------------------------------------------------------------
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];

function setPx(x: number, y: number, c: RGB): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const o = (iy * W + ix) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function blendPx(x: number, y: number, c: RGB, a: number): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const o = (iy * W + ix) * 3;
  px[o] = Math.round(px[o] * (1 - a) + c[0] * a);
  px[o + 1] = Math.round(px[o + 1] * (1 - a) + c[1] * a);
  px[o + 2] = Math.round(px[o + 2] * (1 - a) + c[2] * a);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) {
        if (a >= 1) setPx(x, y, c);
        else blendPx(x, y, c, a);
      }
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        if (a >= 1) setPx(x, y, c);
        else blendPx(x, y, c, a);
      }
    }
  }
}

function fillEllipseRot(cx: number, cy: number, rx: number, ry: number, deg: number, c: RGB, a = 1): void {
  const th = (deg * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const ext = Math.ceil(Math.max(rx, ry));
  const x0 = Math.max(0, Math.floor(cx - ext));
  const x1 = Math.min(W - 1, Math.ceil(cx + ext));
  const y0 = Math.max(0, Math.floor(cy - ext));
  const y1 = Math.min(H - 1, Math.ceil(cy + ext));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) {
        if (a >= 1) setPx(x, y, c);
        else blendPx(x, y, c, a);
      }
    }
  }
}

function fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x1, x2, x3)));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y1, y2, y3)));
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const pxc = x + 0.5;
      const pyc = y + 0.5;
      const l1 = ((y2 - y3) * (pxc - x3) + (x3 - x2) * (pyc - y3)) / d;
      const l2 = ((y3 - y1) * (pxc - x3) + (x1 - x3) * (pyc - y3)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 >= 0 && l2 >= 0 && l3 >= 0) setPx(x, y, c);
    }
  }
}

function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const r = w / 2;
  const minX = Math.max(0, Math.floor(Math.min(x1, x2) - r));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + r));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2) - r));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + r));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const pxc = x + 0.5;
      const pyc = y + 0.5;
      let t = len2 === 0 ? 0 : ((pxc - x1) * dx + (pyc - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = x1 + t * dx - pxc;
      const qy = y1 + t * dy - pyc;
      if (qx * qx + qy * qy <= r * r) setPx(x, y, c);
    }
  }
}

function quadCurve(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, c: RGB): void {
  const steps = 48;
  let px0 = x1;
  let py0 = y1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const qx = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
    const qy = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
    thickLine(px0, py0, qx, qy, w, c);
    px0 = qx;
    py0 = qy;
  }
}

function heart(cx: number, cy: number, s: number, c: RGB): void {
  fillCircle(cx - s * 0.45, cy - s * 0.25, s * 0.5, c);
  fillCircle(cx + s * 0.45, cy - s * 0.25, s * 0.5, c);
  fillTriangle(cx - s * 0.9, cy - s * 0.1, cx + s * 0.9, cy - s * 0.1, cx, cy + s, c);
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const BG_TOP: RGB = [255, 233, 201];
const BG_BOT: RGB = [255, 217, 168];
const SUN: RGB = [255, 224, 138];
const GROUND: RGB = [243, 201, 143];
const FUR: RGB = [240, 201, 143];
const FUR_LIGHT: RGB = [251, 238, 211];
const MUZZLE: RGB = [255, 243, 220];
const EAR: RGB = [192, 138, 82];
const EAR_INNER: RGB = [232, 185, 138];
const SPOT: RGB = [217, 160, 91];
const DARK: RGB = [58, 42, 30];
const NOSE: RGB = [43, 27, 18];
const TONGUE: RGB = [242, 140, 168];
const TONGUE_LINE: RGB = [217, 106, 138];
const BLUSH: RGB = [246, 168, 160];
const COLLAR: RGB = [228, 87, 46];
const TAG: RGB = [255, 209, 102];
const HEART_C: RGB = [242, 125, 142];
const WHITE: RGB = [255, 255, 255];
const DOT: RGB = [255, 248, 235];

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------
// Warm vertical gradient background.
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const c: RGB = [
    Math.round(BG_TOP[0] * (1 - t) + BG_BOT[0] * t),
    Math.round(BG_TOP[1] * (1 - t) + BG_BOT[1] * t),
    Math.round(BG_TOP[2] * (1 - t) + BG_BOT[2] * t),
  ];
  for (let x = 0; x < W; x++) setPx(x, y, c);
}

// Sun with soft halo, top right.
fillCircle(862, 138, 84, SUN, 0.35);
fillCircle(862, 138, 58, SUN);
// Soft polka dots.
fillCircle(150, 150, 26, DOT, 0.6);
fillCircle(120, 330, 18, DOT, 0.5);
fillCircle(905, 330, 20, DOT, 0.5);
fillCircle(920, 520, 14, DOT, 0.45);
fillCircle(105, 560, 16, DOT, 0.45);

// Ground.
fillEllipse(512, 940, 470, 92, GROUND);

// Tail (behind body): a wagging curl on the right.
thickLine(742, 730, 800, 665, 36, EAR);
thickLine(800, 665, 832, 585, 34, EAR);
thickLine(832, 585, 824, 505, 32, EAR);
fillCircle(824, 498, 20, FUR_LIGHT);

// Body + belly.
fillEllipse(512, 745, 240, 198, FUR);
fillEllipse(512, 795, 150, 128, FUR_LIGHT);
// Body spot.
fillEllipse(660, 830, 62, 44, SPOT, 0.55);

// Head.
fillCircle(512, 430, 235, FUR);

// Floppy ears hanging beside the head.
fillEllipseRot(312, 480, 76, 168, 26, EAR);
fillEllipseRot(712, 480, 76, 168, -26, EAR);
fillEllipseRot(320, 490, 44, 118, 26, EAR_INNER);
fillEllipseRot(704, 490, 44, 118, -26, EAR_INNER);

// Forehead patch over one eye — a cute asymmetric spot.
fillEllipse(618, 322, 62, 46, SPOT, 0.9);

// Muzzle: two overlapping light patches + chin.
fillEllipse(468, 542, 76, 56, MUZZLE);
fillEllipse(556, 542, 76, 56, MUZZLE);
fillEllipse(512, 578, 62, 36, MUZZLE);

// Nose: a soft heart shape.
fillCircle(490, 496, 23, NOSE);
fillCircle(534, 496, 23, NOSE);
fillTriangle(468, 502, 556, 502, 512, 542, NOSE);
fillEllipse(498, 488, 9, 6, WHITE, 0.9);

// Philtrum + smile.
thickLine(512, 542, 512, 566, 6, DARK);
quadCurve(512, 566, 482, 602, 452, 598, 7, DARK);
quadCurve(512, 566, 542, 602, 572, 598, 7, DARK);

// Tongue hanging out below the smile.
fillEllipse(512, 640, 42, 50, TONGUE);

// Eyes: big, round, glossy.
for (const ex of [415, 609]) {
  fillCircle(ex, 400, 47, DARK);
  fillCircle(ex - 15, 384, 15, WHITE);
  fillCircle(ex + 17, 416, 7, WHITE, 0.9);
}

// Eyebrows: short raised arcs above the eyes.
quadCurve(372, 336, 410, 322, 452, 334, 11, EAR);
quadCurve(572, 334, 614, 322, 652, 336, 11, EAR);

// Blush on the cheeks.
fillEllipse(330, 502, 42, 25, BLUSH, 0.55);
fillEllipse(694, 502, 42, 25, BLUSH, 0.55);

// Red collar around the neck + gold tag.
quadCurve(330, 640, 512, 700, 694, 640, 32, COLLAR);
fillCircle(512, 692, 25, TAG);
fillCircle(512, 684, 6, DARK);

// Front paws at the bottom of the body.
fillEllipse(415, 908, 80, 50, FUR_LIGHT);
fillEllipse(609, 908, 80, 50, FUR_LIGHT);
// Toe lines on the paws.
for (const pawX of [415, 609]) {
  thickLine(pawX - 26, 890, pawX - 26, 928, 5, EAR);
  thickLine(pawX + 26, 890, pawX + 26, 928, 5, EAR);
}
// Center line down the tongue.
thickLine(512, 612, 512, 668, 5, TONGUE_LINE);

// Two little floating hearts — the "aww" at first glance.
heart(178, 218, 30, HEART_C);
heart(852, 178, 24, HEART_C);
heart(896, 640, 18, HEART_C);

// ---------------------------------------------------------------------------
// PNG encoder (own CRC32 + zlib)
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
fs.mkdirSync(outDir, { recursive: true });
// Clean stale outputs from a previous run (never the output dir itself).
for (const stale of ["dossier.json"]) {
  const p = path.join(outDir, stale);
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
}
for (const sub of ["game", "screenshots"]) {
  const p = path.join(outDir, sub);
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

const png = encodePng();

// Validation guard: the gate refuses anything over 1 MiB or 1024x1024.
if (W > 1024 || H > 1024) throw new Error(`image too large: ${W}x${H} (max 1024x1024)`);
if (png.length > MAX_BYTES) {
  throw new Error(`PNG too large: ${png.length} bytes (max ${MAX_BYTES})`);
}

const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);
const sha = crypto.createHash("sha256").update(png).digest("hex");
console.log(`WROTE ${outPath} ${W}x${H} ${png.length} bytes sha256=${sha}`);
