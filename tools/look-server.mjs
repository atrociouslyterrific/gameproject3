// Run with node tools/look-server.mjs, then open /look?view=crossing&hud=0.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const port = Number(process.argv[2] || 8781);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml' };
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/favicon.ico') return res.writeHead(204).end();
    const name = path === '/look' || path === '/' ? '/index.html' : path;
    if (name.split('/').some(p => p.startsWith('.'))) throw Error();
    const file = await realpath(resolve(root, '.' + name));
    if (!file.startsWith(root + sep)) throw Error();
    let body = await readFile(file);
    if (path === '/look') body = body.toString().replace('</body>', '<script src="tools/look.js"></script></body>');
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/look?view=crossing&hud=0'));
