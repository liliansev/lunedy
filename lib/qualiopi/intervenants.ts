import "server-only";
import { z } from "zod";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { evaluationIntervenantSchema, profilIntervenantSchema } from "@/lib/validations/qualiopi";

// Intervenants (indicateur 21 : compétences des intervenants déterminées, mobilisées et évaluées), fiche
// /admin/equipe/[id]. Un intervenant est un compte ADMIN ou FORMATEUR (le formateur seul de son organisme est admin).
// - déterminées : son profil (domaines d'intervention, diplômes, expérience, formations suivies, lien vers le CV) ;
// - mobilisées : les sessions qui lui sont confiées (SessionFormation.formateurs) ;
// - évaluées : la satisfaction à chaud de ses stagiaires, calculée sur ses sessions, et les points d'évaluation notés par
//   l'organisme (observation, entretien, bilan).
// Le tableau Qualiopi dit l'indicateur couvert quand chaque intervenant qui a une session a un profil complet et une
// évaluation de moins de 12 mois (réponse de satisfaction ou point d'évaluation).

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const DOUZE_MOIS = 365 * 86_400_000;
const ROLES_EQUIPE = ["ADMIN", "FORMATEUR"] as const;

type ProfilLu = { domaines: string | null; diplomes: string | null; experience: string | null } | null;

// Profil complet : les domaines d'intervention, et des diplômes ou une expérience qui les justifient
export const profilComplet = (p: ProfilLu) => Boolean(p?.domaines && (p.diplomes || p.experience));

// Satisfaction à chaud des stagiaires des sessions confiées à l'intervenant : moyenne des notes (1 à 5) et nombre de
// réponses, en tout et par session
async function satisfactionDe(intervenantId: string) {
  const reponses = await prisma.reponseQuestionnaire.findMany({
    where: {
      note: { not: null },
      questionnaire: { type: "SATISFACTION_CHAUD" },
      inscription: { session: { formateurs: { some: { userId: intervenantId } } } },
    },
    select: { note: true, createdAt: true, inscription: { select: { sessionId: true } } },
  });
  const parSession = new Map<string, { total: number; n: number }>();
  let total = 0;
  for (const r of reponses) {
    const note = r.note ?? 0;
    total += note;
    const s = parSession.get(r.inscription.sessionId) ?? { total: 0, n: 0 };
    s.total += note;
    s.n += 1;
    parSession.set(r.inscription.sessionId, s);
  }
  return {
    moyenne: reponses.length ? total / reponses.length : null,
    reponses: reponses.length,
    derniere: reponses.reduce<Date | null>((d, r) => (!d || r.createdAt > d ? r.createdAt : d), null),
    parSession: new Map([...parSession].map(([id, s]) => [id, { moyenne: s.total / s.n, reponses: s.n }])),
  };
}

export async function ficheIntervenant(id: string) {
  const compte = await prisma.user.findFirst({
    where: { id, role: { in: [...ROLES_EQUIPE] } },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      profilIntervenant: {
        select: { domaines: true, diplomes: true, experience: true, formation: true, lienCv: true, statut: true, embaucheLe: true, updatedAt: true },
      },
      evaluationsRecues: { orderBy: { date: "desc" }, select: { id: true, date: true, constat: true, auteur: true } },
      actionsDeveloppement: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { id: true, type: true, date: true, intitule: true, detail: true, lien: true, compteRenduRemis: true, auteur: true },
      },
      sessionsAnimees: {
        orderBy: { session: { debut: "desc" } },
        select: {
          session: {
            select: { id: true, nom: true, debut: true, fin: true, formation: { select: { titre: true } }, _count: { select: { inscriptions: true } } },
          },
        },
      },
    },
  });
  if (!compte) return null;
  const satisfaction = await satisfactionDe(id);
  return {
    ...compte,
    sessionsAnimees: compte.sessionsAnimees.map((s) => s.session),
    role: compte.role === "ADMIN" ? ("ADMIN" as const) : ("FORMATEUR" as const),
    satisfaction,
  };
}

