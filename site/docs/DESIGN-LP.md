# Direction visuelle de la page Lunedy

Direction « Les protège-cahiers », choisie par Lilian le 24 décembre 2026 pour l'application et pour cette page. Mise en page « La classe », choisie par Lilian le 25 décembre 2026 parmi trois dessins : fond blanc, une photo de formation en grand avec deux écrans posés dessus, puis les visages sur leurs couleurs. Les jetons font foi dans `src/styles/base.css` ; ils reprennent ceux de l'application, à changer des deux côtés.

## L'idée

À l'école, chaque matière avait son protège-cahier : on retrouvait le bon cahier à sa couleur, avant même de lire l'étiquette. Lunedy range de la même façon les cours, les sessions, les jurys et l'audit. Le violet est la couverture commune, les sept autres couleurs disent de quoi l'on parle.

- **Public** : les organismes certifiés Qualiopi, et ceux qui veulent seulement vendre et donner leurs cours en ligne.
- **Sentiment visé** : gai, rangé, rassurant.
- **Signature de la page** : la feuille d'émargement du haut de page. Trois personnes ont signé, il manque le visiteur. Sa signature reste, et revient sur la feuille de lundi du dernier appel. Aucun autre outil n'a de raison d'avoir ce geste.

## Une section, une question

Pas de section sur le code ni sur l'auto-hébergement, à la demande de Lilian : les deux se disent dans les tarifs et dans les questions.

| Section | Question du visiteur | Ce qu'elle montre |
| --- | --- | --- |
| Haut de page | C'est quoi, pour qui ? | La promesse, une salle en pleine formation, la feuille à signer et un quiz corrigé |
| Trombinoscope | Et mes formateurs, mes stagiaires, mes jurés ? | Six profils à gauche, l'écran de la personne choisie à droite, sur sa couleur |
| Cours | Et si je veux seulement donner mes cours ? | Quatre blocs : vendre et enseigner en photo, suivre et attester en couleur |
| Session | Comment se passe une session ? | Un classeur à huit onglets : ce qui se passe, l'écran, et la pièce que l'étape laisse dans le dossier d'audit |
| Jury | Comment se décide une validation ? | Une vraie grille, à remplir |
| Indicateurs | Qu'est-ce que Lunedy couvre de Qualiopi ? | Les 33 indicateurs, un par un, avec ce que Lunedy garde et ce qui reste à prouver, puis le tableau de l'application |
| Fonctions | Qu'est-ce qui est prêt ? | Cinq fonctions qui marchent déjà, chacune avec son écran, ce qui vient ensuite et ce que Lunedy ne fait pas |
| Tarifs | Combien ? | Qui compte comme actif ; un seul tableau, deux offres hébergées, cinq paliers ; puis deux offres auto-hébergées |
| Questions | Et si… ? | Les objections qui restent |
| Dernier appel | Je m'y mets ? | Ce qu'est la démo et avec qui, une salle prête, et lundi prochain avec la signature du visiteur |

Les ancres `#qualiopi` et `#tarifs` sont appelées par le blog : elles ne changent pas de nom.

## Couleurs

| Rôle | Jeton | Valeur |
| --- | --- | --- |
| Indicateurs, dernier appel, bloc de l'attestation ; boutons sur fond clair | `--violet`, `--violet-appui` | `#4a2b9c`, `#371d7c` |
| Ce qu'une personne écrit, et les signes d'action | `--violet-trait` | `#6a45cf` |
| Texte sur le violet | `--sur-violet`, `--sur-violet-2` | `#ffffff`, `#dcd0fb` |
| Fonds calmes | `--papier`, `--lavande`, `--lavande-2` | `#ffffff`, `#f6f3fc`, `#ece6fa` |
| Encre | `--encre`, `--encre-2` | `#231942`, `#43386a` |
| Action principale sur le violet, logo | `--soleil` | `#ffc933` |
| Protège-cahiers | `--jaune`, `--bleu`, `--vert`, `--rose`, `--lilas`, `--orange`, `--menthe` | `#ffd766`, `#9fd6ff`, `#a9e5ad`, `#ffb3bd`, `#cdb8ff`, `#ffc79a`, `#9fe3dc` |

