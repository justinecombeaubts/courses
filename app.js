// Courses : la liste de courses qui se range toute seule.
// 1. Le code découpe ta saisie (tapée ou dictée) et regarde s'il connaît déjà l'article.
// 2. Les articles inconnus partent en un seul appel à l'IA, qui choisit rayon + emoji.
// 3. Tu peux corriger : l'appli retient ta correction pour la prochaine fois.
import { RAYONS, rayonById } from './shared/rayons.js';
import { decouper, cle, rangerSansIA, fusionner, trouverExistant, lireImport } from './shared/logic.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const PREFIXE = DEMO ? 'courses-demo.' : 'courses.';

// ---------- stockage local (protégé : navigation privée, stockage bloqué…) ----------
const lireLocal = (k, def) => { try { return JSON.parse(localStorage.getItem(PREFIXE + k)) ?? def; } catch { return def; } };
const ecrireLocal = (k, v) => { try { localStorage.setItem(PREFIXE + k, JSON.stringify(v)); } catch { /* tant pis */ } };

let articles = lireLocal('articles', []);   // { id, nom, quantite, rayon, emoji, coche, source, u, del? }
let memoire = lireLocal('memoire', {});     // cle -> { nom, rayon, emoji, source: 'ia' | 'toi' }
let partage = DEMO ? null : lireLocal('partage', null); // { code }
const nouveaux = new Set();                 // ids à faire clignoter au prochain affichage

const id = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const visibles = () => articles.filter(a => !a.del);

function sauver({ synchro = true } = {}) {
  ecrireLocal('articles', articles);
  ecrireLocal('memoire', memoire);
  afficher();
  if (synchro) planifierEnvoi();
}

// ---------- affichage ----------
const echapper = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BADGES = { ia: ['✨ IA', 'ia'], memoire: ['🧠 mémoire', ''], toi: ['✏️ toi', 'toi'], dico: ['📖 hors ligne', ''] };

function ligneArticle(a) {
  const [txt, cls] = BADGES[a.source] || ['', ''];
  const attente = !a.rayon;
  return `<div class="article${a.coche ? ' ok' : ''}${attente ? ' attente' : ''}${nouveaux.has(a.id) ? ' nouveau' : ''}" data-id="${a.id}">
    <button class="emoji" type="button" data-edit aria-label="Modifier ${echapper(a.nom)}">${attente ? '✨' : echapper(a.emoji)}</button>
    <div class="texte" data-toggle>
      <div class="nom">${echapper(a.nom)}</div>
      <div class="meta">${a.quantite ? `<span>${echapper(a.quantite)}</span>` : ''}${attente ? '<span>l\'IA cherche le rayon…</span>' : txt ? `<span class="badge ${cls}">${txt}</span>` : ''}</div>
    </div>
    <button class="coche" type="button" data-toggle aria-label="${a.coche ? 'Remettre à acheter' : 'Pris'} ${echapper(a.nom)}" aria-pressed="${a.coche}">✓</button>
  </div>`;
}

function afficher() {
  let liste = visibles();
  const total = liste.length, aAcheter = liste.filter(a => !a.coche).length;
  $('#resume').textContent = total
    ? `${aAcheter} à acheter · ${total} articles dans ta liste`
    : 'Ta liste est vide.';
  $('#barre-remplie').style.width = total ? `${((total - aAcheter) / total) * 100}%` : '0';
  $('#vide').hidden = total > 0;

  const filtre = lireLocal('filtre', false);
  $('#btn-filtre').classList.toggle('actif', filtre);
  $('#btn-filtre').setAttribute('aria-pressed', filtre);
  const groupes = [];
  if (filtre) {
    liste = liste.filter(a => !a.coche);
    if (total && !liste.length) groupes.push('<p class="vide">🎉 <strong>Rien à acheter.</strong><br>Touche « À acheter » pour revoir toute la liste.</p>');
  }
  const enCours = liste.filter(a => !a.rayon);
  if (enCours.length) groupes.push(`<section class="rayon en-cours"><div class="rayon-titre">✨ <span>Rangement en cours…</span></div>${enCours.map(ligneArticle).join('')}</section>`);
  for (const r of RAYONS) {
    const items = liste.filter(a => a.rayon === r.id)
      .sort((x, y) => (x.coche - y.coche) || x.nom.localeCompare(y.nom, 'fr'));
    if (!items.length) continue;
    const reste = items.filter(a => !a.coche).length;
    groupes.push(`<section class="rayon${reste ? '' : ' fini'}" data-rayon="${r.id}">
      <div class="rayon-titre">${r.emoji} <span>${r.nom}</span><span class="compte">${reste ? `${reste} à acheter` : ''}</span></div>
      ${items.map(ligneArticle).join('')}
    </section>`);
  }
  $('#liste').innerHTML = groupes.join('');
  nouveaux.clear();

  const lab = $('#partage-label');
  lab.textContent = partage ? partage.code : 'Partager';
  $('#btn-partage').classList.toggle('actif', !!partage);
}

