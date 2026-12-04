// Genera scripts/icon.png (1024x1024) sin dependencias: PNG + zlib de Node.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const SIZE = 1024;

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const px = Buffer.alloc(SIZE * SIZE * 4);

function setPixel(x, y, r, g, b, a = 255) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  px[i] = r;
  px[i + 1] = g;
  px[i + 2] = b;
  px[i + 3] = a;
}

// Fondo: cuadrado redondeado con degradado vertical #1a1e2b → #0e0f15
const R = 180;
for (let y = 0; y < SIZE; y++) {
  const t = y / SIZE;
  const r = Math.round(26 - 12 * t);
  const g = Math.round(30 - 15 * t);
  const b = Math.round(43 - 20 * t);
  for (let x = 0; x < SIZE; x++) {
    const dx = x < R ? R - x : x >= SIZE - R ? x - (SIZE - R - 1) : 0;
    const dy = y < R ? R - y : y >= SIZE - R ? y - (SIZE - R - 1) : 0;
    const outside = dx > 0 && dy > 0 && dx * dx + dy * dy > R * R;
    if (outside) setPixel(x, y, 0, 0, 0, 0);
    else setPixel(x, y, r, g, b, 255);
  }
}

// Prompt ">" + "_" en acento #5b8cff
const AC = [91, 140, 255];

function stamp(cx, cy, rad) {
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy <= rad * rad) setPixel(cx + dx, cy + dy, AC[0], AC[1], AC[2]);
    }
  }
}

function line(x0, y0, x1, y1, rad) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    stamp(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, rad);
  }
}

line(320, 380, 470, 512, 44);
line(470, 512, 320, 644, 44);
for (let x = 545; x <= 745; x++) {
  for (let y = 598; y <= 654; y++) setPixel(x, y, AC[0], AC[1], AC[2]);
}

// Codificar PNG
const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA

const stride = SIZE * 4 + 1;
const raw = Buffer.alloc(SIZE * stride);
for (let y = 0; y < SIZE; y++) {
  raw[y * stride] = 0; // filtro None
  px.copy(raw, y * stride + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const idat = deflateSync(raw, { level: 9 });
const png = Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);

mkdirSync('scripts', { recursive: true });
writeFileSync('scripts/icon.png', png);
console.log(`icon.png generado (${SIZE}x${SIZE}, ${png.length} bytes)`);
