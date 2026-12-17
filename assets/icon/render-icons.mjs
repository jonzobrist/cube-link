// Cube Link icon source.
//
// Bold isometric voxel cube in the app palette (navy #0B1019, lime #BBFF68,
// cyan #62D7FF). The front corner is the hot "link" — the voxel that reads as
// a live connection — and the other cells step down in brightness like the
// display's audio voxels.
//
// Regenerate every platform asset from this file:
//   npm install --no-save @resvg/resvg-js pngjs
//   node assets/icon/render-icons.mjs
//
// Pass --preview to write only the master SVG and the preview sheet.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { PNG } from "pngjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const previewOnly = process.argv.includes("--preview");

const NAVY = "#0B1019";
const NAVY_RGB = [11, 16, 25];
const LIME = "#BBFF68";
const CYAN = "#62D7FF";

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const CELLS = 2;
const GAP = 0.065;

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = ([r, g, b]) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
};

function project(x, y, z) {
  return [(x - y) * COS, (x + y) * SIN - z];
}

function voxelColor(face, i, j, k) {
  // Four steps from the back-bottom cell to the front-top "link" cell.
  // Tops stay lime, the right wall stays cyan, the left wall stays deep steel.
  const step = Math.min(3, i + j + k);
  const palettes = {
    top: ["#6FCB32", "#93EA46", "#BBFF68", "#E4FF9A"],
    right: ["#0E6C9A", "#1C9AD0", "#49D2F8", "#9AEBFF"],
    left: ["#102C40", "#184460", "#2C6886", "#5A9EC4"],
  };
  return palettes[face][step];
}

function shadeColor(face, i, j, k) {
  const shadow = face === "top" ? "#3C6A10" : face === "right" ? "#0A4660" : "#0A1E2C";
  return mix(voxelColor(face, i, j, k), shadow, 0.42);
}

function splitSide(quad, t = 0.14) {
  const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const a = lerp(quad[0], quad[3], 1 - t);
  const b = lerp(quad[1], quad[2], 1 - t);
  return {
    upper: [quad[0], quad[1], b, a],
    lower: [a, b, quad[2], quad[3]],
  };
}

function collectFaces() {
  const faces = [];
  for (let k = 0; k < CELLS; k++) {
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const x0 = i + GAP;
        const x1 = i + 1 - GAP;
        const y0 = j + GAP;
        const y1 = j + 1 - GAP;
        const z0 = k + GAP;
        const z1 = k + 1 - GAP;
        const top = [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ];
        const right = [
          [x1, y0, z1],
          [x1, y1, z1],
          [x1, y1, z0],
          [x1, y0, z0],
        ];
        // +y face sits on the left of the screen. The -x face faces away and must not be drawn.
        const left = [
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y1, z0],
          [x0, y1, z0],
        ];
        const order = i + j + k * 0.01;
        if (k === CELLS - 1) faces.push({ order, face: "top", i, j, k, poly: top, tone: "body" });
        const r = splitSide(right);
        const l = splitSide(left);
        faces.push({ order, face: "right", i, j, k, poly: r.upper, tone: "body" });
        faces.push({ order: order + 0.002, face: "right", i, j, k, poly: r.lower, tone: "shade" });
        faces.push({ order, face: "left", i, j, k, poly: l.upper, tone: "body" });
        faces.push({ order: order + 0.002, face: "left", i, j, k, poly: l.lower, tone: "shade" });
      }
    }
  }
  faces.sort((a, b) => a.order - b.order);
  return faces;
}

const FACES = collectFaces();

function sceneGeometry(size, padding, optical) {
  const samples = [];
  for (const face of FACES) for (const p of face.poly) samples.push(project(...p));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of samples) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const avail = size * (1 - padding * 2);
  const scale = Math.min(avail / bw, avail / bh);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const targetX = size / 2;
  const targetY = size / 2 + size * optical;
  const tx = targetX - cx * scale;
  const ty = targetY - cy * scale;
  const map = (poly) => poly.map(([x, y, z]) => {
    const [sx, sy] = project(x, y, z);
    return [sx * scale + tx, sy * scale + ty];
  });
  const bottom = map([[CELLS, CELLS, 0]])[0];
  const top = map([[0, 0, CELLS]])[0];
  const beacon = map([[1.5, 1.5, 1.85]])[0];
  return { map, scale, bottom, top, beacon, tx, ty };
}

function pathOf(points) {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("") + "Z";
}

