-- Registre des organismes, base REGISTRE_DATABASE_URL. Idempotent.
create table if not exists organisme (
  id         text primary key,
  slug       text not null unique check (slug ~ '^[a-z][a-z0-9-]{1,40}$'),
  nom        text not null,
  statut     text not null default 'EN_CREATION' check (statut in ('EN_CREATION', 'ACTIF', 'SUSPENDU', 'MIGRATION_ECHEC', 'ARCHIVE')),
  -- Offre hébergée : formation ou qualiopi (lib/organisme/offre-hebergee.ts)
  plan       text not null default 'qualiopi',
  -- URL de connexion à sa base, chiffrée (lib/organisme/chiffrement.ts)
  url_base   text not null,
  marque     jsonb not null default '{}',
  -- Clés de services (Resend, Stripe, R2, Vimeo), JSON chiffré
  config     text,
  cree_le    timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
-- Inscrits actifs du dernier mois compté, écrit par le comptage (lib/inscrits-actifs.ts)
alter table organisme add column if not exists actifs integer not null default 0;
create table if not exists organisme_hote (
  hote         text primary key check (hote = lower(hote)),
  organisme_id text not null references organisme (id) on delete cascade,
  principal    boolean not null default false
);
create unique index if not exists organisme_hote_principal on organisme_hote (organisme_id) where principal;