let minuteurToast;
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- ajout + rangement ----------
async function appelIA(noms) {
  if (DEMO) { // démo : on simule l'attente puis on range avec le dictionnaire
    await new Promise(r => setTimeout(r, 900));
    return noms.map(nom => ({ nom, ...(rangerSansIA(nom) || { rayon: 'autre', emoji: '🛒' }) }));
  }
  const res = await fetch('/api/ranger', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ noms }),
  });
  if (!res.ok) throw new Error(`ranger ${res.status}`);
  return (await res.json()).articles;
}

// Sans virgule et avec plusieurs mots (souvent une dictée), c'est l'IA qui découpe et range en un seul appel.
async function decouperTexte(texte) {
  const local = decouper(texte);
  if (DEMO || /[,;\n]/.test(texte) || texte.trim().split(/\s+/).length < 3) return local;
  try {
    const res = await fetch('/api/decouper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texte }) });
    if (!res.ok) throw new Error(res.status);
    const { articles } = await res.json();
    return articles.length ? articles.map(a => ({ ...a, deja: true })) : local;
  } catch { return local; }
}

async function ajouter(texte) {
  const saisis = await decouperTexte(texte);
  if (!saisis.length) return;
  const maintenant = Date.now();
  const aRanger = [];
  let dejaLa = 0, deMemoire = 0, parIA = 0;

  for (const s of saisis) {
    const k = cle(s.nom);
    const existant = trouverExistant(articles, s.nom);
    if (existant) {
      dejaLa++; existant.coche = false; existant.u = maintenant;
      if (s.quantite) existant.quantite = s.quantite;
      nouveaux.add(existant.id); continue;
    }
    const connu = memoire[k];
    const a = { id: id(), nom: connu?.nom || s.nom, quantite: s.quantite, rayon: connu?.rayon || null, emoji: connu?.emoji || '', coche: false, source: connu ? 'memoire' : 'ia', u: maintenant };
    if (connu) deMemoire++;
    else if (s.deja) Object.assign(a, { rayon: s.rayon, emoji: s.emoji, nom: s.nom }), memoire[k] = { nom: s.nom, rayon: s.rayon, emoji: s.emoji, source: 'ia' }, parIA++;
    else aRanger.push(a);
    articles.push(a); nouveaux.add(a.id);
  }
  sauver({ synchro: !aRanger.length });

  let horsLigne = 0;
  if (aRanger.length) {
    let reponses = null;
    try { reponses = await appelIA(aRanger.map(a => a.nom)); } catch (e) { console.warn(e); }
    aRanger.forEach((a, i) => {
      let r = reponses?.[i];
      if (r) parIA++;
      else { r = { nom: a.nom, ...(rangerSansIA(a.nom) || { rayon: 'autre', emoji: '🛒' }) }; a.source = 'dico'; horsLigne++; }
      Object.assign(a, { nom: r.nom || a.nom, rayon: r.rayon, emoji: r.emoji, u: Date.now() });
      if (a.source === 'ia') memoire[cle(a.nom)] = { nom: a.nom, rayon: a.rayon, emoji: a.emoji, source: 'ia' };
      nouveaux.add(a.id);
    });
    sauver();
  }

  const morceaux = [];
  if (parIA) morceaux.push(`✨ ${parIA} rangé${parIA > 1 ? 's' : ''} par l'IA`);
  if (deMemoire) morceaux.push(`🧠 ${deMemoire} de mémoire`);
  if (horsLigne) morceaux.push(`📖 ${horsLigne} sans IA (hors ligne)`);
  if (dejaLa) morceaux.push(`🔁 ${dejaLa} remis à acheter`);
  if (morceaux.length) toast(morceaux.join(' · '));
}

$('#saisie').addEventListener('submit', e => {
  e.preventDefault();
  const champ = $('#champ');
  const texte = champ.value.trim();
  if (!texte) { champ.focus(); return; }
  champ.value = '';
  ajouter(texte);
});

// ---------- cocher / modifier ----------
$('#liste').addEventListener('click', e => {
  const ligne = e.target.closest('.article');
  if (!ligne) return;
  const a = articles.find(x => x.id === ligne.dataset.id);
  if (!a) return;
  if (e.target.closest('[data-edit]')) return ouvrirEdition(a);
  if (e.target.closest('[data-toggle]') && a.rayon) {
    a.coche = !a.coche; a.u = Date.now();
    if (navigator.vibrate) navigator.vibrate(12);
    sauver();
  }
});

let enEdition = null, rayonChoisi = null;
function ouvrirEdition(a) {
  enEdition = a; rayonChoisi = a.rayon || 'autre';
  $('#ed-nom').value = a.nom; $('#ed-qte').value = a.quantite || ''; $('#ed-emoji').value = a.emoji || '';
  dessinerRayons();
  $('#feuille-article').showModal();
}
function dessinerRayons() {
  $('#ed-rayons').innerHTML = RAYONS.map(r =>
    `<button type="button" data-rayon="${r.id}" aria-pressed="${r.id === rayonChoisi}">${r.emoji} ${r.nom}</button>`).join('');
}
$('#ed-rayons').addEventListener('click', e => {
  const b = e.target.closest('[data-rayon]');
  if (!b) return;
  rayonChoisi = b.dataset.rayon;
  if (!$('#ed-emoji').value.trim()) $('#ed-emoji').value = rayonById(rayonChoisi).emoji;
  dessinerRayons();
});
$('#form-article').addEventListener('submit', () => {
  const a = enEdition; if (!a) return;
  const avant = { rayon: a.rayon, emoji: a.emoji, nom: a.nom };
  a.nom = $('#ed-nom').value.trim().slice(0, 60) || a.nom;
  a.quantite = $('#ed-qte').value.trim().slice(0, 30);
  a.emoji = [...$('#ed-emoji').value.trim()].slice(0, 4).join('') || rayonById(rayonChoisi).emoji;
  a.rayon = rayonChoisi; a.u = Date.now();
  if (a.rayon !== avant.rayon || a.emoji !== avant.emoji || a.nom !== avant.nom) {
    a.source = 'toi';
    memoire[cle(a.nom)] = { nom: a.nom, rayon: a.rayon, emoji: a.emoji, source: 'toi' };
    if (a.rayon !== avant.rayon) toast(`✏️ Noté : « ${a.nom} » ira toujours dans ${rayonById(a.rayon).nom}`);
  }
  nouveaux.add(a.id); enEdition = null;
  sauver();
});
$('#ed-annuler').addEventListener('click', () => $('#feuille-article').close());
$('#ed-suppr').addEventListener('click', () => {
  if (enEdition) { Object.assign(enEdition, { del: true, u: Date.now() }); enEdition = null; sauver(); }
  $('#feuille-article').close();
});

// ---------- dictée au micro (Web Speech API, intégrée à Chrome Android et Safari iOS) ----------
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Reco) {
  const micro = $('#btn-micro');
  micro.hidden = false;
  let reco = null;
  // La dictée continue tant que tu n'appuies pas de nouveau sur 🎤 (ou sur ＋).
  let ecoute = false, deja = '';
  const arreter = () => { if (!reco) return; ecoute = false; reco.stop(); };
  const demarrer = () => {
    reco = new Reco();
    reco.lang = 'fr-FR'; reco.interimResults = true; reco.continuous = false;
    let session = '';
    reco.onresult = e => {
      let fin = '', prov = '';
      for (const r of e.results) (r.isFinal ? (fin += ' ' + r[0].transcript) : (prov += ' ' + r[0].transcript));
      session = fin;
      $('#champ').value = (deja + fin + prov).trim();
    };
    reco.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { ecoute = false; toast('🎤 Autorise le micro dans les réglages du navigateur.'); } };
    reco.onend = () => {
      deja += session;
      if (ecoute) { try { demarrer(); return; } catch { /* on arrête */ } } // le navigateur coupe après chaque phrase : on relance une écoute neuve
      micro.classList.remove('ecoute'); $('#champ').placeholder = 'Lait, pâtes, litière…'; reco = null;
      const texte = $('#champ').value.trim();
      deja = '';
      if (texte) { $('#champ').value = ''; ajouter(texte); }
    };
    reco.start();
  };
  micro.addEventListener('click', () => {
    if (ecoute) return arreter();
    ecoute = true; deja = '';
    micro.classList.add('ecoute'); $('#champ').placeholder = 'Je t\'écoute… appuie sur 🎤 pour finir';
    demarrer();
  });
  $('#saisie').addEventListener('submit', e => { if (ecoute) { e.stopImmediatePropagation(); e.preventDefault(); arreter(); } }, true);
}

