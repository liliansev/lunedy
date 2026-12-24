# Page de présentation de Lunedy

Site statique (Astro), une seule page, sans serveur ni service extérieur. Les polices sont servies par le site, aucun traceur.

```bash
cd site
pnpm install
pnpm dev      # http://localhost:4321
pnpm build    # vérifie les types, puis écrit dist/
```

## Où changer quoi

| Ce qui change | Fichier |
| --- | --- |
| Prix, paliers, installation, maintenance | `src/donnees/offres.ts` |
| Fonctions disponibles et à venir | `src/donnees/fonctions.ts` |
| Nom, titre, description, lien de la démo | `src/donnees/site.ts` |
| Questions fréquentes | `src/donnees/questions.ts` |
| Personnes imaginées, leurs photos et leurs écrans | `src/donnees/personnages.ts` |
| Grille du jury | `src/donnees/jury.ts` |
| Les 33 indicateurs | `src/donnees/indicateurs.ts` |
| Extraits de code cités | `src/donnees/code.ts` |

Un montant ne s'écrit jamais dans un composant : la page, les questions et le tableau lisent tous `offres.ts`.

La typographie française (espaces insécables, apostrophes) se pose toute seule sur le HTML, dans `src/middleware.ts`.

## Règle de vérité

Une fonction n'est « disponible » que si elle est dans l'application, sur la branche `main`. Sinon, elle reste dans la liste « à venir ». Deux pull requests ouvertes en livrent déjà. Le jour de leur fusion :

- [#2](https://github.com/liliansev/lunedy/pull/2), plusieurs salles de réunion par créneau : passer « Un lien de visio par créneau » en `disponible` et réécrire son détail ;
- [#3](https://github.com/liliansev/lunedy/pull/3), signature par QR code, barème et règle de décision du jury réglables : passer « Émargement par QR code » en `disponible`, puis reprendre les extraits de `code.ts` et la phrase des 15 et 30 minutes, qui deviennent un réglage par défaut.

La page ne promet jamais la certification Qualiopi, ne montre ni client, ni avis, ni note, et dit que ses personnages sont imaginés.

## Avant la mise en ligne

La page porte `noindex` et n'est publiée nulle part. À régler d'abord :

- [ ] **Licence** : la page dit « open source ». C'est vrai le jour où le dépôt porte une licence, pas avant.
- [ ] **Marque** : faire examiner le nom, proche d'une marque « lunedi » déjà déposée.
- [ ] **Domaine** : régler `site` dans `astro.config.mjs`, puis vérifier l'image de partage.
- [ ] **Lien de la démo** : `LIEN_DEMO` mène pour l'instant à un rendez-vous prévu pour une autre offre.
- [ ] **Mentions légales** et politique de confidentialité, à lier dans le pied de page.
- [ ] **Lieu d'hébergement** de l'offre hébergée : la réponse « Où sont mes données ? » l'annonce.
- [ ] **Comptage des stagiaires actifs** : la règle est écrite sur la page, le comptage reste à faire dans l'application. La période (mois en cours ou moyenne) reste à choisir.
- [ ] Retirer la ligne `robots` de `src/composants/Page.astro`.

## Documents

- [docs/DESIGN-LP.md](docs/DESIGN-LP.md) : direction visuelle, jetons, règles, références.
- [docs/portraits.md](docs/portraits.md) : comment les portraits ont été faits.
