// Serveur local pour tester sans Vercel : node dev/server.js puis http://localhost:3000
// Lit .env.local (GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) s'il existe.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(join(racine, '.env.local'))) {
  for (const l of readFileSync(join(racine, '.env.local'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    const nom = url.pathname.slice(5).replace(/[^a-z]/g, '');
    let corps = ''; for await (const c of req) corps += c;
    req.body = corps; req.query = Object.fromEntries(url.searchParams);
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    try { const { default: h } = await import(`../api/${nom}.js`); return h(req, res); }
    catch { return res.status(404).json({ error: 'not_found' }); }
  }
  const chemin = normalize(join(racine, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!chemin.startsWith(racine)) { res.statusCode = 403; return res.end(); }
  try { res.setHeader('Content-Type', TYPES[extname(chemin)] || 'application/octet-stream'); res.end(await readFile(chemin)); }
  catch { res.statusCode = 404; res.end('404'); }
}).listen(process.env.PORT || 3000, () => console.log(`Courses : http://localhost:${process.env.PORT || 3000}`));
