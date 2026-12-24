# Direction artistique : « Les protège-cahiers »

Choisie par Lilian le 24 décembre 2026, pour l'application et la page de présentation. L'image de départ : une rentrée, un cahier par matière, une couleur de protège-cahier par cahier. Les valeurs vivent dans `app/globals.css` (jetons) ; ce fichier dit à quoi elles servent.

## Couleurs

| Rôle | Jeton | Clair | Règle |
|---|---|---|---|
| Encre | `--ink`, `--ink-2`, `--ink-3` | `#231942` | Aubergine, jamais noir. `ink-3` reste un texte lisible (4,5:1) ; `ink-4` est décoratif. |
| Action | `--cta` | `#4a2b9c` | Un seul bouton plein par écran. En sombre, lavande sous l'encre. |
| Liens, focus, choix | `--marque-trait`, `--marque-texte`, `--choisi` | violet | Ce qui est choisi se dit par la surface `choisi`, pas par le jaune. |
| Jaune | `--marque` | `#ffc933` | Logo, compteurs, bouton posé sur une couverture. Jamais un texte sur fond clair. |
| Rubriques | `--matiere-*` | sept teintes | Rangent : menu, formations, tuiles d'accueil, dates. Toujours sous `--encre-matiere`. Ne disent jamais un état. |
| États | `--success`, `--warn`, `--error`, `--live` | | Toujours avec un mot ou une icône. Le corail `--live` est réservé au direct. |

- Une rubrique se pose par `styleMatiere("bleu")` (`lib/matiere.ts`), puis `bg-(--matiere) text-encre-matiere` (pastille, tuile) ou `fond-matiere` (teinte pâle en clair, foncée et saturée en sombre).
- La toile des automatisations suit le thème : blocs en cartes, une teinte par sorte d'étape (déclencheur jaune, action bleue, attente menthe, condition violette, objectif vert) sur la toile et dans le panneau ; l'accent n'y dit que le chemin parcouru.
- Rendez-vous (lives, créneaux) : tuile de date bleue à venir, papier éteint une fois passé, corail pendant un live en direct.
- Contrastes : 4,5:1 pour un texte, 3:1 pour un contour utile. En sombre, deux surfaces voisines s'écartent d'au moins 1,2, sauf une bande d'en-tête, que son filet sépare déjà.

## Couverture

La couverture violette (`Scene reliure`, `sceneClasses`) porte une seule chose par écran : ce qu'il faut faire maintenant. Reprendre une leçon, rejoindre une classe, signer un contrat, la réussite d'un module. Même dessin dans les deux thèmes, bouton jaune (`variant="jaune"`), second bouton à contour (`variant="scene"`). Jamais deux couvertures côte à côte.

## Lettres

Gabarito pour les titres et les chiffres clés, Figtree pour le texte, JetBrains Mono pour le code seulement. Les nombres qui s'alignent prennent `tabular-nums` (classe `donnee`).

## Densité

- Téléphone (moins de 640 px) : marge de page 16, carte 16, ligne de liste 12, titre de page 22 px, contrôles de 36 px, lignes de 44 à 56 px, texte 14 px, détail 13 px. Au premier écran, du contenu, pas des en-têtes.
- La zone de toucher reste de 44 px (`cible-tactile`), un champ garde 16 px pour éviter le zoom.
- Une liste ne s'emboîte pas dans une carte elle-même dans une carte : un cadre, des filets.
- Ce qui est fini ou secondaire se replie avec son nombre (« Déjà fait 3 »).

## Marque blanche

Un organisme règle sa couleur par `MARQUE_ACCENT` : `lib/marque-base.ts` en tire l'accent, ses traits et ses contrastes, sur des gris neutres. Aucune couleur de Lunedy ne s'écrit en dur dans un écran.

## Contrôler un écran

Clair et sombre, 393 et 1440 px, sur l'application compilée (sessions Playwright dans `SESSIONS`, liste de pages en JSON) :

- `scripts/qa/contenus-rognes.mjs` : rien ne dépasse ni ne se coupe, à 393 puis 320 px ;
- `scripts/qa/cibles-tactiles.mjs` : chaque cible fait 44 px au toucher ;
- `scripts/qa/sombre-scan.mjs` : ce qui se distingue mal en sombre ;
- `scripts/qa/sous-titres.js` : un sous-titre tient sur une ligne.

Puis une relecture par quelqu'un qui n'a pas dessiné l'écran.