function faceFill(face, monochrome) {
  if (monochrome) {
    if (face.tone === "shade") return face.face === "left" ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.6)";
    if (face.face === "top") return "#FFFFFF";
    if (face.face === "right") return "rgba(255,255,255,0.86)";
    return "rgba(255,255,255,0.7)";
  }
  if (face.tone === "shade") return shadeColor(face.face, face.i, face.j, face.k);
  return voxelColor(face.face, face.i, face.j, face.k);
}

function cubeMarkup(size, { padding, monochrome = false, glow = true, optical = -0.012, shadow = 0.07 }) {
  const geo = sceneGeometry(size, padding, optical);
  const parts = [];
  if (glow && !monochrome) {
    const [bx, by] = geo.beacon;
    const r = size * 0.34;
    parts.push(
      `<radialGradient id="bloom" cx="${bx}" cy="${by}" r="${r}" gradientUnits="userSpaceOnUse">` +
        `<stop offset="0" stop-color="${CYAN}" stop-opacity="0.34"/>` +
        `<stop offset="0.38" stop-color="${LIME}" stop-opacity="0.12"/>` +
        `<stop offset="1" stop-color="${CYAN}" stop-opacity="0"/>` +
        `</radialGradient>`,
    );
    parts.push(`<circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="${r.toFixed(2)}" fill="url(#bloom)"/>`);
    const [sx, sy] = geo.bottom;
    const sw = size * 0.3;
    const sh = size * shadow;
    parts.push(
      `<radialGradient id="ground" cx="50%" cy="50%" r="50%">` +
        `<stop offset="0" stop-color="#000000" stop-opacity="0.38"/>` +
        `<stop offset="1" stop-color="#000000" stop-opacity="0"/>` +
        `</radialGradient>`,
    );
    parts.push(
      `<ellipse cx="${sx.toFixed(2)}" cy="${(sy + size * 0.008).toFixed(2)}" rx="${sw.toFixed(2)}" ry="${sh.toFixed(2)}" fill="url(#ground)"/>`,
    );
  }
  const paths = [];
  for (const face of FACES) {
    const d = pathOf(geo.map(face.poly));
    const fill = faceFill(face, monochrome);
    paths.push({ d, fill });
    const stroke = monochrome ? "" : ` stroke="#061018" stroke-width="${(size * 0.0035).toFixed(2)}" stroke-linejoin="round"`;
    parts.push(`<path d="${d}" fill="${fill}"${stroke}/>`);
  }
  return { markup: parts.join(""), paths, geo };
}

function backgroundMarkup(size) {
  return (
    `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="#141C2B"/>` +
    `<stop offset="0.48" stop-color="${NAVY}"/>` +
    `<stop offset="1" stop-color="#070B12"/>` +
    `</linearGradient>` +
    `<rect width="${size}" height="${size}" fill="url(#bg)"/>`
  );
}

function svgDocument(size, inner, { transparent = false } = {}) {
  const bg = transparent ? "" : backgroundMarkup(size);
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    bg +
    inner +
    `</svg>`
  );
}

function renderPng(svg, size) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: size },
    background: "rgba(0,0,0,0)",
  });
  return resvg.render().asPng();
}

function flattenOnNavy(pngBuffer) {
  const img = PNG.sync.read(pngBuffer);
  const out = new PNG({ width: img.width, height: img.height, colorType: 2 });
  for (let i = 0; i < img.width * img.height; i++) {
    const r = img.data[i * 4];
    const g = img.data[i * 4 + 1];
    const b = img.data[i * 4 + 2];
    const a = img.data[i * 4 + 3] / 255;
    const o = i * 4;
    out.data[o] = Math.round(r * a + NAVY_RGB[0] * (1 - a));
    out.data[o + 1] = Math.round(g * a + NAVY_RGB[1] * (1 - a));
    out.data[o + 2] = Math.round(b * a + NAVY_RGB[2] * (1 - a));
    out.data[o + 3] = 255;
  }
  return PNG.sync.write(out, { colorType: 2 });
}

function circleCrop(pngBuffer) {
  const img = PNG.sync.read(pngBuffer);
  const w = img.width;
  const h = img.height;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const radius = w / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const i = (y * w + x) * 4;
      if (d >= radius) img.data[i + 3] = 0;
      else if (d > radius - 1.25) {
        const coverage = Math.min(1, Math.max(0, radius - d));
        img.data[i + 3] = Math.round(img.data[i + 3] * coverage);
      }
    }
  }
  return PNG.sync.write(img);
}

