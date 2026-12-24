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
| Prix, paliers, installation, maintenance, support | `src/donnees/offres.ts` |
| Fonctions disponibles et à venir | `src/donnees/fonctions.ts` |
| Nom, titre, description, lien de la démo | `src/donnees/site.ts` |
| Questions fréquentes | `src/donnees/questions.ts` |
| Personnes imaginées, leurs photos et leurs écrans | `src/donnees/personnages.ts` |
| Grille du jury | `src/donnees/jury.ts` |
| Les 33 indicateurs | `src/donnees/indicateurs.ts` |
| Extrait de code cité | `src/donnees/code.ts` |
| Icônes | `src/donnees/icones.ts` |

Un montant ne s'écrit jamais dans un composant : la page, les questions et le tableau lisent tous `offres.ts`.

La typographie française (espaces insécables, apostrophes) se pose toute seule sur le HTML, dans `src/middleware.ts`.

## Règle de vérité

Une fonction n'est « disponible » que si elle est dans l'application, sur la branche `main`. Sinon, elle reste dans la liste « à venir ». Une fonction présente dans `main` mais jamais essayée pour de vrai y reste aussi : c'est le cas du lien avec Pennylane, Abby et Sellsy. Celui avec Qonto a été essayé dans l'espace de test de Qonto.

La page ne promet jamais la certification Qualiopi, ne montre ni client, ni avis, ni note, et dit que ses personnages sont imaginés.

## Avant la mise en ligne

La page porte `noindex` et n'est publiée nulle part. À régler d'abord :

- [ ] **Licence** : la page dit « open source ». C'est vrai le jour où le dépôt porte une licence, pas avant.
- [ ] **Marque** : faire examiner le nom, proche d'une marque « lunedi » déjà déposée.
- [ ] **Domaine** : régler `site` dans `astro.config.mjs`, puis vérifier l'image de partage.
- [ ] **Lien de la démo** : `LIEN_DEMO` mène pour l'instant à un rendez-vous prévu pour une autre offre.
- [ ] **Mentions légales**, politique de confidentialité et contact, à lier dans le pied de page.
- [ ] **Lieu d'hébergement** de l'offre hébergée : la réponse « Où sont mes données ? » l'annonce.
- [ ] **Comptage des stagiaires actifs** : la règle est écrite sur la page, le comptage reste à faire dans l'application. La période (mois en cours ou moyenne) reste à choisir.
- [ ] Retirer la ligne `robots` de `src/composants/Page.astro`.

## Documents

- [docs/DESIGN-LP.md](docs/DESIGN-LP.md) : direction visuelle, jetons, règles, références.
- [docs/portraits.md](docs/portraits.md) : comment les portraits ont été faits.