// ---------- options ----------
$('#btn-menu').addEventListener('click', () => $('#feuille-menu').showModal());
$('#feuille-menu').addEventListener('click', e => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  const maintenant = Date.now();
  if (action === 'vider-coches') {
    const n = visibles().filter(a => a.coche).length;
    visibles().filter(a => !a.coche).forEach(a => Object.assign(a, { coche: true, u: maintenant }));
    sauver(); toast('🧺 Tout est coché : rien à acheter');
  } else if (action === 'tout-vider') {
    if (!visibles().length || !confirm('Vider toute la liste ?')) return;
    visibles().forEach(a => Object.assign(a, { del: true, u: maintenant }));
    sauver();
  } else if (action === 'importer') {
    return ouvrirImport();
  } else if (action === 'memoire') {
    return afficherMemoire();
  } else if (action === 'demo') {
    location.href = '/?demo';
    return;
  }
  $('#feuille-menu').close();
});

// Import d'une liste existante (copiée depuis Notion, une note…) : tout est rangé et coché, rien à acheter.
function ouvrirImport() {
  const f = $('#feuille-partage');
  $('#partage-contenu').innerHTML = `<h2>📥 Importer une liste</h2>
    <p class="petit">Colle ta liste ou choisis un fichier exporté de Notion (.md). Les cases ☐ deviennent « à acheter ».</p>
    <input type="file" id="import-fichier" accept=".md,.txt,text/*" style="margin-bottom:10px;color:var(--muted)">
    <textarea id="import-texte" rows="8" style="width:100%;border-radius:12px;border:1px solid var(--line-strong);background:var(--card);color:var(--text);padding:10px;font:inherit"></textarea>
    <div class="actions" style="margin-top:12px"><button type="button" class="btn" id="fermer-f">Annuler</button><button type="button" class="btn primaire" id="go-import">Importer</button></div>`;
  $('#feuille-menu').close(); f.showModal();
  $('#fermer-f').onclick = () => f.close();
  $('#import-fichier').onchange = async e => { const fi = e.target.files[0]; if (fi) $('#import-texte').value = await fi.text(); };
  $('#go-import').onclick = async () => {
    const texte = $('#import-texte').value;
    f.close();
    const lignes = lireImport(texte);
    const maintenant = Date.now(), nouveauxArticles = [];
    for (const l of lignes) {
      const deja = articles.find(a => !a.del && cle(a.nom) === cle(l.nom));
      if (deja) { if (!l.coche) Object.assign(deja, { coche: false, u: maintenant }); continue; }
      const connu = memoire[cle(l.nom)];
      const a = { id: id(), nom: connu?.nom || l.nom, quantite: '', rayon: connu?.rayon || null, emoji: l.emoji || connu?.emoji || '', choisi: l.emoji, coche: l.coche, source: connu ? 'memoire' : 'ia', u: maintenant };
      articles.push(a); nouveauxArticles.push(a);
    }
    sauver({ synchro: false });
    const aRanger = nouveauxArticles.filter(a => !a.rayon);
    for (let i = 0; i < aRanger.length; i += 30) {
      const lot = aRanger.slice(i, i + 30);
      let rep = null;
      try { rep = await appelIA(lot.map(a => a.nom)); } catch { /* dictionnaire */ }
      lot.forEach((a, j) => {
        const r = rep?.[j] || { nom: a.nom, ...(rangerSansIA(a.nom) || { rayon: 'autre', emoji: '🛒' }) };
        Object.assign(a, { nom: r.nom || a.nom, rayon: r.rayon, emoji: a.choisi || r.emoji, source: rep ? 'ia' : 'dico', u: Date.now() }); delete a.choisi;
        if (rep) memoire[cle(a.nom)] = { nom: a.nom, rayon: a.rayon, emoji: a.emoji, source: 'ia' };
      });
      sauver({ synchro: false });
    }
    sauver();
    toast(`📥 ${nouveauxArticles.length} article${nouveauxArticles.length > 1 ? 's' : ''} importé${nouveauxArticles.length > 1 ? 's' : ''}`);
  };
}

