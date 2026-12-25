# Direction visuelle de la page Lunedy

Direction « Les protège-cahiers », choisie par Lilian le 24 décembre 2026 pour l'application et pour cette page. Les jetons font foi dans `src/styles/base.css` ; ils reprennent ceux de l'application, à changer des deux côtés.

## L'idée

À l'école, chaque matière avait son protège-cahier : on retrouvait le bon cahier à sa couleur, avant même de lire l'étiquette. Lunedy range de la même façon les cours, les sessions, les jurys et l'audit. Le violet est la couverture commune, les sept autres couleurs disent de quoi l'on parle.

- **Public** : les organismes certifiés Qualiopi, et ceux qui veulent seulement vendre et donner leurs cours en ligne.
- **Sentiment visé** : gai, rangé, rassurant.
- **Signature de la page** : la feuille d'émargement du haut de page. Trois personnes ont signé, il manque le visiteur. Sa signature reste, et revient sur le cahier de lundi du dernier appel. Aucun autre outil n'a de raison d'avoir ce geste.

## Une section, une question

| Section | Question du visiteur | Ce qu'elle montre |
| --- | --- | --- |
| Haut de page | C'est quoi, pour qui ? | La promesse, la feuille à signer, l'onglet « Cours seulement » |
| Cours | Et si je veux seulement donner mes cours ? | Page de vente, quiz, statistiques, attestation |
| Session | Comment se passe une session ? | Huit étapes, chacune avec son écran, de la convention au dossier d'audit |
| Trombinoscope | Et mes formateurs, mes stagiaires, mes jurés ? | L'écran de chaque personne |
| Indicateurs | Qu'est-ce que Lunedy couvre de Qualiopi ? | Les 33 indicateurs, un par un, avec ce que Lunedy garde et ce qui reste à prouver, puis le tableau de l'application |
| Jury | Comment se décide une validation ? | Une vraie grille, à remplir |
| Code | Et si je veux partir ? | L'argument d'abord, puis le code qui protège une signature |
| Fonctions | Qu'est-ce qui est prêt ? | Six fonctions qui marchent déjà, chacune avec son écran, et ce qui est « à venir » |
| Tarifs | Combien ? | Un seul tableau, deux offres hébergées, cinq paliers ; puis deux offres auto-hébergées, mêmes lignes (compris, à votre charge, support) |
| Questions | Et si… ? | Les objections qui restent |
| Dernier appel | Je m'y mets ? | Lundi prochain, avec la signature du visiteur |

## Couleurs

| Rôle | Jeton | Valeur |
| --- | --- | --- |
| Haut de page, indicateurs, dernier appel ; boutons sur fond clair | `--violet`, `--violet-appui` | `#4a2b9c`, `#371d7c` |
| Ce qu'une personne écrit, et les signes d'action | `--violet-trait` | `#6a45cf` |
| Texte sur le violet | `--sur-violet`, `--sur-violet-2` | `#ffffff`, `#dcd0fb` |
| Fonds calmes | `--papier`, `--lavande`, `--lavande-2` | `#ffffff`, `#f6f3fc`, `#ece6fa` |
| Encre | `--encre`, `--encre-2`, `--encre-3` | `#231942`, `#43386a`, `#5f5587` |
| Action principale sur le violet, logo | `--soleil` | `#ffc933` |
| Protège-cahiers | `--jaune`, `--bleu`, `--vert`, `--rose`, `--lilas`, `--orange`, `--menthe` | `#ffd766`, `#9fd6ff`, `#a9e5ad`, `#ffb3bd`, `#cdb8ff`, `#ffc79a`, `#9fe3dc` |

Cinq règles :

- Une couleur de protège-cahier range, elle ne décore pas. Elle dit la rubrique, la même du haut en bas de la page et dans l'application : cours rose, vente lilas, sessions et Qualiopi menthe, jurys bleu, personnes vert, agenda et accueil jaune, automatisations orange. Une personne prend la couleur de la rubrique où elle travaille, une offre celle de ce qu'elle ouvre.
- Deux exceptions, chacune avec ses propres repères : les sept critères Qualiopi et les cinq jours de la semaine.
- Sur une couleur, le texte est toujours à l'encre. Jamais de texte coloré sur fond clair, violet excepté.
- Un seul bouton plein par écran : celui de la barre s'éteint quand un autre est visible, et disparaît au téléphone.
- Les signatures et les notes entourées sont en violet de trait. Un bouton n'emploie jamais cette teinte.

## Typographie

- **Titres** : Gabarito 700. Ronde et franche, elle rappelle les lettres de l'étiquette d'un cahier.
- **Texte** : Figtree, 400 à 700. **Code** : JetBrains Mono.
- Les trois sont libres (SIL OFL) et servies par le site.
- La grande promesse tient sur trois lignes à toutes les largeurs, de 320 à 1 920 px.
- Un titre de section ne dépasse jamais la grande promesse, à aucune largeur (`--t-h2`).
- Un titre de section et son chapô s'empilent toujours : jamais le titre à gauche et le texte seul à droite.
- Aucun surtitre, aucun numéro de section, aucun titre qui finit par un point.

## Formes