Cinq règles :

- Une couleur de protège-cahier range, elle ne décore pas. Elle dit la rubrique, la même du haut en bas de la page et dans l'application : cours rose, vente lilas, sessions et Qualiopi menthe, jurys bleu, personnes vert, agenda et accueil jaune, automatisations orange. Une offre prend la couleur de ce qu'elle ouvre.
- Deux exceptions, chacune avec ses propres repères : les sept critères Qualiopi, et les six personnes. Chaque personne a une couleur à elle, la même partout (`src/donnees/personnages.ts`) : Awa jaune, Bruno vert, Maëlle lilas, Yanis orange, Linh rose, Odile bleu.
- Sur une couleur, le texte est toujours à l'encre. Jamais de texte coloré sur fond clair, violet excepté.
- Un seul bouton plein par écran : celui de la barre s'éteint quand un autre est visible.
- Les signatures et les notes entourées sont en violet de trait. Un bouton n'emploie jamais cette teinte.

## Typographie

- **Titres** : Gabarito 700. Ronde et franche, elle rappelle les lettres de l'étiquette d'un cahier.
- **Texte** : Figtree, 400 à 700.
- Les deux sont libres (SIL OFL) et servies par le site.
- La grande promesse tient sur deux lignes, coupées au même endroit à toutes les largeurs, de 320 à 1 920 px. Au téléphone, sa taille se calcule sur la plus longue des deux : changer le texte demande de la remesurer.
- Un titre de section ne dépasse jamais la grande promesse, à aucune largeur (`--t-h2`).
- Un titre de section et son chapô s'empilent toujours : jamais le titre à gauche et le texte seul à droite.
- Aucun surtitre, aucun numéro de section, aucun titre qui finit par un point.

## Formes

- Une photo occupe toute la largeur de son bloc, et un écran de l'application se pose dessus sans jamais couper un visage. Les réglages de cadrage par largeur sont dans `Hero.astro` : à revoir si la photo change.
- Sans photo, un bloc de couleur porte son texte et un vrai écran qui en sort par le bas : trombinoscope, fonctions, « qui compte comme actif », tableau Qualiopi.
- `.couverture` : le protège-cahier. Un aplat de couleur, arrondi à 20 px, qui dépasse autour d'un écran de l'application.
- Les deux feuillets qui sortent sous une feuille signée prennent la couleur de sa rubrique, le second plus clair.
- Dans le trombinoscope, choisir et regarder se font sans défiler : dès 768 px, les six profils à gauche et l'écran à droite ; au téléphone, les six visages sur une ligne et l'écran juste dessous. Les visages restent petits (40 à 72 px), l'écran est le plus grand. La couleur de la personne choisie va d'un bord à l'autre, et son profil est le seul sur du blanc. Demande de Lilian du 25 décembre 2026, à la place d'une rangée de grands portraits.
- La session occupe une couverture menthe d'un bord à l'autre. Chaque étape est une page blanche avec sa ligne de marge rose ; sur ordinateur, les huit moments sont les onglets du classeur.
- `.pastille` : une icône pleine à l'encre (Phosphor, licence MIT) sur un petit carré de couleur.
- Un filet se pose par jeton, selon le fond : `--filet-encre` sur une couleur, `--filet-clair` sur le violet, `--contour-clair` pour un contrôle posé sur le violet. Un seul filet ouvre une liste, pas un sous chaque ligne ; le tableau des prix garde les siens.
- Sur ordinateur, dès 1 024 px, la page est pleine sans être serrée. Lilian a refusé les deux excès le 25 décembre 2026 : « trop resserrés, tout s'entasse », puis « le design m'ennuie, ya trop d'espace maintenant ». Trois règles en sortent :
  - deux sections voisines n'ont ni le même fond ni la même composition. Dans l'ordre : grande photo, profils et leur écran, blocs inégaux, classeur à onglets, grille avec sa jurée, cases et fiche, rangée qui défile, tableau et carte, questions en deux colonnes ;
  - deux écrans de l'application à la fois, pas plus (la rangée des fonctions en montre trois), et jamais une colonne vide à côté d'un grand visuel : on y met une personne, une définition ou un écran ;
  - 76 à 100 px entre deux sections (`--section`), 36 à 44 px sous une tête (`--tete`). Plus d'air ne remplace pas une composition.
