// Range des articles de courses : pour chaque nom, Gemini choisit un rayon (liste fermée) et un emoji.
// L'appli n'appelle cette fonction que pour les articles qu'elle ne connaît pas encore.
import { generateJson } from './_lib/gemini.js';
import { readBody, tropDeRequetes } from './_lib/http.js';
import { RAYONS } from '../shared/rayons.js';
import { nettoyerRangement } from '../shared/logic.js';

const MAX_ARTICLES = 30;

export function buildPrompt(noms) {
  const rayons = RAYONS.map(r => `- ${r.id} : ${r.nom}`).join('\n');
  return `Tu ranges une liste de courses française dans les rayons d'un supermarché.
Rayons autorisés (utilise UNIQUEMENT ces identifiants) :
${rayons}

Pour chaque article, donne :
- "rayon" : l'identifiant du rayon où on le trouve le plus souvent en France ;
- "emoji" : UN seul emoji qui représente l'objet lui-même le plus fidèlement possible (ex. lait → 🥛, litière → 🐱, éponge → 🧽, PQ → 🧻) ;
- "nom" : le nom tel quel, juste avec la bonne orthographe et une majuscule (ne traduis pas, ne change pas le sens).
Si un article n'est pas un produit de supermarché, mets "autre".

Articles (JSON) : ${JSON.stringify(noms)}

Réponds UNIQUEMENT avec ce JSON, dans le même ordre :
{ "articles": [ { "nom": "...", "rayon": "...", "emoji": "..." } ] }`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method' }); }
  if (tropDeRequetes(req)) return res.status(429).json({ error: 'rate' });

  const { noms } = readBody(req);
  if (!Array.isArray(noms) || !noms.length || noms.length > MAX_ARTICLES) return res.status(400).json({ error: 'bad_body' });
  const propres = noms.map(n => String(n ?? '').trim().slice(0, 60));
  if (propres.some(n => !n)) return res.status(400).json({ error: 'bad_body' });

  try {
    const { json, model } = await generateJson(buildPrompt(propres));
    const sortie = Array.isArray(json?.articles) ? json.articles : [];
    const articles = propres.map((nom, i) => {
      const r = sortie[i] || {};
      const nomIA = String(r.nom || '').trim().slice(0, 60);
      return { nom: nomIA || nom, ...nettoyerRangement(r) };
    });
    return res.status(200).json({ articles, model });
  } catch (e) {
    if (e.code === 'no_key') return res.status(503).json({ error: 'no_key' });
    console.error('ranger error', e.message);
    return res.status(502).json({ error: 'ai' });
  }
}