function afficherMemoire() {
  const entrees = Object.values(memoire).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const f = $('#feuille-partage');
  $('#partage-contenu').innerHTML = `<h2>🧠 Ce que l'appli a appris</h2>
    <p class="petit">${entrees.length} article${entrees.length > 1 ? 's' : ''} connu${entrees.length > 1 ? 's' : ''} : ils sont rangés sans appeler l'IA.</p>
    <ul class="memoire-liste">${entrees.map(m => `<li><span>${echapper(m.emoji)}</span><span>${echapper(m.nom)}</span><span>${echapper(rayonById(m.rayon).nom)}${m.source === 'toi' ? ' · ✏️ toi' : ''}</span></li>`).join('') || '<li>Rien pour l\'instant.</li>'}</ul>
    <div class="actions"><button type="button" class="btn danger" id="oublier">Tout oublier</button><button type="button" class="btn primaire" id="fermer-f">Fermer</button></div>`;
  $('#feuille-menu').close();
  f.showModal();
  $('#fermer-f').onclick = () => f.close();
  $('#oublier').onclick = () => { if (confirm('Effacer tout ce que l\'appli a appris ?')) { memoire = {}; sauver({ synchro: false }); f.close(); } };
}

// ---------- partage à deux ----------
const MOTS = ['POMME', 'KIWI', 'MANGUE', 'CITRON', 'RADIS', 'CERISE', 'PRUNE', 'NOISETTE', 'OLIVE', 'FRAISE'];
const nouveauCode = () => `${MOTS[Math.floor(Math.random() * MOTS.length)]}-${String(Math.floor(1000 + Math.random() * 9000))}`;
const lienPartage = code => `${location.origin}/?liste=${code}`;

