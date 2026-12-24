# Démo de Lunedy

Une installation complète de Lunedy, avec un organisme fictif, à ouvrir sans compte : la page `/demo` demande un code, puis propose d'entrer comme administration, formatrice, membre du jury ou stagiaire. Tout s'essaie ; les données reviennent à neuf chaque nuit à 4 h (heure de Paris), ou par « Remettre à neuf maintenant ». Les dates suivent le jour de la remise à neuf.

## Lancer

Il faut les dépendances (`pnpm install`) et PostgreSQL, puis, dans un clone sans fichier `.env` :

```bash
node scripts/demo/demarrer.mjs --construire   # compile l'application pour la démo
node scripts/demo/demarrer.mjs                # la remet à neuf et l'ouvre sur http://localhost:3210/demo
```

En image : `deploy/demo/Dockerfile`.

| Variable            | Rôle                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DEMO_URL`          | Adresse publique, `http://localhost:<PORT>` par défaut. Inscrite à la compilation : la changer demande `--construire`. Une autre adresse reliée au même conteneur y renvoie.                           |
| `DEMO_CODE`         | Code demandé à l'entrée. Obligatoire dès que l'adresse est publique, 8 caractères au moins.                                                      |
| `PORT`              | Port d'entrée, 3210 par défaut. Les quatre suivants à partir de `PORT + 11` servent en interne.                                                  |
| `DEMO_DOSSIER`      | Dossier de travail, effacé à chaque remise à neuf.                                                                                               |
| `DEMO_POSTGRES_BIN` | Programmes de PostgreSQL, s'ils ne sont pas dans `/usr/lib/postgresql`.                                                                          |
| `DEMO_POSTGRES_URL` | PostgreSQL de cette machine à la place de celui que la démo démarre (qui refuse le compte root). La base `lunedy_demo` y est effacée et recréée. |

## Rien ne sort

L'application ne reçoit aucune variable du serveur, donc aucune vraie clé ; elle refuse de démarrer à côté d'un fichier `.env`, et `sans-sortie.mjs` coupe toute connexion hors de la machine. À la place :

- e-mails : gardés sur place, à lire dans `/demo/courriels` ;
- fichiers et vidéos : faux stockage local, avec une vidéo d'exemple (`video-exemple.sh` la refait) ;
- visioconférence : une page `/demo/visio` ;
- factures : faux Qonto local, déjà relié.

Ne sont pas simulés : le paiement en ligne, la connexion avec Google, Vimeo et le chat d'aide.

## Fichiers

- `demarrer.mjs` : base, faux services, application, remise à neuf.
- `portail.mjs` : page d'entrée, code, choix du rôle, e-mails, et relais vers l'application.
- `donnees.ts` : ce que la démo ajoute aux jeux de données de `prisma/`. Des noms inventés, des adresses en `.example` et `.invalid`.
