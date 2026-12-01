// Découpe une phrase dictée (souvent sans ponctuation) en articles, et range chacun en même temps.
// « compotes yaourt pain avec des pattes » → Compotes, Yaourt, Pain, Pâtes (avec rayon + emoji).
import { generateJson } from './_lib/gemini.js';
import { readBody, tropDeRequetes } from './_lib/http.js';
import { RAYONS } from '../shared/rayons.js';
import { nettoyerRangement } from '../shared/logic.js';

export function buildPrompt(texte) {
  const rayons = RAYONS.map(r => `- ${r.id} : ${r.nom}`).join('\n');
  return `Voici une liste de courses dictée à voix haute en français, sans ponctuation, transcrite automatiquement :
« ${texte} »

Sépare-la en articles. Corrige les erreurs de transcription évidentes vers le produit de supermarché le plus probable (ex. « pattes » → « Pâtes »). Ignore les mots de liaison (et, puis, aussi, il faut, acheter…). Ne rajoute aucun article.
Pour chaque article : "nom" (court, majuscule au début, au singulier sauf usage : Pâtes, Œufs), "quantite" (ex. "2", "1 kg", "3 paquets", sinon ""), "rayon" (UNIQUEMENT un de ces identifiants) et "emoji" (UN emoji qui représente l'objet).
${rayons}

Réponds UNIQUEMENT avec ce JSON : { "articles": [ { "nom": "...", "quantite": "", "rayon": "...", "emoji": "..." } ] }`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method' }); }
  if (tropDeRequetes(req)) return res.status(429).json({ error: 'rate' });
  const texte = String(readBody(req).texte || '').trim().slice(0, 600);
  if (!texte) return res.status(400).json({ error: 'bad_body' });
  try {
    const { json } = await generateJson(buildPrompt(texte));
    const articles = (Array.isArray(json?.articles) ? json.articles : []).slice(0, 30)
      .map(a => ({ nom: String(a.nom || '').trim().slice(0, 60), quantite: String(a.quantite || '').trim().slice(0, 30), ...nettoyerRangement(a) }))
      .filter(a => a.nom);
    return res.status(200).json({ articles });
  } catch (e) {
    if (e.code === 'no_key') return res.status(503).json({ error: 'no_key' });
    console.error('decouper error', e.message);
    return res.status(502).json({ error: 'ai' });
  }
}