- `.couverture` : le protège-cahier. Un aplat de couleur, arrondi à 20 px, qui dépasse autour d'un écran de l'application.
- Les deux feuillets qui sortent sous une feuille signée prennent la couleur de sa rubrique, le second plus clair. Deux personnes de même rôle ont la même couleur.
- Le cahier d'une session a une couverture menthe, une ligne de marge rose et la date dans la marge.
- `.pastille` : une icône pleine à l'encre (Phosphor, licence MIT) sur un petit carré de couleur.
- Un filet se pose par jeton, selon le fond : `--filet-encre` sur une couleur, `--filet-clair` sur le violet, `--contour-clair` pour un contrôle posé sur le violet. Un seul filet ouvre une liste, pas un sous chaque ligne ; le tableau des prix garde les siens.
- Sur ordinateur, dès 1 024 px, la page respire : une idée et une capture par écran, le texte d'un côté, l'écran de l'autre. `--section` sépare les rubriques, `--souffle` les idées d'une rubrique, `--gouttiere` le texte de son écran ; `--texte-ecran` donne les deux colonnes, `--t-idee` et `--t-recit` le titre et le texte. Un texte seul prend toujours ces deux mêmes colonnes, et il s'aligne sur le haut de son écran. Avant d'ajouter un bloc, en retirer un.
- Une capture ne s'affiche pas plus large que sa taille dans l'application, à peu de chose près : une grande place se remplit de couleur, pas de pixels étirés. Une prise de téléphone reste à 390 px au plus, le choix de la formule à 465 px. De 1 024 à 1 279 px, la colonne est trop étroite pour une prise d'ordinateur : la version `-etroit` ou `-mobile` la remplace.
- Dans « Cours », chaque texte est au-dessus de son écran au téléphone et sur tablette, où la vente prend toute la rangée ; à côté sur ordinateur, où l'affiche de la page de vente disparaît.
- `Rail` : une rangée d'étapes ou de cartes qui défile de côté, au doigt, avec deux flèches dès 640 px. Au téléphone, elle garde la page courte malgré ses captures. Pour la session, dès 1 024 px, la rangée des huit moments (`reperes`) remplace les flèches : elle montre toute la frise d'un coup, dit où l'on est et mène à chaque étape. Sans JavaScript, elle se cache et le moment revient sur la carte.
- « Et aussi, déjà prêt » : un `Rail` à toutes les largeurs ; deux cartes à la fois sur ordinateur, la suivante dépasse du bord. L'écran sort par le bas de sa carte, et la rangée prend la hauteur du plus haut : rien ne coupe une capture.
- Cartes à 18 px, tuiles à 12 px, champs à 10 px, boutons en pilule. Aucun pointillé, aucune ombre de couleur.
- Le logo : l'initiale à l'encre sur un carré jaune, comme dans l'application. Provisoire tant que le nom n'est pas confirmé.
- Le dernier appel : cinq cahiers, un par jour, celui de lundi ouvert.

## Écriture

- Vouvoiement, phrases courtes, verbes concrets. Pas de tiret long.
- Un seul geste principal, « Réserver ma démo », partout avec les mêmes mots.
- Chaque écran montré est une capture de l'application ; aucun n'est dessiné. Il finit entre deux lignes, et la phrase à côté ne dit que ce qu'on y voit. Fichiers et cadrages : `src/assets/ecrans/PROVENANCE.md`.
- Ce qui manque se dit : liste « à venir », indicateurs à prouver soi-même, question sur les devis et factures. Une fonction écrite mais pas encore essayée pour de vrai reste « à venir ».

## Mouvement

- Les signatures s'écrivent une fois à l'arrivée, puis plus rien ne bouge seul.
- `prefers-reduced-motion` montre directement l'état final.
- La page reste entière sans JavaScript : la feuille, les prix et les réponses se lisent. Ce qui ne marche qu'avec lui se cache dans `@media (scripting: none)`.
- Au téléphone, choisir une personne amène son écran sous les yeux ; rien ne bouge s'il y est déjà.

## Clavier et texte agrandi

- « Aller au contenu » est le premier arrêt de tabulation.
- Dans les prix, haut et bas changent de palier, gauche et droite changent d'offre.
- Les points de rupture sont en `rem`, et la barre comme le tableau des prix se replient en `em` : tout tient avec un texte agrandi à 150 %.

## Contrôles

À refaire avant chaque changement visible, sur `dist/` :

- largeurs 320, 360, 390, 600, 768, 1024, 1280, 1440 et 1920 px : trois lignes de titre, aucun défilement horizontal, aucun chevauchement ;
- contraste d'au moins 4,5:1 pour tout texte ;
- signature à la souris, au doigt et sans tracer ; au doigt, glisser vers le haut ou le bas depuis le cadre fait défiler la page, avant comme après la signature, et ne trace rien ; onglets et grille au clavier ;
- premier arrêt de tabulation, prix aux flèches, texte à 125 et 150 % ;
- mouvement réduit, et page sans JavaScript.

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
| Code | [Photon](https://mobbin.com/sites/sections/2cb31f6b-6daa-4156-90cd-08c93386eade), [Mintlify](https://mobbin.com/sites/sections/f1c394de-4424-4e13-9f10-1aac2bb2ae17) | Montrer le code comme une preuve, pas comme un décor |
| Dernier appel | [Shopify Supply](https://mobbin.com/sites/sections/191f7874-a537-497c-8a04-272a1e36fa27), [DICE](https://mobbin.com/sites/sections/2637453b-9a0a-48b9-b432-7730757b4a2a) | Une date en grand suffit à donner envie d'y être |
