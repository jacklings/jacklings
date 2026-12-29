// Serves the example page, the built player and three.js on this computer: `npm run example`.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(import.meta.dirname, '..'), PORT = Number(process.env.PORT ?? 8770);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.jacky': 'application/octet-stream',
};
/** Only these are served, so nothing else of the folder is. */
const SERVED = ['examples', 'dist', 'player.css'];
const THREE = join(dirname(fileURLToPath(import.meta.resolve('three'))), '..');

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://here').pathname);
  if (path === '/') return void response.writeHead(302, { location: '/examples/' }).end();
  const three = path.startsWith('/node_modules/three/');
  const file = three ? normalize(join(THREE, path.slice('/node_modules/three/'.length))) : normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
  const inside = three ? file.startsWith(THREE + sep) : SERVED.some(part => file === join(ROOT, part) || file.startsWith(join(ROOT, part) + sep));
  if (!inside || !existsSync(file) || !statSync(file).isFile()) return void response.writeHead(404).end('Not here.');
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(PORT, '127.0.0.1', () => console.log(`The example: http://127.0.0.1:${PORT}/   (Ctrl+C to stop)`));
