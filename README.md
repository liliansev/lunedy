# Lunedy

Plateforme de gestion et de formation pour les organismes de formation : cours en ligne, sessions, émargement, jurys et suivi Qualiopi.

Projet en construction : première base de l'application, pas encore une version à mettre en production.

## Ce que fait l'application

- **Cours en ligne** : modules et leçons (vidéo, texte, quiz, check-list, atelier corrigé, jalon), progression, notes, questions sous les leçons.
- **Sessions de formation** : inscriptions, un ou plusieurs formateurs (référent ou intervenant), plusieurs salles de réunion par créneau, émargement signé par créneau (compte, QR code ou lien), absences motivées, conventions, contrats, convocations et attestations en PDF, signature en ligne des conventions et des contrats (stagiaire ou entreprise, puis organisme).
- **Qualité** : questionnaires, réclamations, actions d'amélioration, veille, tableau des indicateurs Qualiopi, dossier d'audit, bilan pédagogique et financier.
- **Jurys** : épreuves, passages, grilles d'évaluation, notes et signatures des jurés.
- **Accès et ventes** : groupes d'accès, offres, paiement par Stripe ou Creem, automatisations.
- **Facturation** : brouillons de facture créés depuis une session dans Qonto, avec le compte de l'organisme (Pennylane, Abby et Sellsy sont écrits, pas encore proposés). Lunedy n'émet ni devis ni facture.
- **Quatre espaces** : administration, élève, formateur, jury. Nom, logo et couleur réglables par organisme.

- **Plusieurs organismes** : une base de données par organisme sur un même serveur, une offre (Formation ou Qualiopi) et le compte des inscrits actifs du mois, calculé puis arrêté tout seul.

Les modèles de documents et le tableau Qualiopi aident à préparer un audit ; ils sont à faire relire et ne garantissent pas une certification.

## Lancer en local

Il faut Node 22, pnpm (`corepack enable`) et PostgreSQL.

```sh
createdb lms_dev
cp .env.example .env.local   # DATABASE_URL, ADMIN_EMAIL, BETTER_AUTH_SECRET et AUTOMATION_API_KEY (openssl rand -base64 32)
pnpm install
pnpm prisma migrate deploy
pnpm db:seed
pnpm dev
```

Ouvrez http://localhost:3000 et demandez un lien de connexion avec l'adresse de `ADMIN_EMAIL`. Sans clé Resend, le lien s'écrit dans la console du serveur.

Données fictives, sur une base nommée `lms_dev` seulement :

```sh
pnpm exec tsx prisma/seed-demo.ts           # une formation d'exemple
pnpm exec tsx prisma/seed-eleves-demo.ts    # 130 élèves fictifs
pnpm exec tsx prisma/seed-qualiopi.ts       # sessions, émargement, questionnaires, jury
```

Démo complète, avec un organisme fictif et quatre rôles à essayer sans compte : `scripts/demo/README.md`.

## Vérifier

```sh
pnpm next typegen && pnpm typecheck
pnpm lint
pnpm exec tsx scripts/qa/facturation.ts   # outils de facturation, contre une fausse API
ESSAI_POSTGRES_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres pnpm test:achat
```

Le dernier rejoue un achat fictif de bout en bout dans une base jetable. `scripts/qa/inscrits-actifs.ts`, avec la même variable, éprouve la règle de l'inscrit actif. Test de charge et mesures : `scripts/charge/README.md`.

## Mettre en ligne

Le `Dockerfile` construit une image qui applique les migrations puis sert l'application. Un serveur de production demande PostgreSQL, un espace de fichiers compatible Cloudflare R2 et une clé Resend. Toutes les variables sont décrites dans `.env.example`.

## Licence

Lunedy est un logiciel libre, sous [GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0). Vous pouvez l'utiliser, le modifier et le redistribuer ; si vous proposez une version modifiée en ligne, vous donnez accès à son code source, sous la même licence.

Le nom et le logo Lunedy ne sont pas couverts par cette licence.
