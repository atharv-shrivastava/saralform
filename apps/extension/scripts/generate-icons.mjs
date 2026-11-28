import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = path.resolve(import.meta.dirname, '../public/icons');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rows = [];
  const margin = Math.max(1, Math.floor(size * 0.12));
  const barThickness = Math.max(2, Math.floor(size * 0.16));

  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x += 1) {
      const idx = 1 + x * 4;
      // Simple FormSaathi "F" badge on deep blue #14498a
      let r = 20;
      let g = 73;
      let b = 138;
      const a = 255;

      const inLeftStem =
        x >= margin * 2 &&
        x < margin * 2 + barThickness &&
        y >= margin * 2 &&
        y < size - margin * 2;
      const inTopBar =
        x >= margin * 2 &&
        x < size - margin * 2 &&
        y >= margin * 2 &&
        y < margin * 2 + barThickness;
      const inMidBar =
        x >= margin * 2 &&
        x < size - margin * 3 &&
        y >= Math.floor(size * 0.45) &&
        y < Math.floor(size * 0.45) + barThickness;

      if (inLeftStem || inTopBar || inMidBar) {
        r = 255;
        g = 255;
        b = 255;
      }

      row[idx] = r;
      row[idx + 1] = g;
      row[idx + 2] = b;
      row[idx + 3] = a;
    }
    rows.push(row);
  }

  const raw = Buffer.concat(rows);
  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  fs.writeFileSync(path.join(OUT_DIR, `icon${size}.png`), createIconPng(size));
}
console.log(`Generated PNG icons in ${OUT_DIR}`);