function write(file, data) {
  const path = resolve(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  return path;
}

function pngIco(images) {
  const count = images.length;
  const headerLen = 6 + count * 16;
  let offset = headerLen;
  const chunks = [Buffer.alloc(6)];
  chunks[0].writeUInt16LE(0, 0);
  chunks[0].writeUInt16LE(1, 2);
  chunks[0].writeUInt16LE(count, 4);
  for (const image of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 0);
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(image.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    chunks.push(entry);
    offset += image.png.length;
  }
  for (const image of images) chunks.push(image.png);
  return Buffer.concat(chunks);
}

function iconSvg(size, options) {
  const cube = cubeMarkup(size, options);
  return { svg: svgDocument(size, cube.markup, { transparent: options.transparent }), paths: cube.paths };
}

function splashSvg(width, height) {
  const icon = Math.round(Math.min(width, height) * 0.42);
  const cube = cubeMarkup(icon, { padding: 0.08, glow: true });
  const x = (width - icon) / 2;
  const y = (height - icon) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${NAVY}"/>` +
    `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})">${cube.markup}</g>` +
    `</svg>`
  );
}

function androidVector(size, paths) {
  const body = paths
    .map((p) => `    <path android:fillColor="${p.fill.startsWith("rgba") ? "#FFFFFF" : p.fill}" android:fillAlpha="${alphaOf(p.fill)}" android:pathData="${p.d}"/>`)
    .join("\n");
  return (
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n` +
    `    android:width="${size}dp"\n` +
    `    android:height="${size}dp"\n` +
    `    android:viewportWidth="${size}"\n` +
    `    android:viewportHeight="${size}">\n` +
    body +
    `\n</vector>\n`
  );
}

function alphaOf(fill) {
  const match = /rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/.exec(fill);
  return match ? match[1] : "1";
}

function pixelRects(pngBuffer, scale, originX, originY) {
  const img = PNG.sync.read(pngBuffer);
  let out = "";
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const a = img.data[i + 3];
      if (a < 8) continue;
      const fill = `rgb(${img.data[i]},${img.data[i + 1]},${img.data[i + 2]})`;
      out += `<rect x="${originX + x * scale}" y="${originY + y * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`;
    }
  }
  return out;
}