function ouvrirPartage() {
  if (DEMO) return toast('Le partage est désactivé en mode démo.');
  const f = $('#feuille-partage');
  const c = $('#partage-contenu');
  if (partage) {
    c.innerHTML = `<h2>🔗 Liste partagée</h2>
      <p class="petit">Tout le monde qui a ce code voit la même liste, mise à jour en quelques secondes.</p>
      <div class="code-partage">${partage.code}</div>
      <div class="actions" style="justify-content:center;margin:16px 0">
        <button type="button" class="btn primaire" id="envoyer-lien">📤 Envoyer le lien</button>
      </div>
      <div class="actions"><button type="button" class="btn danger" id="quitter">Quitter le partage</button><button type="button" class="btn" id="fermer-f">Fermer</button></div>`;
    $('#envoyer-lien').onclick = () => envoyerLien(partage.code);
    $('#quitter').onclick = () => { partage = null; ecrireLocal('partage', null); afficher(); f.close(); toast('La liste est de nouveau seulement sur ce téléphone.'); };
  } else {
    c.innerHTML = `<h2>🔗 Faire les courses à deux</h2>
      <p class="petit">Crée un code, envoie le lien à l'autre personne : vous verrez la même liste, et ce que l'un coche, l'autre le voit.</p>
      <button type="button" class="btn primaire large" id="creer">✨ Créer une liste partagée</button>
      <p class="petit" style="margin-top:16px">Tu as reçu un code ?</p>
      <div class="ligne"><input id="code-saisi" class="grow" placeholder="ex. POMME-4821" autocapitalize="characters"><button type="button" class="btn" id="rejoindre">Rejoindre</button></div>
      <div class="actions" style="margin-top:16px"><button type="button" class="btn" id="fermer-f">Fermer</button></div>`;
    $('#creer').onclick = async () => {
      const code = nouveauCode();
      if (await rejoindre(code, { creer: true })) { f.close(); ouvrirPartage(); }
    };
    $('#rejoindre').onclick = async () => {
      const code = $('#code-saisi').value.trim().toUpperCase().replace(/\s+/g, '');
      if (await rejoindre(code)) f.close();
    };
  }
  $('#fermer-f').onclick = () => f.close();
  if (!f.open) f.showModal();
}
$('#btn-partage').addEventListener('click', ouvrirPartage);
$('#btn-filtre').addEventListener('click', () => { ecrireLocal('filtre', !lireLocal('filtre', false)); afficher(); });

async function envoyerLien(code) {
  const url = lienPartage(code);
  try {
    if (navigator.share) await navigator.share({ title: 'Notre liste de courses', text: `Rejoins ma liste de courses (code ${code})`, url });
    else { await navigator.clipboard.writeText(url); toast('🔗 Lien copié'); }
  } catch { /* partage annulé */ }
}