- Un écran n'a jamais de marge blanche autour de son bloc : Lilian l'a trouvée « super moche » le 25 décembre. La capture se coupe juste à l'intérieur du bord, coins compris.
- Une capture ne s'affiche pas plus large que sa taille dans l'application, à peu de chose près : une grande place se remplit de couleur, pas de pixels étirés. Une prise de téléphone reste à 390 px au plus, le choix de la formule à 465 px, un écran du trombinoscope à 752 px. De 1 024 à 1 279 px, la colonne est trop étroite pour une prise d'ordinateur : la version `-etroit` ou `-mobile` la remplace.
- `Rail` : une rangée de cartes qui défile de côté, au doigt, avec sa position (« 2 sur 5 ») et deux flèches dès 640 px, au bout de la ligne du titre sur ordinateur. Avec `reperes`, elle devient sur ordinateur un classeur : une page à la fois, un onglet par moment. Sans JavaScript, les onglets se cachent et le moment revient sur la page.
- Au téléphone, `.deplier` (`src/scripts/deplier.ts`) ouvre la suite d'une longue liste : quatre critères sur sept, et le détail des offres auto-hébergées. Sans JavaScript, tout est ouvert.
- Cartes à 18 px, tuiles à 12 px, champs à 10 px, boutons en pilule. Aucun pointillé, aucune ombre de couleur.
- Le logo : l'initiale à l'encre sur un carré jaune, comme dans l'application.
- Une hauteur de coupe (`coupe` dans `Ecran.astro`) se compte en pixels de l'application et finit entre deux lignes. Elle se mesure sur la capture, pas à l'œil.
- Un survol se règle sous `@media (hover: hover)` dès qu'il change un fond : au doigt, il resterait collé sur ce qu'on vient de toucher.

## Photos

- Elles montrent les six personnes de la page, imaginées et générées. Demandes et date : `src/assets/photos/PROVENANCE.md`.
- Mur violet ou rose uni, bois clair, protège-cahiers mats sans texte, lumière de fenêtre : c'est ce qui les relie entre elles et à la palette.
- Aucun écran lisible, aucun logo, aucun texte dans une photo : ce que fait Lunedy se montre par une vraie capture posée dessus.
- Quatre photos, pas plus : haut de page, vendre, enseigner, dernier appel.
- L'image de partage (`public/partage.jpg`, 1200 × 630 px) reprend la promesse et la photo du haut de page : la refaire quand l'une des deux change.

## Écriture

- Vouvoiement, phrases courtes, verbes concrets. Pas de tiret long.
- Un seul geste principal, « Réserver ma démo », partout avec les mêmes mots.
- Chaque écran montré est une capture de l'application ; aucun n'est dessiné. Il finit entre deux lignes, et la phrase à côté ne dit que ce qu'on y voit. Fichiers et cadrages : `src/assets/ecrans/PROVENANCE.md`.
- Ce qui manque se dit : liste « à venir », indicateurs à prouver soi-même, question sur les devis et factures. Une fonction écrite mais pas encore essayée pour de vrai reste « à venir ».
- « Dans le dossier d'audit » (`session.ts`) nomme une pièce qui existe dans `lib/qualiopi/dossier.ts` : à relire quand ce fichier change.
- Ce qui n'est pas décidé ne s'écrit pas : la règle quand un organisme dépasse son palier, le délai de réponse par e-mail de l'offre hébergée.

## Mouvement

- Les signatures s'écrivent une fois à l'arrivée, puis plus rien ne bouge seul.
- Les deux écrans du haut de page se posent sur la photo à l'arrivée. Dans « Cours », les écrans finissent de monter pendant que leur bloc arrive : c'est le seul mouvement lié au défilement, en CSS (`animation-timeline`), et il ne s'étend pas aux autres sections.
- `prefers-reduced-motion` montre directement l'état final.
- La page reste entière sans JavaScript : la feuille, les prix et les réponses se lisent. Ce qui ne marche qu'avec lui se cache dans `@media (scripting: none)`.
- Au téléphone, choisir une personne amène son écran sous les yeux ; rien ne bouge s'il y est déjà.