export type FicheIntervenant = NonNullable<Awaited<ReturnType<typeof ficheIntervenant>>>;

// État de chaque membre de l'équipe, pour la liste Équipe et le tableau Qualiopi : profil complet, sessions confiées,
// évalué depuis moins de 12 mois. Deux requêtes pour toute l'équipe.
export async function etatIntervenants() {
  const depuis = new Date(Date.now() - DOUZE_MOIS);
  const [comptes, satisfactions] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: [...ROLES_EQUIPE] }, ...SANS_APERCU },
      select: {
        id: true,
        name: true,
        profilIntervenant: { select: { domaines: true, diplomes: true, experience: true } },
        evaluationsRecues: { where: { date: { gte: depuis } }, select: { id: true }, take: 1 },
        _count: { select: { sessionsAnimees: true } },
      },
    }),
    // Intervenants dont une session a reçu une réponse de satisfaction à chaud depuis 12 mois
    prisma.sessionFormation.findMany({
      where: {
        inscriptions: { some: { reponses: { some: { createdAt: { gte: depuis }, note: { not: null }, questionnaire: { type: "SATISFACTION_CHAUD" } } } } },
      },
      select: { formateurs: { select: { userId: true } } },
    }),
  ]);
  const evaluesParStagiaires = new Set(satisfactions.flatMap((s) => s.formateurs.map((f) => f.userId)));
  return comptes.map((c) => ({
    id: c.id,
    nom: c.name,
    sessions: c._count.sessionsAnimees,
    profilComplet: profilComplet(c.profilIntervenant),
    evalue: c.evaluationsRecues.length > 0 || evaluesParStagiaires.has(c.id),
  }));
}

export async function enregistrerProfil(entree: unknown): Promise<Resultat> {
  const v = profilIntervenantSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Profil invalide." };
  const { userId, ...champs } = v.data;
  const donnees = {
    domaines: champs.domaines ?? null,
    diplomes: champs.diplomes ?? null,
    experience: champs.experience ?? null,
    formation: champs.formation ?? null,
    lienCv: champs.lienCv ?? null,
  };
  try {
    if (!(await prisma.user.count({ where: { id: userId, role: { in: [...ROLES_EQUIPE] } } }))) {
      return { ok: false, erreur: "Ce compte ne fait plus partie de l’équipe. Rechargez la page." };
    }
    await prisma.profilIntervenant.upsert({ where: { userId }, create: { userId, ...donnees }, update: donnees });
    return { ok: true, donnees: null };
  } catch (erreur) {
    console.error(`[intervenants] profil ${userId} non enregistré`, erreur);
    return { ok: false, erreur: "Le profil n’a pas été enregistré. Réessayez dans un instant." };
  }
}

export async function ajouterEvaluation(entree: unknown, auteur: string): Promise<Resultat<{ id: string }>> {
  const v = evaluationIntervenantSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Évaluation invalide." };
  if (v.data.date.getTime() > Date.now() + 86_400_000) return { ok: false, erreur: "La date ne peut pas être dans le futur." };
  try {
    if (!(await prisma.user.count({ where: { id: v.data.intervenantId, role: { in: [...ROLES_EQUIPE] } } }))) {
      return { ok: false, erreur: "Ce compte ne fait plus partie de l’équipe. Rechargez la page." };
    }
    const cree = await prisma.evaluationIntervenant.create({ data: { ...v.data, auteur }, select: { id: true } });
    return { ok: true, donnees: cree };
  } catch (erreur) {
    console.error(`[intervenants] évaluation de ${v.data.intervenantId} non enregistrée`, erreur);
    return { ok: false, erreur: "L’évaluation n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

const idSchema = z.object({ id: z.string().min(1).max(40) });

export async function supprimerEvaluation(entree: unknown): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Évaluation invalide." };
  try {
    const { count } = await prisma.evaluationIntervenant.deleteMany({ where: { id: v.data.id } });
    if (!count) return { ok: false, erreur: "Cette évaluation n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[intervenants] évaluation ${v.data.id} non supprimée`, erreur);
    return { ok: false, erreur: "L’évaluation n’a pas été supprimée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}