function previewSheet(icons) {
  const pad = 48;
  const gap = 28;
  const big = 512;
  const mid = 128;
  const zoom = 160;
  const caption = 28;
  const titleBlock = 92;
  const panelPadX = 32;
  const panelPadTop = 56;
  const panelPadBottom = 28;
  const rowInner = big + caption;
  const panelH = panelPadTop + rowInner + panelPadBottom;
  const width = pad * 2 + panelPadX * 2 + big + gap + mid + gap + zoom + gap + zoom;
  const height = pad + titleBlock + panelH + 28 + panelH + pad;
  const font = "ui-sans-serif, system-ui, sans-serif";

  const placeRow = (top, panel) => {
    const dark = panel === "dark";
    const panelFill = dark ? "#05070C" : "#F7F8FB";
    const title = dark ? "#F4F7FB" : "#172033";
    const label = dark ? "#93A4BA" : "#5C6B80";
    const stroke = dark ? "#2A3548" : "#D5DDE8";
    const panelW = width - pad * 2;
    let body = `<rect x="${pad}" y="${top}" width="${panelW}" height="${panelH}" rx="28" fill="${panelFill}"/>`;
    body += `<text x="${pad + panelPadX}" y="${top + 34}" fill="${title}" font-family="${font}" font-size="18" font-weight="700">${dark ? "On dark" : "On light"}</text>`;
    const rowTop = top + panelPadTop;
    const specs = [
      { key: "s512", label: "512px", box: big, scale: 1, pixel: false },
      { key: "s128", label: "128px", box: mid, scale: 1, pixel: false },
      { key: "s32", label: "32px · 5× pixels", box: zoom, scale: 5, pixel: true },
      { key: "s16", label: "16px · 10× pixels", box: zoom, scale: 10, pixel: true },
    ];
    let x = pad + panelPadX;
    for (const spec of specs) {
      const y = rowTop + (big - spec.box) / 2;
      body += `<rect x="${x - 1}" y="${y - 1}" width="${spec.box + 2}" height="${spec.box + 2}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
      if (spec.pixel) body += pixelRects(icons[spec.key], spec.scale, x, y);
      else body += `<image x="${x}" y="${y}" width="${spec.box}" height="${spec.box}" href="data:image/png;base64,${icons[spec.key].toString("base64")}"/>`;
      body += `<text x="${x}" y="${y + spec.box + 20}" fill="${label}" font-family="${font}" font-size="15" font-weight="650">${spec.label}</text>`;
      x += spec.box + gap;
    }
    return body;
  };

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="#E6EAF0"/>` +
    `<text x="${pad}" y="${pad + 30}" fill="#121826" font-family="${font}" font-size="32" font-weight="700">Cube Link</text>` +
    `<text x="${pad}" y="${pad + 58}" fill="#5C6B80" font-family="${font}" font-size="16">Voxel cube icon at 512, 128, 32, and 16.</text>` +
    placeRow(pad + titleBlock, "dark") +
    placeRow(pad + titleBlock + panelH + 28, "light") +
    `</svg>`;
  return renderPng(svg, width);
}

function main() {
  const master = iconSvg(1024, { padding: 0.15, glow: true });
  const foreground = iconSvg(108, { padding: 0.23, glow: true, transparent: true, optical: 0.01, shadow: 0.035 });
  const mono = iconSvg(108, { padding: 0.23, glow: false, monochrome: true, transparent: true, optical: 0.01 });
  const faviconSvg = svgDocument(32, cubeMarkup(32, { padding: 0.15, glow: true }).markup);

  write("assets/icon/cube-link.svg", master.svg);
  write("assets/icon/cube-link-foreground.svg", foreground.svg);
  write("assets/icon/cube-link-monochrome.svg", mono.svg);

  const full = (size) => renderPng(master.svg, size);
  const fg = (size) => renderPng(foreground.svg, size);

  const png16 = full(16);
  const png32 = full(32);
  const png48 = full(48);
  const png128 = full(128);
  const png180 = flattenOnNavy(full(180));
  const png192 = full(192);
  const png512 = flattenOnNavy(full(512));
  const png1024 = flattenOnNavy(full(1024));

  const sheet = previewSheet({ s512: png512, s128: png128, s32: png32, s16: png16 });
  write("assets/icon/preview.png", sheet);
  try {
    mkdirSync("/opt/cursor/artifacts", { recursive: true });
    writeFileSync("/opt/cursor/artifacts/cube-link-icon-preview.png", sheet);
  } catch (error) {
    console.warn(`skipped external preview export: ${error.message}`);
  }

  if (previewOnly) {
    console.log("preview written");
    return;
  }

  write("public/favicon.svg", faviconSvg);
  write("public/favicon-16x16.png", png16);
  write("public/favicon-32x32.png", png32);
  write("public/favicon-48x48.png", png48);
  write("public/apple-touch-icon.png", png180);
  write("public/icon-192.png", png192);
  write("public/icon-512.png", png512);
  write("public/icon-maskable-512.png", png512);
  write("assets/icon/cube-link-1024.png", png1024);
  write("public/favicon.ico", pngIco([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 48, png: png48 },
  ]));

  const densities = [
    ["mdpi", 48, 108],
    ["hdpi", 72, 162],
    ["xhdpi", 96, 216],
    ["xxhdpi", 144, 324],
    ["xxxhdpi", 192, 432],
  ];
  for (const [density, launcher, foregroundSize] of densities) {
    const tile = flattenOnNavy(full(launcher));
    write(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`, tile);
    write(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`, circleCrop(tile));
    write(`android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`, fg(foregroundSize));
  }

  write("android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml", androidVector(108, foreground.paths));
  write("android/app/src/main/res/drawable/ic_launcher_monochrome.xml", androidVector(108, mono.paths));
  write(
    "android/app/src/main/res/drawable/ic_launcher_background.xml",
    `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="${NAVY}" android:pathData="M0,0h108v108h-108z"/>
</vector>
`,
  );

  const splashes = [
    ["android/app/src/main/res/drawable/splash.png", 480, 320],
    ["android/app/src/main/res/drawable-land-mdpi/splash.png", 480, 320],
    ["android/app/src/main/res/drawable-land-hdpi/splash.png", 800, 480],
    ["android/app/src/main/res/drawable-land-xhdpi/splash.png", 1280, 720],
    ["android/app/src/main/res/drawable-land-xxhdpi/splash.png", 1600, 960],
    ["android/app/src/main/res/drawable-land-xxxhdpi/splash.png", 1920, 1280],
    ["android/app/src/main/res/drawable-port-mdpi/splash.png", 320, 480],
    ["android/app/src/main/res/drawable-port-hdpi/splash.png", 480, 800],
    ["android/app/src/main/res/drawable-port-xhdpi/splash.png", 720, 1280],
    ["android/app/src/main/res/drawable-port-xxhdpi/splash.png", 960, 1600],
    ["android/app/src/main/res/drawable-port-xxxhdpi/splash.png", 1280, 1920],
  ];
  for (const [file, w, h] of splashes) {
    write(file, renderPng(splashSvg(w, h), w));
  }
  const iosSplash = renderPng(splashSvg(2732, 2732), 2732);
  write("ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png", iosSplash);
  write("ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-1.png", iosSplash);
  write("ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-2.png", iosSplash);
  write("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", png1024);

  console.log("icons written");
}

main();
