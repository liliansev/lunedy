// La règle de l'inscrit actif, en une requête, sans dépendance au serveur : partagée par lib/inscrits-actifs.ts et par son
// essai (scripts/qa/inscrits-actifs.ts). Chaque mois civil (heure de Paris), un inscrit est dans un seul état :
// - ACTIF : au moins une activité dans le mois, sur une formation en cours ;
// - INACTIF : formation commencée, rien ce mois-ci ;
// - JAMAIS_VENU : formation ouverte, aucune activité depuis le début ;
// - A_VENIR : formation pas encore commencée ;
// - ABANDON : départ noté par l'organisme ;
// - ANCIEN : formation terminée, ou accès terminé.
// Activités : leçon ouverte, présence signée, présence à un live, livrable déposé, quiz passé, passage devant un jury. Se
// connecter ne compte pas. Relire les leçons d'une formation terminée ou quittée non plus ; un nouvel acte (tout sauf une
// leçon ouverte) y rend de nouveau actif. Ni l'équipe, ni les jurés, ni les comptes d'aperçu ou de test ne sont comptés.

export const ETATS_INSCRIT = ["ACTIF", "INACTIF", "JAMAIS_VENU", "A_VENIR", "ABANDON", "ANCIEN"] as const;
export type EtatInscrit = (typeof ETATS_INSCRIT)[number];
export const MOTIFS_ACTIF = ["LECON", "EMARGEMENT", "LIVE", "LIVRABLE", "QUIZ", "JURY"] as const;
export type MotifActif = (typeof MOTIFS_ACTIF)[number];

export type LigneInscrit = { userId: string; etat: EtatInscrit; motifs: MotifActif[]; premierLe: string | null };

