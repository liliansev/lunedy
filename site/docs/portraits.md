# Portraits de la page

Les six personnes de la page sont imaginées. Leurs portraits ont été générés le 24 décembre 2026 en une seule planche, pour garder la même lumière et le même grain, puis recadrés. Aucune photo de vraie personne n'a été donnée à l'outil.

| Fichier | Personne imaginée | Rôle sur la page |
| --- | --- | --- |
| `awa.webp` | Awa Traoré, 44 ans | Responsable de formation |
| `bruno.webp` | Bruno Keller, 57 ans | Formateur |
| `maelle.webp` | Maëlle Le Goff, 29 ans | Formatrice |
| `yanis.webp` | Yanis Cherif, 26 ans | Stagiaire |
| `linh.webp` | Linh Phan, 35 ans | Stagiaire |
| `odile.webp` | Odile Fabre, 63 ans | Jurée |

Outil : GPT Image 2.5, par ElevenLabs. Planche de 1536 × 1024 px, trois colonnes et deux rangées, recadrée en 508 × 508 px.

Le fond gris d'origine a été retiré le même jour, sur la machine de travail, avec rembg (licence MIT) et son modèle ISNet (Apache 2.0). La page pose derrière chaque portrait la couleur de la personne (`src/donnees/personnages.ts`). Le 25 décembre 2026, le détourage des cheveux de `yanis.webp` a été repris à la main, sans toucher au visage.

## Règles

- Jamais de citation, d'avis ni de chiffre attribué à l'une de ces personnes.
- La même personne garde partout la même photo et le même rôle (`src/donnees/personnages.ts`).
- Le pied de page dit qu'elles sont imaginées.
- Une septième personne se génère avec la même demande, pour la même lumière, puis se détoure.

## Demande

> A contact sheet of six separate staff-and-student ID portraits for a French vocational training school's class photo board, arranged as an exact 3 columns by 2 rows grid of equal square frames, edge to edge, no borders, no gutters. Every portrait: head and shoulders, centered, eyes on the upper third, plain seamless light cool grey-green paper backdrop (same tone in every frame), soft frontal window light with a slight shadow on one side, crisp modern digital photography, true-to-life colour, natural imperfect skin, candid relaxed expressions, everyday work clothes in solid colours. Fictional adults, all distinct people. Top row, left to right: 1) a Black French woman of 44, short natural hair, small gold earrings, dark green blazer over a white t-shirt, calm assured half smile, head of training; 2) a white man of 57, grey beard, round tortoiseshell glasses, navy crew-neck sweater, amused look, trainer; 3) a white woman of 29, freckles, copper hair tied back loosely, mustard yellow shirt, laughing slightly, trainer. Bottom row, left to right: 4) a young man of 26 of North African descent, curly black hair, light stubble, plain burgundy sweatshirt, attentive look, student; 5) a woman of 35 of Vietnamese descent, straight black shoulder-length hair, pale blue shirt, warm smile, student; 6) a white woman of 63, silver bob haircut, black turtleneck, reading glasses hanging on a cord, kind but exacting look, jury member. No text, no logo, no watermark, no name tags, no hands.
