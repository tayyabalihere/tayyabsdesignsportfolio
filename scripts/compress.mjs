import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, brotliCompressSync } from 'node:zlib';
const directory = path.resolve('dist/assets');
for (const name of fs.readdirSync(directory)) {
  if (!/\.(js|css)$/.test(name)) continue;
  const file = path.join(directory, name);
  const bytes = fs.readFileSync(file);
  fs.writeFileSync(file + '.gz', gzipSync(bytes, { level: 9 }));
  fs.writeFileSync(file + '.br', brotliCompressSync(bytes));
}
console.log('Prepared gzip and Brotli assets for production.');
