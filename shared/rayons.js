// Les rayons, dans l'ordre où on les croise dans un supermarché.
// Fichier partagé : l'appli (navigateur) et la fonction IA (Vercel) lisent la même liste.
export const RAYONS = [
  { id: 'fruits-legumes', nom: 'Fruits & légumes', emoji: '🥕' },
  { id: 'boulangerie', nom: 'Boulangerie', emoji: '🥖' },
  { id: 'cremerie', nom: 'Crèmerie & œufs', emoji: '🧀' },
  { id: 'boucherie', nom: 'Boucherie & poisson', emoji: '🥩' },
  { id: 'epicerie-salee', nom: 'Épicerie salée', emoji: '🍝' },
  { id: 'epicerie-sucree', nom: 'Épicerie sucrée & petit-déj', emoji: '🍫' },
  { id: 'boissons', nom: 'Boissons', emoji: '🧃' },
  { id: 'surgeles', nom: 'Surgelés', emoji: '🧊' },
  { id: 'hygiene', nom: 'Hygiène & beauté', emoji: '🧴' },
  { id: 'entretien', nom: 'Entretien & maison', emoji: '🧽' },
  { id: 'animaux', nom: 'Animaux', emoji: '🐾' },
  { id: 'autre', nom: 'Autre', emoji: '🛍️' },
];

export const RAYON_IDS = RAYONS.map(r => r.id);
export const rayonById = id => RAYONS.find(r => r.id === id) || RAYONS[RAYONS.length - 1];
