import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { build } from "esbuild";

const extDir = join(process.cwd(), "extension");
const distDir = join(extDir, "dist");
const iconsDir = join(extDir, "icons");

mkdirSync(distDir, { recursive: true });
mkdirSync(iconsDir, { recursive: true });

// 1. Generate crisp PNG icons without external dependencies
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const r = Math.max(2, Math.round(size * 0.2));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      // Rounded square mask
      const dx = Math.max(0, r - x, x - (size - 1 - r));
      const dy = Math.max(0, r - y, y - (size - 1 - r));
      const inside = dx * dx + dy * dy <= r * r;
      if (!inside) {
        raw[px] = 0; raw[px + 1] = 0; raw[px + 2] = 0; raw[px + 3] = 0;
        continue;
      }
      // Draw geometric "IF" / chevron mark in white on IntentFlow blue (#2459e9)
      const nx = x / size;
      const ny = y / size;
      const isMark =
        (nx >= 0.25 && nx <= 0.36 && ny >= 0.26 && ny <= 0.74) ||
        (nx >= 0.44 && nx <= 0.76 && ny >= 0.26 && ny <= 0.37) ||
        (nx >= 0.44 && nx <= 0.55 && ny >= 0.26 && ny <= 0.74) ||
        (nx >= 0.44 && nx <= 0.69 && ny >= 0.46 && ny <= 0.57);

      if (isMark) {
        raw[px] = 255; raw[px + 1] = 255; raw[px + 2] = 255; raw[px + 3] = 255;
      } else {
        raw[px] = 36; raw[px + 1] = 89; raw[px + 2] = 233; raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 48, 128]) {
  writeFileSync(join(iconsDir, `icon${size}.png`), makeIconPng(size));
}

// 2. Bundle extension TypeScript entrypoints with esbuild
const entries = [
  { in: "extension/src/background.ts", out: "extension/dist/background.js", format: "esm" },
  { in: "extension/src/content.ts", out: "extension/dist/content.js", format: "iife" },
  { in: "extension/src/popup.ts", out: "extension/dist/popup.js", format: "esm" },
  { in: "extension/src/options.ts", out: "extension/dist/options.js", format: "esm" },
  { in: "extension/src/demo.ts", out: "extension/dist/demo.js", format: "esm" },
];

for (const entry of entries) {
  await build({
    entryPoints: [entry.in],
    bundle: true,
    platform: "browser",
    target: "chrome120",
    format: entry.format,
    outfile: entry.out,
  });
}

console.log("Extension built successfully into extension/dist and extension/icons.");
