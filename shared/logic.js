// Logique pure de l'appli (sans DOM) : découpage d'une saisie, clés, dictionnaire de secours, fusion.
// Utilisée par l'appli, par la fonction de partage et par les tests (node --test).
import { RAYON_IDS } from './rayons.js';

const NOMBRES = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12,
};
const UNITES = 'kg|kilos?|g|grammes?|l|litres?|cl|ml|paquets?|boîtes?|boites?|bouteilles?|packs?|sachets?|pots?|tranches?|barquettes?|rouleaux|rouleau|tablettes?|douzaines?|bottes?|filets?|briques?';
const ARTICLES = /^(?:des|du|de la|les|le|la|une|un|quelques|encore)\s+|^(?:de l|l)['’]\s*/i;

const sansAccents = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Clé de comparaison : « Pâtes » et « pates » donnent la même, « Œufs » et « oeuf » aussi. */
export function cle(nom) {
  return sansAccents(String(nom).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae'))
    .replace(/['’]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map(m => (m.length > 3 ? m.replace(/(s|x)$/, '') : m)).join(' ');
}

const majuscule = s => s.charAt(0).toUpperCase() + s.slice(1);

/** Découpe « 2 kg de pommes, du lait et de la litière » en articles { nom, quantite }. */
export function decouper(texte) {
  const morceaux = String(texte || '')
    .replace(/[\n;]+/g, ',')
    .split(/,|\s+(?:et|puis|avec|plus)\s+/i)
    // dictée sans virgule : « des pâtes du lait » → on coupe devant chaque article
    .flatMap(m => m.split(/\s+(?=de l['’]|(?:des|du|de la|un|une|quelques|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|\d+)\s)/i))
    .map(m => m.trim().replace(/[.!?]+$/, ''))
    .filter(Boolean);

  const articles = [];
  for (let m of morceaux) {
    let quantite = '';
    const q = m.match(new RegExp(`^(\\d+(?:[.,]\\d+)?|(?:${Object.keys(NOMBRES).join('|')})\\b)\\s*(${UNITES})?\\b\\s*(?:de |d['’])?`, 'i'));
    if (q && (q[2] || /^\d/.test(q[1]) || q[1].toLowerCase() !== 'un' && q[1].toLowerCase() !== 'une')) {
      const n = NOMBRES[q[1].toLowerCase()] ?? q[1].replace(',', '.');
      quantite = [n, q[2]].filter(Boolean).join(' ');
      m = m.slice(q[0].length);
    }
    m = m.replace(ARTICLES, '').trim();
    if (m.length < 2) continue;
    articles.push({ nom: majuscule(m.slice(0, 60)), quantite });
  }
  return articles;
}

// Dictionnaire de secours : sert au mode démo et quand l'IA ne répond pas.
// Le premier mot-clé trouvé dans le nom gagne, donc les plus précis sont en haut.
const DICO = [
  ['pomme de terre|patate', 'fruits-legumes', '🥔'], ['jus', 'boissons', '🧃'], ['glace|surgele|frite', 'surgeles', '🧊'],
  ['croquette|patee|litiere|friandise chat|chat', 'animaux', '🐱'], ['chien', 'animaux', '🐶'],
  ['pomme', 'fruits-legumes', '🍎'], ['banane', 'fruits-legumes', '🍌'], ['tomate', 'fruits-legumes', '🍅'],
  ['carotte', 'fruits-legumes', '🥕'], ['salade|laitue', 'fruits-legumes', '🥬'], ['avocat', 'fruits-legumes', '🥑'],
  ['citron', 'fruits-legumes', '🍋'], ['orange|clementine', 'fruits-legumes', '🍊'], ['oignon|echalote', 'fruits-legumes', '🧅'],
  ['ail', 'fruits-legumes', '🧄'], ['champignon', 'fruits-legumes', '🍄'], ['brocoli|courgette|poivron|concombre|haricot vert|epinard|poireau', 'fruits-legumes', '🥦'],
  ['fraise', 'fruits-legumes', '🍓'], ['raisin', 'fruits-legumes', '🍇'], ['poire', 'fruits-legumes', '🍐'], ['kiwi', 'fruits-legumes', '🥝'],
  ['pain|baguette|brioche|croissant|viennoiserie', 'boulangerie', '🥖'],
  ['lait', 'cremerie', '🥛'], ['oeuf', 'cremerie', '🥚'], ['beurre', 'cremerie', '🧈'], ['fromage|emmental|comte|mozzarella|raclette|camembert', 'cremerie', '🧀'],
  ['yaourt|creme fraiche|creme|skyr|compote', 'cremerie', '🍶'],
  ['poulet|dinde', 'boucherie', '🍗'], ['steak|boeuf|viande|hache', 'boucherie', '🥩'], ['jambon|lardon|saucisse|bacon|porc', 'boucherie', '🥓'],
  ['saumon|poisson|thon frais|crevette|cabillaud', 'boucherie', '🐟'],
  ['pate|spaghetti|tagliatelle|penne|coquillette', 'epicerie-salee', '🍝'], ['riz', 'epicerie-salee', '🍚'], ['huile|vinaigre', 'epicerie-salee', '🫒'],
  ['sel|poivre|epice', 'epicerie-salee', '🧂'], ['sauce|ketchup|mayonnaise|moutarde|pesto', 'epicerie-salee', '🥫'], ['conserve|thon|mais|lentille|pois chiche', 'epicerie-salee', '🥫'],
  ['chips|apero|cacahuete', 'epicerie-salee', '🥨'], ['farine', 'epicerie-sucree', '🌾'],
  ['chocolat|nutella', 'epicerie-sucree', '🍫'], ['cafe', 'epicerie-sucree', '☕'], ['the|infusion', 'epicerie-sucree', '🍵'], ['cereale|muesli|flocon', 'epicerie-sucree', '🥣'],
  ['sucre', 'epicerie-sucree', '🍬'], ['biscuit|gateau|cookie', 'epicerie-sucree', '🍪'], ['miel', 'epicerie-sucree', '🍯'], ['confiture', 'epicerie-sucree', '🍓'],
  ['eau', 'boissons', '💧'], ['soda|coca|limonade', 'boissons', '🥤'], ['vin', 'boissons', '🍷'], ['biere', 'boissons', '🍺'],
  ['pizza', 'surgeles', '🍕'], ['dentifrice|brosse a dent', 'hygiene', '🪥'], ['shampo|gel douche|savon|deo|deodorant|coton|maquillage|creme visage', 'hygiene', '🧴'],
  ['papier toilette|pq|mouchoir', 'hygiene', '🧻'], ['serviette hygienique|tampon', 'hygiene', '🩸'],
  ['liquide vaisselle|eponge|lessive|javel|nettoyant|sac poubelle|essuie tout|pastille lave', 'entretien', '🧽'], ['ampoule|pile', 'entretien', '💡'],
];
const DICO_CLES = DICO.map(([mots, rayon, emoji]) => ({ mots: mots.split('|').map(cle), rayon, emoji }));

/** Rangement sans IA, par mots-clés. Renvoie null si aucun mot connu. */
export function rangerSansIA(nom) {
  const c = ` ${cle(nom)} `;
  for (const d of DICO_CLES) {
    if (d.mots.some(m => c.includes(` ${m} `) || c.includes(` ${m}`) && m.length > 4)) return { rayon: d.rayon, emoji: d.emoji };
  }
  return null;
}

/** Vérifie une réponse de l'IA : rayon connu et un vrai emoji, sinon valeurs sûres. */
export function nettoyerRangement(r) {
  const rayon = RAYON_IDS.includes(r?.rayon) ? r.rayon : 'autre';
  const e = String(r?.emoji || '').trim();
  const emoji = e && [...e].length <= 4 && /\p{Extended_Pictographic}/u.test(e) ? e : '🛒';
  return { rayon, emoji };
}

/** Fusionne deux listes : pour chaque article, la version modifiée le plus récemment gagne (même les suppressions). */
export function fusionner(a = [], b = []) {
  const parId = new Map();
  for (const it of [...a, ...b]) {
    if (!it || typeof it.id !== 'string') continue;
    const deja = parId.get(it.id);
    if (!deja || (it.u || 0) > (deja.u || 0)) parId.set(it.id, it);
  }
  const semaine = Date.now() - 7 * 864e5; // on oublie les suppressions de plus d'une semaine
  return [...parId.values()].filter(it => !it.del || (it.u || 0) > semaine);
}

/** Cherche un article déjà dans la liste : même nom d'abord, sinon un seul nom qui contient tous les mots dits. */
export function trouverExistant(articles, nom) {
  const k = cle(nom);
  const vivants = articles.filter(a => !a.del);
  const exact = vivants.find(a => cle(a.nom) === k);
  if (exact) return exact;
  const mots = k.split(' ');
  const proches = vivants.filter(a => { const m = cle(a.nom).split(' '); return mots.every(x => m.includes(x)); });
  return proches.length === 1 ? proches[0] : null;
}

/** Lit une liste exportée (Notion, Markdown) : « - [ ] Pain 🍞 » → à acheter, « - [x] » → déjà pris. Garde l'emoji choisi. */
export function lireImport(texte) {
  const lignes = String(texte || '').split(/\r?\n/);
  const aCases = lignes.some(l => /^\s*[-*]?\s*\[[ xX]\]/.test(l));
  if (!aCases) return decouper(texte).map(a => ({ nom: a.nom, coche: true, emoji: '' }));
  const sortie = [];
  for (const l of lignes) {
    const m = l.match(/^\s*[-*]?\s*\[([ xX])\]\s*(.*)$/);
    if (!m) continue;
    let reste = m[2].trim();
    const em = reste.match(/(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)\s*$/u);
    const emoji = em ? em[1] : '';
    if (em) reste = reste.slice(0, em.index).trim();
    if (reste.length < 2) continue;
    sortie.push({ nom: reste.charAt(0).toUpperCase() + reste.slice(1, 60), coche: m[1] !== ' ', emoji });
  }
  return sortie;
}
