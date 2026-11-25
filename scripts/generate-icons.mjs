import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createCarIconPNG(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(size * (size * 4 + 1));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0

    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = rowStart + 1 + x * 4;

      // Background GitHub Dark (#0d1117)
      let r = 13, g = 17, b = 23, a = 255;

      // Inner card (#161b22)
      if (nx > 0.08 && nx < 0.92 && ny > 0.08 && ny < 0.92) {
        r = 22; g = 27; b = 34;
      }

      // Car roof / cabin (#58a6ff)
      if (ny >= 0.28 && ny < 0.46) {
        const slope = (ny - 0.28) / 0.18;
        const left = 0.30 - slope * 0.08;
        const right = 0.70 + slope * 0.08;
        if (nx >= left && nx <= right) {
          r = 88; g = 166; b = 255;
          // Inner window (#0d1117)
          if (ny >= 0.32 && ny <= 0.44 && nx >= left + 0.04 && nx <= right - 0.04) {
            r = 13; g = 17; b = 23;
          }
        }
      }

      // Car main body (#1f6feb)
      if (nx >= 0.18 && nx <= 0.82 && ny >= 0.45 && ny <= 0.68) {
        r = 31; g = 111; b = 235;
      }

      // Headlights (#e6edf3)
      const hlLeft = Math.hypot(nx - 0.28, ny - 0.56);
      const hlRight = Math.hypot(nx - 0.72, ny - 0.56);
      if (hlLeft <= 0.055 || hlRight <= 0.055) {
        r = 230; g = 237; b = 243;
      }

      // Grille (#0d1117)
      if (nx >= 0.40 && nx <= 0.60 && ny >= 0.54 && ny <= 0.58) {
        r = 13; g = 17; b = 23;
      }

      // Wheels (#3fb950 accent)
      if (
        ((nx >= 0.22 && nx <= 0.33) || (nx >= 0.67 && nx <= 0.78)) &&
        ny > 0.68 &&
        ny <= 0.78
      ) {
        r = 63; g = 185; b = 80;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = path.resolve('public');
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createCarIconPNG(180));
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createCarIconPNG(192));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createCarIconPNG(512));
console.log('Ícones PNG do PWA gerados com sucesso!');
