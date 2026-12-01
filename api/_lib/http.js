// Petits outils communs aux fonctions Vercel.
export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

// Limite simple par adresse IP (en mémoire, par instance) pour protéger la clé Gemini.
const hits = new Map();
export function tropDeRequetes(req, max = 30, fenetreMs = 60_000) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim();
  const now = Date.now();
  const liste = (hits.get(ip) || []).filter(t => now - t < fenetreMs);
  liste.push(now);
  hits.set(ip, liste);
  if (hits.size > 5000) hits.clear();
  return liste.length > max;
}
