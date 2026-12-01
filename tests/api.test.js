import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, { buildPrompt } from '../api/ranger.js';

function fauxRes() {
  const r = { code: 200, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = c => { r.code = c; return r; };
  r.json = o => { r.body = o; return r; };
  return r;
}
const req = body => ({ method: 'POST', body, headers: { 'x-forwarded-for': String(Math.random()) } });

test('la consigne liste tous les rayons autorisés', () => {
  const p = buildPrompt(['Lait']);
  for (const id of ['fruits-legumes', 'cremerie', 'animaux', 'autre']) assert.ok(p.includes(id));
});

test('sans clé Gemini, la fonction répond 503 (l\'appli passe au dictionnaire)', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = fauxRes();
  await handler(req({ noms: ['Lait'] }), res);
  assert.equal(res.code, 503);
});

test('la réponse de l\'IA est vérifiée : rayon inconnu → autre', async () => {
  process.env.GEMINI_API_KEY = 'test';
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
    articles: [{ nom: 'Lait', rayon: 'cremerie', emoji: '🥛' }, { nom: 'Truc', rayon: 'rayon-inventé', emoji: 'abc' }],
  }) }] } }] }), { status: 200 });
  try {
    const res = fauxRes();
    await handler(req({ noms: ['lait', 'truc'] }), res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.body.articles, [
      { nom: 'Lait', rayon: 'cremerie', emoji: '🥛' }, { nom: 'Truc', rayon: 'autre', emoji: '🛒' },
    ]);
  } finally { globalThis.fetch = vrai; delete process.env.GEMINI_API_KEY; }
});

test('refuse une liste trop longue', async () => {
  const res = fauxRes();
  await handler(req({ noms: Array(31).fill('x') }), res);
  assert.equal(res.code, 400);
});

test('partage : une clé sb_secret_ passe dans apikey, sans Bearer', async () => {
  const { default: liste } = await import('../api/liste.js');
  process.env.SUPABASE_URL = 'https://exemple.supabase.co/';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
  const vrai = globalThis.fetch; const appels = [];
  globalThis.fetch = async (url, init) => { appels.push({ url, headers: init.headers }); return new Response('[{"articles":[{"id":"a","nom":"Lait","u":1}]}]', { status: 200 }); };
  try {
    const res = fauxRes();
    await liste({ method: 'GET', query: { code: 'POMME-1234' }, headers: { 'x-forwarded-for': '9.9.9.9' } }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.articles[0].nom, 'Lait');
    assert.equal(appels[0].headers.apikey, 'sb_secret_test');
    assert.equal(appels[0].headers.Authorization, undefined);
    assert.ok(appels[0].url.startsWith('https://exemple.supabase.co/rest/v1/listes?code=eq.POMME-1234'));
  } finally { globalThis.fetch = vrai; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});
