Captures de l'application, refaites le 24 décembre 2026 (version `c90908e`), sur la démo du dépôt (`scripts/demo/`) lancée en local. `frise-evaluations` a été refaite le 25 décembre 2026 (version `d8387f7`), l'écran ayant changé dans l'application : le bilan montre maintenant la moyenne du groupe et le nombre de stagiaires comptés. Le même jour, `accueil`, `seance`, `lecon`, leurs versions `-mobile`, `frise-emargement` et `vitrine-formules-mobile` ont été prises sur cette même version : partout, la signature du 24 décembre reste ouverte jusqu'à 12 h 30 le lendemain. Aucun stagiaire, organisme ou cours réel n'y figure. Les écrans montrent la même session, « Conduire un projet numérique », du 10 décembre 2026 au 5 janvier 2027.

Les écrans sont recadrés, jamais retouchés. Deux largeurs de prise, à densité 2 : 390 px pour un téléphone, 760 px pour un ordinateur.

- Sans suffixe : la version montrée sur grand écran. `-mobile` et `-etroit` : la version prise sur un téléphone, servie aux petites largeurs.
- `frise-*`, `bilan`, `lives` et `question` n'existent que pris sur un téléphone : ils restent lisibles dans une carte étroite, à toutes les largeurs.

**Cadrage** : la coupe du haut et celle du bas passent entre deux lignes ou sur un filet, jamais au milieu d'un texte. Quand l'écran ne montre qu'un bloc, la coupe passe juste à l'intérieur de son bord : aucune marge blanche. 

**Préparation** : quelques valeurs de la base de démo ont été ajustées avant la prise (une fin de session, des réponses de questionnaire, le délai de signature), jamais une image. Des gestes ont été faits dans l'application : une question répondue dans `quiz`, le filtre « À compléter » choisi dans `tableau-mobile`.

**Dates** : les écrans portent des dates autour du 24 décembre 2026. Les refaire avant une mise en ligne plus tardive, ou quand l'un d'eux change dans l'application ; relire alors son texte de remplacement et la phrase qui l'accompagne.

| Section | Fichiers | Écran |
| --- | --- | --- |
| Cours | `vitrine-formules`, `vitrine-formules-mobile` | Page de vente d'une offre |
| Haut de page | `quiz-etroit` | Espace stagiaire, un quiz |
| Cours | `suivi-etroit` | Administration, statistiques d'une formation |
| Cours | `attestation` | Haut du PDF de l'attestation de fin de formation, produit par `lib/attestations/pdf.tsx` avec la marque d'un organisme imaginé, coupé après le deuxième module |
| Session | `frise-convention` | Convention signée en ligne |
| Session | `frise-besoins`, `frise-evaluations`, `frise-froid` | Réponses aux questionnaires |
| Session | `frise-emargement` | Émargement d'un créneau |
| Session | `frise-stagiaires` | Stagiaires et leur assiduité |
| Session | `frise-grille` | Grille d'évaluation d'un jury |
| Session | `frise-documents` | Documents d'une session |
| Trombinoscope | `accueil` | Administration, accueil |
| Trombinoscope | `seance`, `groupe` | Espace formateur |
| Trombinoscope, Cours | `parcours`, `lecon` | Espace stagiaire, une leçon |
| Trombinoscope | `jury` | Espace jury |
| Indicateurs | `tableau`, `tableau-mobile` | Administration, tableau Qualiopi |
| Fonctions | `automatisation-mobile` | Toile d'une automatisation |
| Fonctions | `facturation-mobile` | Facturation d'une session, Qonto relié |
| Fonctions | `question` | Questions sous une leçon |
| Fonctions | `lives` | Espace stagiaire, lives |
| Tarifs | `actifs` | Administration, inscrits actifs, coupé après les six états |
| Fonctions | `bilan` | Bilan pédagogique et financier, cadre C |