// Paramètres : début et fin du mois (instants UTC, sans fuseau, comme les colonnes de Prisma), premier jour du mois et du
// suivant (dates de Paris). `etats` : tous les inscrits, un état chacun.
export const REQUETE_INSCRITS = `
with bornes as (
  select $1::text::timestamp as debut, $2::text::timestamp as fin, $3::text::date as jour_debut, $4::text::date as jour_fin
),
inscrits as (
  select u.id from "user" u
  where u.role = 'ELEVE' and u.email not like '%@apercu.invalid'
    and not exists (select 1 from "Acces" a where a."userId" = u.id and a.reference like 'eleve-test:%')
),
-- Formations par les accès ; la fin d'un accès est sa date de fin ou son retrait. Un groupe sans formation (lives) compte
-- comme un suivi à part.
par_acces as (
  select a."userId" as u, ft."A" as f, min(a.debut) as debut,
         case when bool_or(coalesce(least(a.fin, a."retireLe"), 'infinity') >= b.fin) then null else max(least(a.fin, a."retireLe")) end as fin
  from "Acces" a cross join bornes b left join "_FormationToTag" ft on ft."B" = a."tagId"
  group by 1, 2
),
-- Formations par les sessions. Sans date de sortie, un parcours clos l'est à sa dernière modification, au plus tard à la
-- fin de la session. Une session finie que personne n'a clôturée se termine avec les leçons (plus bas).
par_session as (
  select i."userId" as u, s."formationId" as f, min(coalesce(i."entreeLe", s.debut)) as debut,
         bool_and(i.statut in ('TERMINEE', 'ABANDON')) as close,
         max(coalesce(i."sortieLe", least(i."updatedAt", s.fin))) as fin,
         max(s.fin) as fin_session,
         (array_agg(i.statut order by coalesce(i."sortieLe", s.fin) desc))[1] = 'ABANDON' as abandon
  from "Inscription" i join "SessionFormation" s on s.id = i."sessionId"
  group by 1, 2
),
-- Leçons qui comptent dans le total d'une formation (même règle que lib/lecons-comptees.ts)
comptees as (
  select l.id, m."formationId" as f from "Lecon" l join "Module" m on m.id = l."moduleId"
  where l.statut = 'PUBLIEE' and l.type <> 'JALON' and not m.optionnel
),
totaux as (select f, count(*) as n from comptees group by f),
faites as (
  select p."userId" as u, c.f, count(*) as n, max(p."termineeLe") as le
  from "Progression" p join comptees c on c.id = p."leconId"
  where p.statut = 'TERMINEE' group by 1, 2
),
finies as (select x.u, x.f, x.le from faites x join totaux t on t.f = x.f and x.n >= t.n),
suivis as (
  select coalesce(s.u, a.u) as u, coalesce(s.f, a.f) as f, least(s.debut, a.debut) as debut,
         case when s.u is null then least(x.le, a.fin)
              when s.close then s.fin
              when x.le is not null and s.fin_session < b.fin then greatest(x.le, s.fin_session) end as fini_le,
         coalesce(s.close and s.abandon, false) as abandon
  from par_session s full join par_acces a on a.u = s.u and a.f = s.f
  left join finies x on x.u = coalesce(s.u, a.u) and x.f = coalesce(s.f, a.f)
  cross join bornes b
  where coalesce(s.u, a.u) in (select id from inscrits)
),
-- Un nouvel acte, daté du jour de Paris
actes as (
  select e.u, e.f, (e.le at time zone 'UTC' at time zone 'Europe/Paris')::date as jour, e.motif, e.le
  from (
    select i."userId" as u, s."formationId" as f, g."signeLe" as le, 'EMARGEMENT' as motif
    from "SignatureEmargement" g join "Inscription" i on i.id = g."inscriptionId" join "SessionFormation" s on s.id = i."sessionId"
    union all
    select p."userId", null, v.debut, 'LIVE' from "PresenceLive" p join "Evenement" v on v.id = p."evenementId"
    union all
    select d."userId", m."formationId", d."createdAt", 'LIVRABLE' from "DepotAtelier" d join "Lecon" l on l.id = d."leconId" join "Module" m on m.id = l."moduleId"
    union all
    select q."userId", m."formationId", q."createdAt", 'QUIZ' from "TentativeQuiz" q join "Lecon" l on l.id = q."leconId" join "Module" m on m.id = l."moduleId"
    union all
    select i."userId", s."formationId", coalesce(j.debut, j."candidatSigneLe", j."figeLe"), 'JURY'
    from "PassageEpreuve" j join "Inscription" i on i.id = j."inscriptionId" join "SessionFormation" s on s.id = i."sessionId"
    where j."candidatSigneLe" is not null or j."figeLe" is not null
  ) e cross join bornes b
  where e.le < b.fin and e.u in (select id from inscrits)
),
visites as (
  select v."userId" as u, v."formationId" as f, v.jour from "VisiteFormation" v cross join bornes b
  where v.jour < b.jour_fin and v."userId" in (select id from inscrits)
),
du_mois as (
  select a.u, a.motif, a.jour from actes a cross join bornes b where a.le >= b.debut
  union all
  select v.u, 'LECON', v.jour from visites v cross join bornes b
  where v.jour >= b.jour_debut and exists (
    select 1 from suivis s where s.u = v.u and s.f = v.f
      and (s.fini_le is null or v.jour <= (s.fini_le at time zone 'UTC' at time zone 'Europe/Paris')::date)
  )
),
actifs as (select u, array_agg(distinct motif order by motif) as motifs, min(jour) as premier from du_mois group by u),
-- « materialized » et « in » plutôt que « exists » : sans eux, ces tables se relisent pour chaque inscrit
commences as materialized (
  select u, f from visites
  union select u, f from actes
  union select p."userId", m."formationId" from "Progression" p join "Lecon" l on l.id = p."leconId" join "Module" m on m.id = l."moduleId" cross join bornes b
        where p."createdAt" < b.fin
),
par_suivi as materialized (
  select s.u,
    case when s.debut >= b.fin then 'A_VENIR'
         when s.fini_le < b.fin then case when s.abandon then 'ABANDON' else 'ANCIEN' end
         when (s.u, s.f) in (select u, f from commences where f is not null) or s.u in (select u from commences where f is null) then 'INACTIF'
         else 'JAMAIS_VENU' end as etat
  from suivis s cross join bornes b
)
select coalesce(a.u, p.u) as "userId", coalesce(case when a.u is not null then 'ACTIF' end, p.etat) as etat,
       coalesce(a.motifs, '{}') as motifs, a.premier::text as "premierLe"
from actifs a
full join (
  select u, (array_agg(etat order by array_position(array['INACTIF','JAMAIS_VENU','A_VENIR','ANCIEN','ABANDON'], etat)))[1] as etat from par_suivi group by u
) p on p.u = a.u`;

// « 2026-12 » → les quatre paramètres de la requête
export function parametresDuMois(mois: string, minuitParis: (jour: string) => Date): [string, string, string, string] {
  const [annee, m] = mois.split("-").map(Number);
  const jour = `${mois}-01`;
  const suivant = m === 12 ? `${annee + 1}-01-01` : `${annee}-${String(m + 1).padStart(2, "0")}-01`;
  const instant = (j: string) => minuitParis(j).toISOString().slice(0, 23);
  return [instant(jour), instant(suivant), jour, suivant];
}
