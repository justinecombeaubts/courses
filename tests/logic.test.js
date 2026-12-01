import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decouper, cle, rangerSansIA, nettoyerRangement, fusionner } from '../shared/logic.js';

test('découpe une saisie tapée avec virgules et quantités', () => {
  assert.deepEqual(decouper('2 kg de pommes, du lait et de la litière'), [
    { nom: 'Pommes', quantite: '2 kg' }, { nom: 'Lait', quantite: '' }, { nom: 'Litière', quantite: '' },
  ]);
});

test('découpe une dictée sans ponctuation', () => {
  assert.deepEqual(decouper('des pâtes du beurre deux paquets de café').map(a => a.nom), ['Pâtes', 'Beurre', 'Café']);
  assert.equal(decouper('deux paquets de café')[0].quantite, '2 paquets');
});

test('garde les noms composés', () => {
  assert.deepEqual(decouper('pommes de terre, jus d\'orange').map(a => a.nom), ['Pommes de terre', 'Jus d\'orange']);
  assert.deepEqual(decouper('une baguette'), [{ nom: 'Baguette', quantite: '' }]);
  assert.equal(decouper('6 œufs')[0].quantite, '6');
});

test('la clé ignore accents, majuscules et pluriels', () => {
  assert.equal(cle('Pâtes'), cle('pate'));
  assert.equal(cle('Œufs'), cle('oeuf'));
});

test('le dictionnaire de secours range les classiques', () => {
  assert.equal(rangerSansIA('Lait demi-écrémé').rayon, 'cremerie');
  assert.equal(rangerSansIA('Pommes de terre').emoji, '🥔');
  assert.equal(rangerSansIA('Croquettes pour Ayla').rayon, 'animaux');
  assert.equal(rangerSansIA('Jus d\'orange').rayon, 'boissons');
  assert.equal(rangerSansIA('Truc inconnu'), null);
});

test('une réponse IA invalide est corrigée', () => {
  assert.deepEqual(nettoyerRangement({ rayon: 'rayon-bidon', emoji: 'pas un emoji' }), { rayon: 'autre', emoji: '🛒' });
  assert.deepEqual(nettoyerRangement({ rayon: 'boissons', emoji: '🥤' }), { rayon: 'boissons', emoji: '🥤' });
});

test('la fusion garde la version la plus récente de chaque article', () => {
  const now = Date.now();
  const a = [{ id: '1', nom: 'Lait', coche: false, u: now - 10 }, { id: '2', nom: 'Pain', u: now - 5 }];
  const b = [{ id: '1', nom: 'Lait', coche: true, u: now }, { id: '2', nom: 'Pain', del: true, u: now - 1 }];
  const out = fusionner(a, b);
  assert.equal(out.find(i => i.id === '1').coche, true);
  assert.equal(out.find(i => i.id === '2').del, true);
});

test('retrouve un article existant par son nom ou une partie unique', async () => {
  const { trouverExistant } = await import('../shared/logic.js');
  const liste = [{ id: '1', nom: 'Croquettes pour chat' }, { id: '2', nom: 'Lait' }, { id: '3', nom: 'Lait d\'avoine' }];
  assert.equal(trouverExistant(liste, 'croquettes').id, '1');
  assert.equal(trouverExistant(liste, 'lait').id, '2');
  assert.equal(trouverExistant(liste, 'pain'), null);
});

test('lit un export Notion avec cases et emojis', async () => {
  const { lireImport } = await import('../shared/logic.js');
  const r = lireImport('🛒 Courses\n\n- [ ]  Pain 🍞\n- [x]  Carotte🥕\n- [x]  Farine\n- [ ]  \n⚠️ Piles AA');
  assert.deepEqual(r, [
    { nom: 'Pain', coche: false, emoji: '🍞' }, { nom: 'Carotte', coche: true, emoji: '🥕' }, { nom: 'Farine', coche: true, emoji: '' },
  ]);
});
