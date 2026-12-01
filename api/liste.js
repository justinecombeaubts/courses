// Liste partagée à deux : stockée dans Supabase (table « listes », voir supabase.sql).
// Chaque téléphone envoie sa version, le serveur fusionne article par article (la modif la plus récente gagne).
// Variables Vercel : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (jamais envoyée au navigateur).
// La clé peut être une clé secrète récente (sb_secret_…) ou l'ancienne clé service_role (JWT).
import { readBody, tropDeRequetes } from './_lib/http.js';
import { fusionner } from '../shared/logic.js';

const CODE_OK = /^[A-Z]{3,10}-\d{4}$/;
const MAX_ARTICLES = 300;

const cleServeur = () => (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();

function supabase(path, init = {}) {
  const url = process.env.SUPABASE_URL.trim(), key = cleServeur();
  // une clé sb_secret_ n'est pas un JWT : elle passe seulement dans l'en-tête apikey
  const auth = key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {};
  return fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, ...auth, 'Content-Type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(10_000),
  });
}

async function lire(code) {
  const r = await supabase(`listes?code=eq.${encodeURIComponent(code)}&select=articles`);
  if (!r.ok) throw new Error(`supabase GET ${r.status} ${(await r.text()).slice(0, 160)}`);
  const rows = await r.json();
  return rows[0]?.articles || null;
}

const propre = it => ({
  id: String(it.id).slice(0, 40), nom: String(it.nom || '').slice(0, 60), quantite: String(it.quantite || '').slice(0, 30),
  rayon: String(it.rayon || 'autre').slice(0, 30), emoji: String(it.emoji || '🛒').slice(0, 16),
  coche: !!it.coche, source: String(it.source || '').slice(0, 10), u: Number(it.u) || 0, ...(it.del ? { del: true } : {}),
});

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.SUPABASE_URL || !cleServeur()) return res.status(503).json({ error: 'not_configured' });
  if (tropDeRequetes(req, 120)) return res.status(429).json({ error: 'rate' });

  const body = req.method === 'PUT' ? readBody(req) : {};
  const code = String(req.query?.code || body.code || '').toUpperCase();
  if (!CODE_OK.test(code)) return res.status(400).json({ error: 'bad_code' });

  try {
    if (req.method === 'GET') {
      const articles = await lire(code);
      if (!articles) return res.status(404).json({ error: 'not_found' });
      return res.status(200).json({ articles });
    }
    if (req.method === 'PUT') {
      if (!Array.isArray(body.articles) || body.articles.length > MAX_ARTICLES) return res.status(400).json({ error: 'bad_body' });
      const existants = (await lire(code)) || [];
      const articles = fusionner(existants, body.articles.filter(it => it && it.id).map(propre)).slice(0, MAX_ARTICLES);
      const w = await supabase('listes', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ code, articles, updated_at: new Date().toISOString() }),
      });
      if (!w.ok) throw new Error(`supabase POST ${w.status} ${(await w.text()).slice(0, 120)}`);
      return res.status(200).json({ articles });
    }
    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    console.error('liste error', e.message);
    return res.status(502).json({ error: 'storage' });
  }
}
