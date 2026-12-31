# Blog

Un article par semaine sur https://lunedy.fr/blog, pour les organismes de formation. Un fichier Markdown dans `src/content/blog/` suffit : la liste, le flux RSS (`/blog/flux.xml`) et le plan du site (`/plan-du-site.xml`) suivent seuls.

## En-tête d'un article

Le nom du fichier devient l'adresse : `qualiopi-33-indicateurs.md` donne `/blog/qualiopi-33-indicateurs`. Une adresse publiée ne change plus.

| Champ          | Contenu                                                                |
| -------------- | ---------------------------------------------------------------------- |
| `titre`        | 90 caractères au plus, sans point final                                |
| `titreMoteurs` | facultatif, 65 au plus, quand le titre dépasse 60 caractères           |
| `description`  | 160 caractères au plus : liste, moteurs, partage                       |
| `enBref`       | la réponse au lecteur en deux ou trois phrases, 420 caractères au plus |
| `rubrique`     | `qualiopi`, `cours` ou `gestion` : couleur et renvoi en fin d'article  |
| `date`         | jour de publication, `AAAA-MM-JJ`                                      |
| `maj`          | facultatif, jour de la dernière correction de fond                     |
| `brouillon`    | `true` tant que l'article ne doit pas paraître                         |

## Règles

- **Rien d'inventé.** Un fait vient d'un texte lu en entier : Légifrance, ministère du Travail, France compétences, CNIL. Un article de presse ou de concurrent ne suffit pas. Le lien mène au texte d'origine.
- **Ni client, ni avis, ni chiffre d'usage** : Lunedy n'en publie pas. Un exemple chiffré se dit inventé.
- **Ce que Lunedy fait** se vérifie dans l'application, sur `main`, et dans `src/donnees/fonctions.ts`. L'article dit aussi ce que Lunedy ne fait pas. Il ne promet jamais la certification.
- Voix de Lunedy : « nous », vouvoiement. Ni tiret cadratin, ni emoji, ni phrase qui s'ouvre sur une négation.
- Le premier paragraphe répond à la question. Chaque section commence par sa réponse et porte un fait vérifiable. Deux à quatre liens vers le site ou d'autres articles. Ni FAQ ni résumé final.
- Un tableau tient en trois colonnes courtes : il se lit aussi sur un téléphone.

## Publier

1. Choisir le sujet suivant de la liste ci-dessous et lire les textes officiels. Une règle qui a changé passe avant la liste.
2. Écrire l'article, puis le faire relire une fois par quelqu'un qui ne l'a pas écrit, avec la liste des sources.
3. `SITE_OUVERT=1 pnpm build` : aucune erreur, aucun avertissement.
4. Regarder l'article et la liste à 320, 390, 768 et 1440 px.
5. Fusionner dans `main` : le site se met à jour seul en une minute environ. Vérifier que l'adresse répond 200 et que l'article figure dans la liste et le plan du site.
6. Cocher le sujet ici, dans la même pull request.

## Sujets

Un sujet par semaine, dans cet ordre. Les textes et les dates de chaque sujet sont à vérifier au moment d'écrire.

- [x] Qualiopi à 33 indicateurs : six preuves à préparer (25 décembre 2026)
- [x] Émargement électronique : ce qui fait preuve, en salle et à distance (31 décembre 2026)
- [ ] Bilan pédagogique et financier : préparer ses chiffres avant l'échéance (`gestion`)
- [ ] Sous-traitance et indicateur 27 : quoi demander à un formateur indépendant (`qualiopi`)
- [ ] Assiduité dans une formation à distance : ce qu'il faut garder (`cours`)
- [ ] Taux de satisfaction et de réussite : afficher aussi leur mode de calcul (`qualiopi`)
- [ ] Jury de certification : composer le jury, noter, garder les traces (`gestion`)
- [ ] Convention ou contrat de formation : lequel signer, avec quelles mentions (`gestion`)
- [ ] Analyse des risques, indicateur 32 : une page remplie, en exemple (`qualiopi`)
- [ ] Questionnaire à froid : quand l'envoyer, quoi en faire (`qualiopi`)
- [ ] Violences et harcèlement, indicateur 12 : écrire sa procédure (`qualiopi`)
- [ ] Quitter une plateforme de formation : récupérer ses cours, ses stagiaires et ses preuves (`cours`)
- [ ] Logiciel libre dans un organisme de formation : ce que cela change (`gestion`)
