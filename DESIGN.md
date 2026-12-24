# Direction artistique : « Les protège-cahiers »

Choisie par Lilian le 24 décembre 2026, pour l'application et la page de présentation. L'image de départ : une rentrée, un cahier par matière, une couleur de protège-cahier par cahier. Les valeurs vivent dans `app/globals.css` (jetons) ; ce fichier dit à quoi elles servent.

## Couleurs

| Rôle                | Jeton                                          | Clair        | Règle                                                                                                           |
| ------------------- | ---------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------- |
| Encre               | `--ink`, `--ink-2`, `--ink-3`                  | `#231942`    | Aubergine, jamais noir. `ink-3` reste un texte lisible (4,5:1) ; `ink-4` est décoratif.                         |
| Action              | `--cta`                                        | `#4a2b9c`    | Un seul bouton plein par écran. En sombre, lavande sous l'encre.                                                |
| Liens, focus, choix | `--marque-trait`, `--marque-texte`, `--choisi` | violet       | Ce qui est choisi se dit par la surface `choisi`, pas par le jaune.                                             |
| Jaune               | `--marque`                                     | `#ffc933`    | Logo, compteurs, bouton posé sur une couverture. Jamais un texte sur fond clair.                                |
| Rubriques           | `--matiere-*`                                  | sept teintes | Rangent : menu, formations, tuiles d'accueil, dates. Toujours sous `--encre-matiere`. Ne disent jamais un état. |
| États               | `--success`, `--warn`, `--error`, `--live`     |              | Toujours avec un mot ou une icône. Le corail `--live` est réservé au direct.                                    |

- Une rubrique se pose par `styleMatiere("bleu")` (`lib/matiere.ts`), puis `bg-(--matiere) text-encre-matiere` (pastille, tuile) ou `fond-matiere` (teinte pâle en clair, foncée et saturée en sombre).
- La toile des automatisations suit le thème : blocs en cartes, une teinte par sorte d'étape (déclencheur jaune, action bleue, attente menthe, condition violette, objectif vert) sur la toile et dans le panneau ; l'accent n'y dit que le chemin parcouru.
- Rendez-vous (lives, créneaux) : tuile de date bleue à venir, papier éteint une fois passé, corail pendant un live en direct.
- Contrastes : 4,5:1 pour un texte, 3:1 pour un contour utile. En sombre, deux surfaces voisines s'écartent d'au moins 1,2, sauf une bande d'en-tête, que son filet sépare déjà.

## Couverture

La couverture violette (`Scene reliure`, `sceneClasses`) porte une seule chose par écran : ce qu'il faut faire maintenant. Reprendre une leçon, rejoindre une classe, signer un contrat, la réussite d'un module. Même dessin dans les deux thèmes, bouton jaune (`variant="jaune"`), second bouton à contour (`variant="scene"`). Jamais deux couvertures côte à côte.

- Accueil de l'administration : la couverture prend le plus urgent (une feuille dont la signature va se fermer passe avant tout), le reste va dans « Ce qui vous attend ».
- Accueil d'un stagiaire : une étape à faire aujourd'hui ou en retard prend la couverture, « Reprendre » redevient une carte claire.

## Lettres

Gabarito pour les titres et les chiffres clés, Figtree pour le texte, JetBrains Mono pour le code seulement. Les nombres qui s'alignent prennent `tabular-nums` (classe `donnee`).

## Densité

- Téléphone (moins de 640 px) : marge de page 16, carte 16, ligne de liste 12, titre de page 22 px, contrôles de 36 px, lignes de 44 à 56 px, texte 14 px, détail 13 px. Au premier écran, du contenu, pas des en-têtes.
- La zone de toucher reste de 44 px (`cible-tactile`), un champ garde 16 px pour éviter le zoom.
- Une liste ne s'emboîte pas dans une carte elle-même dans une carte : un cadre, des filets.
- Ce qui est fini ou secondaire se replie avec son nombre (« Déjà fait 3 »). Une compétence validée par le juré se replie aussi.
- Une zone de toucher agrandie ou une marge ne passe jamais au-dessus d'un bouton voisin : elle s'étend du côté libre, ou elle laisse passer le toucher (`pointer-events-none`).

## Ce qui attend quelqu'un

- Une tâche se voit à trois endroits, avec le même nombre : l'accueil, l'entrée de navigation ou l'onglet, l'écran où elle se fait. Les tâches Qualiopi de l'administration se comptent dans `lib/qualiopi/a-traiter.ts`, jamais dans un écran.
- La carte « Ce qui vous attend » de l'accueil réunit les feuilles à faire signer, les conventions à contresigner, les factures à préparer, les questions, les livrables et les réclamations. Une ligne mène droit à l'élément quand il est seul, à la liste filtrée sinon. Elle ne reprend pas le nom « À traiter » du menu, dont la pastille ne compte que les questions, les livrables et les sujets proposés.
- Une page de contrôle dit son verdict d'abord, le détail ensuite.
- Un champ de réponse s'ouvre à la demande (« Répondre »), pas un par ligne.

## Réglages et longs formulaires

- Un long formulaire se découpe en lignes pliables (`SectionPliable`, `LignePliable` dans `components/admin/reglages/pliable.tsx`) : fermée, une ligne dit ce qu'elle contient ou ce qui manque ; une erreur ouvre la sienne et y mène.
- Un sujet à part a son onglet (« Fiche Qualiopi » d'une formation, `?onglet=fiche`). Sur un onglet, `EntetePage` prend `dansOnglet` : le titre de l'onglet ne se répète pas.
- « Enregistrer » reste visible en bas tant que quelque chose a changé. Une zone de texte prend sa hauteur de `rows`.

## Marque blanche

Un organisme règle sa couleur par `MARQUE_ACCENT` : `lib/marque-base.ts` en tire l'accent, ses traits et ses contrastes, sur des gris neutres. Aucune couleur de Lunedy ne s'écrit en dur dans un écran.

## Contrôler un écran

Clair et sombre, 393 et 1440 px, sur l'application compilée (sessions Playwright dans `SESSIONS`, liste de pages en JSON) :

- `scripts/qa/contenus-rognes.mjs` : rien ne dépasse ni ne se coupe, à 393 puis 320 px ;
- `scripts/qa/cibles-tactiles.mjs` : chaque cible fait 44 px au toucher ;
- `scripts/qa/boutons-couverts.mjs` : aucun bouton n'est caché par une marge ou un calque, à 393 et 1440 px ;
- `scripts/qa/sombre-scan.mjs` : ce qui se distingue mal en sombre ;
- `scripts/qa/sous-titres.js` : un sous-titre tient sur une ligne.

Puis une relecture par quelqu'un qui n'a pas dessiné l'écran.