## Clavier et texte agrandi

- « Aller au contenu » est le premier arrêt de tabulation.
- Dans les prix, haut et bas changent de palier, gauche et droite changent d'offre.
- Les points de rupture sont en `rem`, et la barre comme le tableau des prix se replient en `em` : tout tient avec un texte agrandi à 200 %.

## Un texte à côté d'une démonstration

Une phrase posée à côté d'un élément qui se manipule reste vraie après le geste : celle du jury suit les notes qui manquent, et celle des prix revient à la consigne dès qu'on touche au tableau.

## Contrôles

À refaire avant chaque changement visible, sur `dist/` :

- largeurs 320, 360, 390, 600, 768, 1024, 1280, 1440 et 1920 px : deux lignes de titre, aucun visage coupé par un écran, aucun défilement horizontal, aucun chevauchement ;
- contraste d'au moins 4,5:1 pour tout texte ;
- signature à la souris, au doigt et sans tracer ; au doigt, glisser vers le haut ou le bas depuis le cadre fait défiler la page, avant comme après la signature, et ne trace rien ; onglets et grille au clavier ; au doigt, relire la case qu'on vient de choisir ;
- premier arrêt de tabulation, prix aux flèches, texte à 150 et 200 % ;
- mouvement réduit, contraste forcé, et page sans JavaScript.

## Références consultées sur Mobbin

Principes retenus, aucun visuel ni texte repris.

| Section | Référence | Principe retenu |
| --- | --- | --- |
| Haut de page | [Teachable for Business](https://mobbin.com/sites/sections/47e666d6-bb2d-4f58-bf4c-b26436a70635), [Sana](https://mobbin.com/sites/sections/ddf89bd0-229e-4f64-8405-84186e405591) | Ce que la catégorie montre déjà : une capture à droite. À dépasser par un geste |
| Haut de page | [folk](https://mobbin.com/sites/sections/aafffe10-2e99-4439-b432-3a5e334c2d97), [Legora](https://mobbin.com/sites/sections/de997de8-3e43-4060-a258-2b2e10dea2ca) | Un seul objet, net, qui porte toute la promesse |
| Signature | [Contractbook](https://mobbin.com/sites/sections/c868d06a-ab5c-4c0c-a56e-b48f6ad059d4), [Linear](https://mobbin.com/sites/sections/8ae773d0-8926-4c6d-99a1-cc31f425dabd) | Une vraie signature manuscrite humanise un document |
| Session | [Seed](https://mobbin.com/sites/sections/0a635ee3-8326-4ebe-bd7f-89a3230a8d2e) | Une frise qui se lit dans l'ordre du temps |
| Documents | [Legora](https://mobbin.com/sites/sections/52da7800-f423-4600-b006-d45e08d7cbba) | Le document et ce qu'on en sait, côte à côte |
| Tarifs | [Lightdash](https://mobbin.com/sites/sections/923ce9ff-1152-446a-8654-ce0b7ff3e537), [Retool](https://mobbin.com/sites/sections/1c81921c-5508-4857-919e-dc8820f89c45), [Retool, auto-hébergement](https://mobbin.com/sites/sections/ec886bd7-cfbf-4c80-861d-bb69db7fe9fb) | Séparer nettement « hébergé par nous » et « chez vous » |
| Dernier appel | [Shopify Supply](https://mobbin.com/sites/sections/191f7874-a537-497c-8a04-272a1e36fa27), [DICE](https://mobbin.com/sites/sections/2637453b-9a0a-48b9-b432-7730757b4a2a) | Une date en grand suffit à donner envie d'y être |

Consultés pour les trois directions du 25 décembre 2026 : MasterClass, Kajabi, Teachable, Sana, Jasper, Wix, Toggl et Lovart. Trois principes en restent : des visages avant l'outil, un écran posé sur une photo, une couleur pleine par bloc.
