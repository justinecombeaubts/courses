# 🛒 Courses

**La liste de courses qui se range toute seule.** Tu tapes ou tu dictes « du lait, des pâtes et de la litière » : chaque article file dans son rayon, avec un emoji adapté. 🥛 🍝 🐱

Projet du défi **« 10 jours, 10 projets IA » · Jour 6/10**.

<img src="docs/capture.png" alt="Capture de l'appli Courses" width="300">

## ✨ Ce que fait l'appli

- **Rangement par l'IA** : pour un article inconnu, Gemini choisit un rayon parmi 12 (dans l'ordre d'un supermarché) et un emoji.
- **Mémoire** : un article déjà rangé ne repasse jamais par l'IA. C'est instantané et gratuit.
- **Tu corriges, elle retient** : tape sur l'emoji, change le rayon, et l'appli s'en souviendra la prochaine fois.
- **Dictée au micro** 🎤 : « des pâtes du beurre deux paquets de café » devient 3 articles, avec la quantité.
- **Ajout en lot** : toute une liste collée d'un coup part en **un seul** appel à l'IA.
- **À deux** 🔗 : un code (ex. `POMME-4821`) et un lien à envoyer. Ce que l'un coche, l'autre le voit en quelques secondes.
- **Hors ligne** : appli installable (PWA). Sans réseau, un dictionnaire de secours range les classiques.
- **Mode démo** : `/?demo`, sans IA ni compte, rien n'est envoyé.

> Le code découpe et se souvient, l'IA range, l'humain valide.

## 🧠 Comment ça marche

```
saisie (clavier ou micro)
  └─ le code découpe : « 2 kg de pommes, du lait » → [Pommes (2 kg), Lait]
       ├─ déjà connu ?  → mémoire locale (aucun appel)
       └─ inconnu       → /api/ranger → Gemini (rayon + emoji, JSON)
                            └─ réponse vérifiée : rayon hors liste → « Autre », faux emoji → 🛒
liste partagée → /api/liste → Supabase (fusion article par article, la modif la plus récente gagne)
```

| Fichier | Rôle |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | L'appli (HTML/CSS/JS sans framework, mobile-first) |
| `shared/rayons.js` | Les 12 rayons, partagés entre l'appli et le serveur |
| `shared/logic.js` | Découpage de la saisie, clés, dictionnaire de secours, fusion |
| `api/ranger.js` | Fonction Vercel : appel Gemini (gemini-flash-lite, repli gemini-3.8-flash) |
| `api/liste.js` | Fonction Vercel : liste partagée dans Supabase |
| `supabase.sql` | La table à créer |
| `tests/` | 12 tests (`npm test`) |

## 🚀 Déployer (pas à pas, sous Windows)

1. **Vercel** : sur https://vercel.com/new, importe le repo `courses`, laisse les réglages par défaut, puis « Deploy ».
2. **Clé Gemini** : Vercel > projet `courses` > Settings > Environment Variables, ajoute `GEMINI_API_KEY` (la même clé que pour NoXi, ou une nouvelle sur https://aistudio.google.com/apikey).
3. **Partage à deux (Supabase)** :
   - crée un projet sur https://supabase.com/dashboard ;
   - SQL Editor > New query, colle le contenu de `supabase.sql`, puis « Run » ;
   - Project Settings > API : copie l'URL du projet et la clé secrète `sb_secret_…` (ou l'ancienne clé `service_role`) ;
   - dans Vercel, ajoute `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`.
4. Deployments > « Redeploy » pour prendre en compte les variables.

## 💻 Lancer en local (PowerShell)

```powershell
git clone https://github.com/justinecombeaubts/courses
cd courses
npm test
# optionnel : crée un fichier .env.local avec GEMINI_API_KEY=... (et les variables Supabase)
npm run dev
# puis ouvre http://localhost:3000 (ou http://localhost:3000/?demo)
```

Aucune dépendance à installer : Node.js 20 ou plus suffit.

## 🛠️ Stack

HTML · CSS · JavaScript (modules ES) · PWA · Web Speech API · Vercel Functions · API Gemini · Supabase

---

Fait par **Justine Combeau**, développeuse Web & IA / Automation, en recherche d'alternance (3 jours en entreprise / 2 jours à l'école, Bachelor 3 IA & Automation, Digital Campus Paris).
Portfolio : https://mon-portfolio-justine-combeau.vercel.app
