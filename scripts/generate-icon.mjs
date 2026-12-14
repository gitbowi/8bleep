import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Matches the 16x16 pixel-art BleepForge mascot & anvil icon from index.html
const RECTS = [
  // Background
  [0, 0, 16, 16, '#050508'],
  // Cute 8-bit bleep spark mascot
  [5, 1, 1, 1, '#ffe600'],
  [10, 1, 1, 1, '#ffe600'],
  [5, 2, 6, 3, '#00d8ff'],
  [6, 5, 4, 1, '#00d8ff'],
  [6, 3, 1, 1, '#050508'],
  [9, 3, 1, 1, '#050508'],
  [7, 4, 2, 1, '#ffffff'],
  [3, 3, 1, 1, '#ffe600'],
  [12, 2, 1, 1, '#ffe600'],
  // Pixel forge anvil
  [2, 7, 12, 1, '#ffe600'],
  [1, 8, 13, 1, '#ff9914'],
  [3, 9, 10, 1, '#e07a00'],
  [5, 10, 6, 2, '#c46500'],
  [4, 12, 8, 1, '#ff9914'],
  [2, 13, 12, 2, '#ff9914'],
  [3, 13, 10, 1, '#ffe600']
];

function hexToRgba(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
}

// Render base 16x16 grid with clean rounded corners
function buildBaseGrid() {
  const grid = Array.from({ length: 16 }, () =>
    Array.from({ length: 16 }, () => [5, 5, 8, 255])
  );
  for (const [x, y, w, h, hex] of RECTS) {
    const rgba = hexToRgba(hex);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        grid[y + dy][x + dx] = rgba;
      }
    }
  }
  // Soften the 4 outer corner pixels so the icon sits nicely on the Windows taskbar
  grid[0][0] = [0, 0, 0, 0];
  grid[0][15] = [0, 0, 0, 0];
  grid[15][0] = [0, 0, 0, 0];
  grid[15][15] = [0, 0, 0, 0];
  return grid;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngNearest(grid, size) {
  const scale = size / 16;
  const rowBytes = size * 4 + 1;
  const raw = Buffer.alloc(rowBytes * size);

  for (let y = 0; y < size; y++) {
    const srcY = Math.min(15, Math.floor(y / scale));
    const rowOff = y * rowBytes;
    raw[rowOff] = 0; // PNG filter type: None
    for (let x = 0; x < size; x++) {
      const srcX = Math.min(15, Math.floor(x / scale));
      const [r, g, b, a] = grid[srcY][srcX];
      const p = rowOff + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIco(pngEntries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(pngEntries.length, 4);

  const dir = Buffer.alloc(pngEntries.length * 16);
  let offset = 6 + dir.length;

  pngEntries.forEach((entry, i) => {
    const d = i * 16;
    dir[d] = entry.size >= 256 ? 0 : entry.size;
    dir[d + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[d + 2] = 0; // palette colors
    dir[d + 3] = 0; // reserved
    dir.writeUInt16LE(1, d + 4); // color planes
    dir.writeUInt16LE(32, d + 6); // bits per pixel
    dir.writeUInt32LE(entry.png.length, d + 8);
    dir.writeUInt32LE(offset, d + 12);
    offset += entry.png.length;
  });

  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.png)]);
}

const outDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(outDir, { recursive: true });

const grid = buildBaseGrid();
const sizes = [16, 32, 48, 64, 128, 256];
const entries = sizes.map((size) => ({ size, png: encodePngNearest(grid, size) }));

const png256 = entries.find((e) => e.size === 256).png;
fs.writeFileSync(path.join(outDir, 'icon.png'), png256);
fs.writeFileSync(path.join(outDir, 'icon.ico'), encodeIco(entries));

console.log(`Generated ${path.join(outDir, 'icon.png')} and ${path.join(outDir, 'icon.ico')}`);
