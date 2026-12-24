# Test de charge

Vérifie qu'un serveur tient plusieurs dizaines d'organismes et 5 000 inscrits, et que les données de l'un n'apparaissent jamais chez l'autre. Uniquement sur une machine de travail, avec des données fictives : les deux scripts refusent un Postgres distant.

## Lancer

Il faut un PostgreSQL local dont la base `postgres` est ouverte en administration, avec `max_connections` à 100 au moins.

```sh
export PG_ADMIN_URL=postgresql://postgres@127.0.0.1:5432/postgres
export REGISTRE_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/lms_registre   # tables : scripts/orgs/registre.sql
export REGISTRE_CLE_CHIFFREMENT=$(openssl rand -base64 32)
export BETTER_AUTH_SECRET=$(openssl rand -base64 32)

# 50 organismes de tailles inégales, 5 000 apprenants
pnpm exec tsx --conditions=react-server scripts/charge/semer.ts

# Application compilée, une base par organisme
NEXT_PUBLIC_MULTI_ORGANISMES=1 SKIP_ENV_VALIDATION=1 pnpm build
cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/ && cp deploy/image/repartir.mjs .next/standalone/
(cd .next/standalone && PORT=3300 PROCESSUS=3 node repartir.mjs)

# 20 pages par seconde pendant une minute, 84 % côté élève et 16 % côté administration
pnpm exec tsx --conditions=react-server scripts/charge/mesurer.ts --port 3300 --debit 20 --duree 60
```

Une page compte en échec si elle ne répond pas 200, si elle porte une erreur de rendu ou si le nom d'un autre organisme y paraît.

## Mesures du 24 décembre 2026

Une seule machine de 4 cœurs portait l'application, PostgreSQL et le testeur : un vrai serveur fait mieux. 50 organismes, 5 000 inscrits.

| | Débit demandé | Échecs | Médiane | 95 % sous | Connexions Postgres | Mémoire |
|---|---|---|---|---|---|---|
| Avant | 10 pages/s | 348 sur 350 | 30 s (limite) | 30 s | 95 | 4,1 Go |
| Après, 1 processus | 10 pages/s | 0 | 87 ms | 162 ms | 43 | 1,5 Go |
| Après, 3 processus | 20 pages/s | 0 sur 600 | 139 ms | 365 ms | 40 | 3,3 Go |
| Après, 3 processus | 30 pages/s | 0 | 5,6 s | saturé | | |

20 pages par seconde, c'est environ 1 200 personnes en ligne au même moment qui ouvrent chacune une page par minute, soit un inscrit sur quatre. Le plafond de cette machine est vers 25. Le test ne rejoue pas le préchargement des liens par le navigateur, qui ajoute des lectures plus légères.

Compter les inscrits actifs d'un organisme de 1 000 inscrits prend moins de 0,1 s ; tous les organismes sont recomptés chaque heure, un par un.

Ces temps sont ceux d'un serveur déjà en route. Juste après un redémarrage, en pleine charge (20 pages par seconde dès la première seconde), aucune page n'échoue, mais 5 % ont dépassé 9,7 s (médiane 277 ms) le temps que chaque organisme ouvre ses connexions : mettre en ligne aux heures creuses.

## Réglages

- `ORGANISMES_CONNEXIONS_MAX` (40) : connexions à PostgreSQL pour tout le serveur, partagées entre les organismes. Pendant une mise en ligne, l'ancienne et la nouvelle version tournent ensemble : `max_connections` doit en accepter le double, plus les outils d'administration.
- `PROCESSUS` (1) : un par cœur libre, environ 1 Go de mémoire chacun. Chaque organisme reste servi par le même processus.
- `ORGANISMES_EN_MEMOIRE` (100) : à garder au-dessus du nombre d'organismes.
