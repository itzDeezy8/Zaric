import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createCrcTable() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  return table;
}

const crcTable = createCrcTable();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcBuf = Buffer.alloc(4);
  const typeAndData = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(typeAndData), 0);

  return Buffer.concat([lenBuf, typeAndData, crcBuf]);
}

function generateSolarIconPng(size: number, isMaskable: boolean = false): Buffer {
  const width = size;
  const height = size;
  const rawBytes = Buffer.alloc((width * 4 + 1) * height);

  const cx = width / 2;
  const cy = height / 2;
  const radius = width * (isMaskable ? 0.38 : 0.44);

  let offset = 0;
  for (let y = 0; y < height; y++) {
    rawBytes[offset++] = 0; // Filter type: None
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      // Deep obsidian space base
      let r = 9;
      let g = 9;
      let b = 15;
      let a = 255;

      // Outer solar glow
      if (dist < radius) {
        const factor = 1 - (dist / radius);
        r = Math.min(255, Math.round(9 + 230 * factor * factor));
        g = Math.min(255, Math.round(9 + 150 * factor * factor));
        b = Math.min(255, Math.round(15 + 20 * factor));
      }

      // Diamond star core
      const manhattan = Math.abs(dx) + Math.abs(dy);
      const diamondRadius = width * 0.16;
      if (manhattan < diamondRadius) {
        const dFactor = 1 - (manhattan / diamondRadius);
        r = 254;
        g = Math.round(200 + 40 * dFactor);
        b = Math.round(50 + 100 * dFactor);
      }

      // 8 Ray beams
      const rayThick = 2.5;
      if ((Math.abs(dx) < rayThick && Math.abs(dy) < width * 0.4) ||
          (Math.abs(dy) < rayThick && Math.abs(dx) < width * 0.4) ||
          (Math.abs(dx - dy) < rayThick && dist < width * 0.35) ||
          (Math.abs(dx + dy) < rayThick && dist < width * 0.35)) {
        r = 250;
        g = 210;
        b = 100;
      }

      // Center Eye
      if (dist < width * 0.04) {
        r = 255;
        g = 250;
        b = 200;
      }

      rawBytes[offset++] = r;
      rawBytes[offset++] = g;
      rawBytes[offset++] = b;
      rawBytes[offset++] = a;
    }
  }

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // Bit depth: 8
  ihdr[9] = 6; // Color type: RGBA (6)
  ihdr[10] = 0; // Compression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace
  const ihdrChunk = writeChunk('IHDR', ihdr);

  // IDAT (Deflated raw data)
  const compressed = zlib.deflateSync(rawBytes, { level: 9 });
  const idatChunk = writeChunk('IDAT', compressed);

  // IEND
  const iendChunk = writeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const pubDir = path.resolve(process.cwd(), 'public');
fs.writeFileSync(path.join(pubDir, 'pwa-192x192.png'), generateSolarIconPng(192));
fs.writeFileSync(path.join(pubDir, 'pwa-512x512.png'), generateSolarIconPng(512));
fs.writeFileSync(path.join(pubDir, 'pwa-maskable-512x512.png'), generateSolarIconPng(512, true));
fs.writeFileSync(path.join(pubDir, 'apple-touch-icon.png'), generateSolarIconPng(180));
console.log('Successfully generated PWA compliant icons!');
