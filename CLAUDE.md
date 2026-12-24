# Lunedy

Application de gestion et de formation pour organismes de formation. Installation et commandes : `README.md`.

## Règles

- **Dépôt public** : aucun secret, aucune donnée d'élève, aucun contenu de cours réel, ni dans le code, ni dans les données d'exemple, ni dans les messages de commit.
- Interface en français, au vouvoiement, sans tiret cadratin. Commentaires en français et rares.
- TypeScript strict, jamais `any`. Prettier en largeur 160.
- Interface sur UI SDK, habillée dans `components/ui` par les jetons de `app/globals.css` : contrat dans `docs/ui-sdk.md`.
- Couleurs, couverture, densité au téléphone, marque blanche : `DESIGN.md`, à lire avant de toucher un écran.
- Toute entrée extérieure est validée par Zod (`lib/validations/`). Les droits se vérifient au plus près des données (`lib/session.ts`), pas dans `proxy.ts`.
- Une migration n'ajoute que : renommer ou retirer une colonne se fait en deux mises en ligne.
- Next 16 : lire `AGENTS.md`. Avec `cacheComponents`, une lecture de session ou de base se fait sous un `<Suspense>`.
- Un défaut de marque ne s'écrit jamais en dur : `lib/marque-base.ts`.

## Repères

- `app/(eleve)`, `app/(lecon)`, `app/(admin)`, `app/(formateur)` : les espaces. `app/api` : webhooks, API d'accès, fichiers.
- `lib/qualiopi/` : sessions, émargement, questionnaires, documents PDF, indicateurs. `lib/qualiopi/jury/` : épreuves, grilles, signatures.
- Émargement : règles pures dans `lib/qualiopi/emargement-regles.ts` (fenêtre, formateurs attendus, absences), écritures dans `emargement.ts`, lien et QR code dans `lien-emargement.ts`. Ce qui dépend d'un certificateur ou d'un organisme (délais, échelle, seuils, décisions du jury) se règle, il ne s'écrit pas dans le code. Contrôles : `scripts/qa/emargement.ts` et `scripts/qa/jury-calcul.ts`.
- Signature en ligne des conventions : `lib/qualiopi/signature-convention.ts` (envoi, relance, signatures, annulation), lien personnel `/convention/<jeton>`. Le PDF envoyé est figé en base et ne se redessine jamais ; pour le corriger, on annule et on renvoie. Une seule demande active par inscription (`active`, vide une fois annulée). Signature simple au sens d'eIDAS. Contrôle : `scripts/qa/convention-signature.ts`.
- `lib/facturation/` : brouillons de facture dans l'outil relié par l'organisme (Pennylane, Qonto, Abby, Sellsy) ; Lunedy n'émet ni devis ni facture. Seuls les outils de `OUTILS_PROPOSES` (`outils.ts`) se choisissent à l'écran : y ajouter un outil après un essai réussi sur un compte de test chez lui. Un outil de plus : sa fiche dans `outils.ts`, l'énumération `OutilFacturation`, un adaptateur. Essais contre `scripts/qa/fausse-facturation.ts`, ou le bac à sable de Qonto (`scripts/qa/qonto-bac-a-sable.ts`), jamais un vrai compte.
- `lib/fonctions-base.ts` : fonctions que l'administration allume ou coupe.
- `lib/organisme/` et `scripts/orgs/` : plusieurs organismes sur un même serveur, une base chacun ; éprouvé en local à 50 organismes et 5 000 inscrits (`scripts/charge/README.md`), jamais en production. Connexions à PostgreSQL sous un plafond commun (`connexions.ts`), organismes répartis entre processus (`repartition.ts`).
- Inscrits actifs : règle en une requête dans `lib/inscrits-actifs-regle.ts` (six états, un seul par personne et par mois), tour et mois arrêtés dans `lib/inscrits-actifs.ts`, page `/admin/actifs` : une seule liste, celle de l'état choisi (`?etat=`), 8 lignes par page ; un mois arrêté ne garde que la liste de ses actifs. Une nouvelle façon de suivre une formation s'ajoute à la requête et à `scripts/qa/inscrits-actifs.ts`.
- Offre d'un organisme hébergé : `lib/organisme/offre-hebergee.ts`, changée par `scripts/orgs/offre.ts` ; elle cache Qualiopi sans rien effacer.
- `scripts/demo/` : démo complète (organisme fictif, quatre rôles, faux services, remise à neuf chaque nuit), image dans `deploy/demo/`. Une nouvelle fonction qui se montre reçoit ses données dans `scripts/demo/donnees.ts`.
- `site/` : site de présentation, projet à part, hors des types et du lint de l'application.
- Vocabulaire du code : `Tag` est un groupe d'accès, `Etiquette` un tag de l'interface.