async function rejoindre(code, { creer = false } = {}) {
  if (!/^[A-Z]{3,10}-\d{4}$/.test(code)) { toast('Code invalide (ex. POMME-4821)'); return false; }
  try {
    const res = creer
      ? await fetch('/api/liste', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, articles }) })
      : await fetch(`/api/liste?code=${encodeURIComponent(code)}`);
    if (res.status === 404) { toast('Aucune liste avec ce code.'); return false; }
    if (res.status === 503) { toast('Le partage n\'est pas encore configuré sur ce serveur.'); return false; }
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    partage = { code };
    ecrireLocal('partage', partage);
    articles = fusionner(articles, data.articles);
    sauver();
    toast(creer ? `🔗 Liste partagée créée : ${code}` : `🔗 Tu as rejoint la liste ${code}`);
    demarrerSynchro();
    return true;
  } catch (e) {
    console.warn(e); toast('Connexion impossible, réessaie dans un instant.'); return false;
  }
}

let minuteurEnvoi, envoiEnCours = false;
function planifierEnvoi() {
  if (!partage) return;
  clearTimeout(minuteurEnvoi);
  minuteurEnvoi = setTimeout(envoyer, 500);
}
async function envoyer() {
  if (!partage || envoiEnCours) return;
  envoiEnCours = true;
  try {
    const res = await fetch('/api/liste', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: partage.code, articles }) });
    if (res.ok) { articles = fusionner(articles, (await res.json()).articles); ecrireLocal('articles', articles); afficherSiCalme(); }
  } catch { /* hors ligne : on renverra au prochain changement */ }
  envoiEnCours = false;
}
async function recevoir() {
  if (!partage || document.hidden || envoiEnCours) return;
  try {
    const res = await fetch(`/api/liste?code=${encodeURIComponent(partage.code)}`);
    if (!res.ok) return;
    const avant = JSON.stringify(articles);
    articles = fusionner(articles, (await res.json()).articles);
    if (JSON.stringify(articles) !== avant) { ecrireLocal('articles', articles); afficherSiCalme(); }
  } catch { /* hors ligne */ }
}
// on ne redessine pas pendant qu'une feuille est ouverte (ça fermerait la saisie en cours)
const afficherSiCalme = () => { if (!document.querySelector('dialog[open]')) afficher(); };

let minuteurSynchro;
function demarrerSynchro() {
  clearInterval(minuteurSynchro);
  if (!partage) return;
  minuteurSynchro = setInterval(recevoir, 4000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) recevoir(); });

// ---------- démarrage ----------
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); // tap sur le fond = fermer
}

if (DEMO) {
  $('#bandeau-demo').hidden = false;
  if (!articles.length) {
    const exemple = [
      ['Bananes', '', 'fruits-legumes', '🍌', 'ia'], ['Tomates cerises', '', 'fruits-legumes', '🍅', 'memoire'],
      ['Baguette', '2', 'boulangerie', '🥖', 'memoire'], ['Lait d\'avoine', '', 'cremerie', '🥛', 'ia'],
      ['Œufs', '6', 'cremerie', '🥚', 'memoire'], ['Pâtes', '2 paquets', 'epicerie-salee', '🍝', 'ia'],
      ['Café', '', 'epicerie-sucree', '☕', 'memoire'], ['Croquettes pour chat', '', 'animaux', '🐱', 'toi'],
      ['Litière', '', 'animaux', '🪣', 'ia'], ['Papier toilette', '', 'hygiene', '🧻', 'ia'],
    ];
    articles = exemple.map(([nom, quantite, rayon, emoji, source], i) => ({ id: `demo${i}`, nom, quantite, rayon, emoji, source, coche: ![0, 3, 5, 7, 8].includes(i), u: Date.now() }));
    for (const a of articles) memoire[cle(a.nom)] = { nom: a.nom, rayon: a.rayon, emoji: a.emoji, source: a.source === 'toi' ? 'toi' : 'ia' };
    sauver({ synchro: false });
  }
}

afficher();
demarrerSynchro();
recevoir();

const codeLien = params.get('liste');
if (codeLien && !DEMO) {
  history.replaceState(null, '', '/');
  if (partage?.code !== codeLien.toUpperCase()) rejoindre(codeLien.toUpperCase());
}

if ('serviceWorker' in navigator && !DEMO && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
