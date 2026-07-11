#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 51200; // 50KB gzip budget

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'widget.js');

let raw;
try {
  raw = readFileSync(file);
} catch {
  console.error('dist/widget.js not found — run `npm run build` first.');
  process.exit(1);
}

const gzipped = gzipSync(raw, { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(1) + 'KB';

console.log(
  `widget.js: ${raw.length} bytes raw (${kb(raw.length)}), ${gzipped} bytes gzip (${kb(gzipped)}) — limit ${LIMIT_BYTES} bytes (${kb(LIMIT_BYTES)})`,
);

if (gzipped > LIMIT_BYTES) {
  console.error('FAIL: bundle exceeds the 50KB gzip budget.');
  process.exit(1);
}

console.log('OK: bundle is within budget.');
