# Direction visuelle de la page Lunedy

Direction « La feuille », décembre 2026. Les jetons font foi dans `src/styles/base.css`.

## L'idée

Un organisme de formation tient à deux choses : le cours donné, et la feuille qui le prouve. La page prend donc la matière de la salle : le tableau vert, la craie, le papier réglé, et la feuille d'émargement avec ses doubles jaune et rose.

- **Public** : les organismes certifiés Qualiopi, et ceux qui veulent seulement vendre et donner leurs cours en ligne.
- **Sentiment visé** : net, scolaire au bon sens du terme, rassurant.
- **Signature de la page** : la feuille d'émargement du haut de page. Trois personnes ont signé, il manque le visiteur. Sa signature reste, et revient sur la page de lundi du dernier appel. Aucun autre outil n'a de raison d'avoir ce geste.

## Une section, une question

| Section | Question du visiteur | Ce qu'elle montre |
| --- | --- | --- |
| Haut de page | C'est quoi, pour qui ? | La promesse, la feuille à signer, l'onglet « Cours seulement » |
| Cours | Et si je veux seulement donner mes cours ? | Page de vente, leçon, statistiques |
| Session | Comment se passe une session ? | Du premier e-mail au dossier d'audit |
| Trombinoscope | Et mes formateurs, mes stagiaires, mes jurés ? | L'écran de chaque personne |
| Indicateurs | Qu'est-ce que Lunedy couvre de Qualiopi ? | Les 33 indicateurs, un par un, avec ce qui reste à faire |
| Jury | Comment se décide une validation ? | Une vraie grille, à remplir |
| Code | Pourquoi vous croire ? | Les lignes de code qui tiennent trois phrases de la page, puis ce qui est prêt et ce qui arrive |
| Tarifs | Combien ? | Un seul tableau, deux offres, cinq paliers |
| Questions | Et si… ? | Les objections qui restent |
| Dernier appel | Je m'y mets ? | Lundi prochain, avec la signature du visiteur |

## Couleurs

| Rôle | Jeton | Valeur |
| --- | --- | --- |
| Tableau de la salle, fond du haut et du dernier appel | `--tableau`, `--tableau-fonce` | `#103c30`, `#0b2d24` |
| Craie, texte sur le tableau | `--craie`, `--craie-2` | `#f5f7f2`, `#b8dac9` |
| Papier et fond calme | `--papier`, `--fond` | `#ffffff`, `#edf1ef` |
| Encre | `--encre`, `--encre-2` | `#14201b`, `#45554e` |
| Double jaune : l'action, lundi | `--jaune` | `#ffdf6b` |
| Double rose : le jury | `--rose` | `#f6c3cc` |
| Stylo : ce qu'une personne écrit | `--bleu` | `#2340c7` |

Trois règles :

- Le bleu ne sert qu'au stylo : signatures, notes entourées, cadre à signer. Jamais un bouton ni un lien.
- Le jaune désigne l'action principale. Un seul bouton jaune par écran : celui de la barre s'éteint quand un autre est visible.
- Chaque grand aplat a une raison : vert pour la salle, rose pour le jury, gris clair pour les prix.

## Typographie

- **Titres** : Familjen Grotesk 600, serrée. Une grotesque un peu étroite, proche des titres d'un cahier d'exercices.
- **Texte** : Atkinson Hyperlegible Next. Dessinée pour les lecteurs malvoyants, elle sert un public qui doit rendre ses formations accessibles.
- Les deux sont libres (SIL OFL) et servies par le site.
- La grande promesse tient sur trois lignes à toutes les largeurs, de 320 à 1 920 px, et ses lettres s'assoient sur la réglure.
- Aucun surtitre, aucun numéro de section, aucun titre qui finit par un point.

## Formes

- Réglure Séyès en craie sur le vert : une ligne forte par carreau, trois fines entre deux. La taille du carreau suit celle du titre.
- Coins de 3 px, comme du papier massicoté. Aucune pastille arrondie, aucun pointillé, aucune ombre de couleur.
- Filets pleins d'un pixel pour séparer, de deux pixels pour fermer un en-tête.
- Le logo : cinq jours de la semaine, lundi devant, plus haut et jaune. Il revient en grand dans le dernier appel. Provisoire tant que le nom n'est pas confirmé.

## Écriture

- Vouvoiement, phrases courtes, verbes concrets. Pas de tiret long.
- Un seul geste principal, « Réserver ma démo », partout avec les mêmes mots.
- Chaque écran montré est une capture de l'application ; aucun n'est dessiné.
- Ce qui manque se dit : liste « à venir », indicateurs à prouver soi-même, question sur les devis et factures.

## Mouvement

- Les signatures s'écrivent une fois à l'arrivée, puis plus rien ne bouge seul.
- `prefers-reduced-motion` montre directement l'état final.
- La page reste entière sans JavaScript : la feuille, les prix et les réponses se lisent.

## Contrôles

À refaire avant chaque changement visible, sur `dist/` :

- largeurs 320, 360, 390, 600, 768, 1024, 1280, 1440 et 1920 px : trois lignes de titre, aucun défilement horizontal, aucun chevauchement ;
- contraste d'au moins 4,5:1 pour tout texte ;
- signature à la souris, au doigt et sans tracer ; onglets et grille au clavier ;
- mouvement réduit.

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
