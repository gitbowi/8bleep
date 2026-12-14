import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// 32x32 crisp pixel-art "Synth Equalizer 8" icon for 8bleep (Option 3)
// Scales with exact integer nearest-neighbor ratios to 64, 128, and 256px.
function hexToRgba(hex, alpha = 255) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, alpha];
}

function build32x32Grid() {
  const N = 32;
  const grid = Array.from({ length: N }, () =>
    Array.from({ length: N }, () => [0, 0, 0, 0])
  );

  const setPx = (x, y, hex) => {
    if (x >= 0 && x < N && y >= 0 && y < N) {
      grid[y][x] = hexToRgba(hex);
    }
  };

  const fillRect = (x, y, w, h, hex) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        setPx(x + dx, y + dy, hex);
      }
    }
  };

  // 1. Rounded-square dark slate tile (margin 1px on each side -> 30x30 tile at x/y 1..30)
  // Using circular corner radius for an authentic sleek pixel rounded-square silhouette
  const inTile = (x, y) => {
    if (x < 1 || x > 30 || y < 1 || y > 30) return false;
    const dx = x < 6 ? 6 - x : x > 25 ? x - 25 : 0;
    const dy = y < 6 ? 6 - y : y > 25 ? y - 25 : 0;
    return dx * dx + dy * dy <= 25;
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!inTile(x, y)) continue;
      // Subtle vertical slate gradient inside tile
      const bg = y < 11 ? '#182130' : y < 22 ? '#141c29' : '#101722';
      setPx(x, y, bg);
    }
  }

  // Crisp outer 1px pixel border + subtle inner bevel highlight
  for (let y = 1; y <= 30; y++) {
    for (let x = 1; x <= 30; x++) {
      if (!inTile(x, y)) continue;
      const isOuter = !inTile(x - 1, y) || !inTile(x + 1, y) || !inTile(x, y - 1) || !inTile(x, y + 1);
      if (isOuter) {
        setPx(x, y, '#070a10');
      } else {
        // Inner bevel: top & left edges slightly lighter slate, bottom & right darker
        const touchesTop = !inTile(x, y - 2);
        const touchesLeft = !inTile(x - 2, y);
        const touchesBottom = !inTile(x, y + 2);
        const touchesRight = !inTile(x + 2, y);
        if (touchesTop || touchesLeft) {
          setPx(x, y, '#2a374d');
        } else if (touchesBottom || touchesRight) {
          setPx(x, y, '#0c111a');
        }
      }
    }
  }

  // 2. Stacked LED-bar numeral "8" (x=6..18, y=5..26, alternating 1px bright LED bars & 1px dark gaps)
  // 11 razor-sharp LED bars with 1px dark separator rows between them (5,7,9,11,13,15,17,19,21,23,25)
  const bars = [
    // [y, segments: [[xStart, width], ...], color]
    [5,  [[8, 9]],           '#00f5ff'], // top cap
    [7,  [[7, 11]],          '#00e1ff'], // upper shoulder
    [9,  [[6, 4], [15, 4]],  '#00c8ff'], // top loop
    [11, [[6, 4], [15, 4]],  '#00b2ff'], // top loop
    [13, [[6, 4], [15, 4]],  '#ffee00'], // top loop -> yellow transition
    [15, [[7, 11]],          '#ffe000'], // center waist
    [17, [[6, 4], [15, 4]],  '#ffb700'], // bottom loop
    [19, [[6, 4], [15, 4]],  '#ff8c00'], // bottom loop
    [21, [[6, 4], [15, 4]],  '#ff7000'], // bottom loop
    [23, [[7, 11]],          '#ff5800'], // lower shoulder
    [25, [[8, 9]],           '#f03e00']  // bottom cap
  ];

  for (const [y, segs, color] of bars) {
    for (const [sx, sw] of segs) {
      fillRect(sx, y, sw, 1, color);
    }
  }

  // 3. Pulsing 8-bit soundwave arcs on the right side (x=21..26), mirroring cyan -> amber gradient
  const wavePixels = [
    // Inner arc (x=21..22)
    [21, 14, '#00d8ff'],
    [22, 15, '#00c4ff'],
    [22, 16, '#ff9900'],
    [21, 17, '#ff7b00'],

    // Middle arc (x=23..24)
    [23, 12, '#00e5ff'],
    [24, 13, '#00d4ff'],
    [24, 14, '#00c4ff'],
    [24, 15, '#00b4ff'],
    [24, 16, '#ff9f00'],
    [24, 17, '#ff8500'],
    [24, 18, '#ff6d00'],
    [23, 19, '#ff5900'],

    // Outer arc (x=25..26)
    [25, 10, '#00f0ff'],
    [26, 11, '#00deff'],
    [26, 12, '#00ccff'],
    [26, 13, '#00bcff'],
    [26, 14, '#00aeff'],
    [26, 15, '#00a4ff'],
    [26, 16, '#ffa200'],
    [26, 17, '#ff8800'],
    [26, 18, '#ff7200'],
    [26, 19, '#ff5e00'],
    [26, 20, '#f24a00'],
    [25, 21, '#e63c00']
  ];

  for (const [wx, wy, wc] of wavePixels) {
    setPx(wx, wy, wc);
  }

  return grid;
}

