# Lunedy

Application de gestion et de formation pour organismes de formation. Installation et commandes : `README.md`.

## Règles

- **Dépôt public** : aucun secret, aucune donnée d'élève, aucun contenu de cours réel, ni dans le code, ni dans les données d'exemple, ni dans les messages de commit.
- Interface en français, au vouvoiement, sans tiret cadratin. Commentaires en français et rares.
- TypeScript strict, jamais `any`. Prettier en largeur 160.
- Interface sur UI SDK, habillée dans `components/ui` par les jetons de `app/globals.css` : contrat dans `docs/ui-sdk.md`.
- Toute entrée extérieure est validée par Zod (`lib/validations/`). Les droits se vérifient au plus près des données (`lib/session.ts`), pas dans `proxy.ts`.
- Une migration n'ajoute que : renommer ou retirer une colonne se fait en deux mises en ligne.
- Next 16 : lire `AGENTS.md`. Avec `cacheComponents`, une lecture de session ou de base se fait sous un `<Suspense>`.
- Un défaut de marque ne s'écrit jamais en dur : `lib/marque-base.ts`.

## Repères

- `app/(eleve)`, `app/(lecon)`, `app/(admin)`, `app/(formateur)` : les espaces. `app/api` : webhooks, API d'accès, fichiers.
- `lib/qualiopi/` : sessions, émargement, questionnaires, documents PDF, indicateurs. `lib/qualiopi/jury/` : épreuves, grilles, signatures.
- `lib/facturation/` : brouillons de facture dans l'outil relié par l'organisme (Pennylane, Qonto) ; Lunedy n'émet ni devis ni facture. Un outil de plus : sa fiche dans `outils.ts`, l'énumération `OutilFacturation`, un adaptateur. Essais contre `scripts/qa/fausse-facturation.ts` seulement, jamais un vrai compte.
- `lib/fonctions-base.ts` : fonctions que l'administration allume ou coupe.
- `lib/organisme/` et `scripts/orgs/` : plusieurs organismes sur un même serveur, une base chacun ; écrit mais pas encore éprouvé.
- `site/` : site de présentation, projet à part, hors des types et du lint de l'application.
- Vocabulaire du code : `Tag` est un groupe d'accès, `Etiquette` un tag de l'interface.
