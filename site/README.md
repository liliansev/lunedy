# Page de présentation de Lunedy

Site statique (Astro) : une page, un blog et deux pages légales, sans serveur ni service extérieur. Les polices sont servies par le site, aucun traceur.

```bash
cd site
pnpm install
pnpm dev      # http://localhost:4321
pnpm build    # vérifie les types, puis écrit dist/
```

## Où changer quoi

| Ce qui change | Fichier |
| --- | --- |
| Prix, paliers, installation, maintenance, support | `src/donnees/offres.ts` |
| Fonctions disponibles et à venir | `src/donnees/fonctions.ts` |
| Nom, titre, description, lien de la démo | `src/donnees/site.ts` |
| Éditeur, contact, hébergeur (pages légales, pied) | `src/donnees/editeur.ts` |
| Questions fréquentes | `src/donnees/questions.ts` |
| Personnes imaginées, leurs photos et leurs écrans | `src/donnees/personnages.ts` |
| Grille du jury | `src/donnees/jury.ts` |
| Les 33 indicateurs | `src/donnees/indicateurs.ts` |
| Extrait de code cité | `src/donnees/code.ts` |
| Icônes | `src/donnees/icones.ts` |
| Articles du blog | `src/content/blog/` |
| Rubriques du blog, renvoi en fin d'article | `src/donnees/rubriques.ts` |

Un montant ne s'écrit jamais dans un composant : la page, les questions et le tableau lisent tous `offres.ts`.

La typographie française (espaces insécables, apostrophes) se pose toute seule sur le HTML, dans `src/middleware.ts`.

## Règle de vérité

Une fonction n'est « disponible » que si elle est dans l'application, sur la branche `main`. Sinon, elle reste dans la liste « à venir ». Une fonction présente dans `main` mais jamais essayée pour de vrai y reste aussi : c'est le cas du lien avec Pennylane, Abby et Sellsy. Celui avec Qonto a été essayé dans l'espace de test de Qonto.

La page ne promet jamais la certification Qualiopi, ne montre ni client, ni avis, ni note, et dit que ses personnages sont imaginés.

## Mise en ligne

Adresse : https://lunedy.fr, réglée dans `astro.config.mjs`. Image : `deploy/site/Dockerfile`, à construire depuis la racine du dépôt.

```bash
docker build -f deploy/site/Dockerfile -t lunedy-site .
docker run -e SITE_CODE=<8 lettres ou chiffres au moins> -p 3000:3000 lunedy-site
```

Le site est **fermé par défaut** : il demande le code `SITE_CODE` (variable du serveur, jamais dans le dépôt) et n'est pas indexé. Un lien `https://lunedy.fr/?code=<code>` l'ouvre d'un geste. Pour l'ouvrir à tous, construire avec `--build-arg SITE_OUVERT=1` : la compilation refuse tant qu'une information légale manque (`src/donnees/ouverture.ts`).

À régler avant l'ouverture :

- [ ] **Accord de Lilian** pour ouvrir.
- [x] **Licence** : AGPL-3.0, fichier `LICENSE` à la racine du dépôt.
- [ ] **Marque** : faire examiner le nom, proche d'une marque « lunedi » déjà déposée.
- [x] **Éditeur, contact et lieu du serveur** : `src/donnees/editeur.ts`.
- [x] **Lien de la démo** : `LIEN_DEMO`, un rendez-vous de 30 minutes propre à Lunedy.

## Documents

- [docs/DESIGN-LP.md](docs/DESIGN-LP.md) : direction visuelle, jetons, règles, références.
- [docs/BLOG.md](docs/BLOG.md) : écrire, faire relire et publier un article, sujets à venir.
- [docs/portraits.md](docs/portraits.md) : comment les portraits ont été faits.