// Dedicated ultra-crisp 16x16 grid for tiny favicons & 16px ICO slot
function build16x16Grid() {
  const N = 16;
  const grid = Array.from({ length: N }, () =>
    Array.from({ length: N }, () => [0, 0, 0, 0])
  );

  const setPx = (x, y, hex) => {
    if (x >= 0 && x < N && y >= 0 && y < N) {
      grid[y][x] = hexToRgba(hex);
    }
  };

  const inTile = (x, y) => {
    if (x < 0 || x > 15 || y < 0 || y > 15) return false;
    const dx = x < 2 ? 2 - x : x > 13 ? x - 13 : 0;
    const dy = y < 2 ? 2 - y : y > 13 ? y - 13 : 0;
    return dx + dy <= 2;
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!inTile(x, y)) continue;
      const isOuter = !inTile(x - 1, y) || !inTile(x + 1, y) || !inTile(x, y - 1) || !inTile(x, y + 1);
      setPx(x, y, isOuter ? '#070a10' : y < 6 ? '#182130' : '#121926');
    }
  }

  // Bold 8 on x=3..8, y=2..13
  const rows16 = [
    [2,  [4, 5, 6, 7],    '#00f5ff'],
    [3,  [3, 4, 7, 8],    '#00d4ff'],
    [4,  [3, 4, 7, 8],    '#00b8ff'],
    [5,  [3, 4, 7, 8],    '#00a8ff'],
    [6,  [3, 4, 7, 8],    '#ffee00'],
    [7,  [4, 5, 6, 7],    '#ffdc00'],
    [8,  [3, 4, 7, 8],    '#ffae00'],
    [9,  [3, 4, 7, 8],    '#ff8800'],
    [10, [3, 4, 7, 8],    '#ff6c00'],
    [11, [3, 4, 7, 8],    '#ff5800'],
    [12, [4, 5, 6, 7],    '#f03e00']
  ];

  for (const [y, xs, color] of rows16) {
    for (const x of xs) setPx(x, y, color);
  }

  // Crisp 2-arc soundwave on x=10..13
  const wave16 = [
    [10, 6, '#00d8ff'],
    [11, 7, '#00c4ff'],
    [11, 8, '#ff9500'],
    [10, 9, '#ff7000'],

    [12, 4, '#00eeff'],
    [13, 5, '#00d4ff'],
    [13, 6, '#00beff'],
    [13, 7, '#00aaff'],
    [13, 8, '#ff9800'],
    [13, 9, '#ff7800'],
    [13, 10, '#ff5c00'],
    [12, 11, '#eb4200']
  ];
  for (const [x, y, c] of wave16) setPx(x, y, c);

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
  const srcSize = grid.length;
  const scale = size / srcSize;
  const rowBytes = size * 4 + 1;
  const raw = Buffer.alloc(rowBytes * size);

  for (let y = 0; y < size; y++) {
    const srcY = Math.min(srcSize - 1, Math.floor(y / scale));
    const rowOff = y * rowBytes;
    raw[rowOff] = 0; // PNG filter type: None
    for (let x = 0; x < size; x++) {
      const srcX = Math.min(srcSize - 1, Math.floor(x / scale));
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

const grid16 = build16x16Grid();
const grid32 = build32x32Grid();

const entries = [
  { size: 16,  png: encodePngNearest(grid16, 16) },
  { size: 32,  png: encodePngNearest(grid32, 32) },
  { size: 48,  png: encodePngNearest(grid32, 48) },
  { size: 64,  png: encodePngNearest(grid32, 64) },
  { size: 128, png: encodePngNearest(grid32, 128) },
  { size: 256, png: encodePngNearest(grid32, 256) }
];

const png256 = entries.find((e) => e.size === 256).png;
fs.writeFileSync(path.join(outDir, 'icon.png'), png256);
fs.writeFileSync(path.join(outDir, 'icon.ico'), encodeIco(entries));

console.log(`Generated ${path.join(outDir, 'icon.png')} and ${path.join(outDir, 'icon.ico')}`);
