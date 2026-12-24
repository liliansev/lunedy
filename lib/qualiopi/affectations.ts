import "server-only";
import type { DroitFormateur } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import type { FormateursAttendus } from "@/lib/qualiopi/emargement-regles";
import type { UtilisateurReel } from "@/lib/session";

// Formateurs d'une session (pack Qualiopi) : qui est attendu à quel créneau, et ce que chacun peut y faire.
// - INTERVENANT : il voit la session et signe les créneaux qui lui reviennent ;
// - REFERENT : il crée et modifie aussi les créneaux, répartit les formateurs de la session et règle les salles.
// L'administration peut toujours tout faire. Un créneau sans formateur affecté attend tous ceux de la session.

type Compte = Pick<UtilisateurReel, "id" | "role">;

export type FormateurAttendu = { id: string; nom: string };

export const SELECTION_AFFECTES = { orderBy: { user: { name: "asc" } }, select: { user: { select: { id: true, name: true } } } } as const;

export const versFormateurs = (lignes: { user: { id: string; name: string } }[]): FormateurAttendu[] =>
  lignes.map((l) => ({ id: l.user.id, nom: l.user.name }));

// Les formateurs du créneau, sinon tous ceux de la session
export const attendusParmi = <T>(affectes: T[], session: T[]) => (affectes.length ? affectes : session);

export async function formateursAttendus(creneauId: string): Promise<FormateurAttendu[]> {
  const creneau = await prisma.creneauEmargement.findUnique({
    where: { id: creneauId },
    select: { formateurs: SELECTION_AFFECTES, session: { select: { formateurs: SELECTION_AFFECTES } } },
  });
  return creneau ? versFormateurs(attendusParmi(creneau.formateurs, creneau.session.formateurs)) : [];
}

export const AUCUN_ATTENDU: FormateursAttendus = { formateurs: [], explicites: false };

// Même règle, par lot. `explicites` : le créneau a ses propres formateurs, chacun doit signer ; sinon une signature de l'un
// de ceux de la session suffit. L'émargement, la feuille PDF et le dossier d'audit passent tous par cette lecture.
export async function attendusParCreneau(sessionIds: string[]): Promise<Map<string, FormateursAttendus>> {
  if (!sessionIds.length) return new Map();
  const creneaux = await prisma.creneauEmargement.findMany({
    where: { sessionId: { in: sessionIds } },
    select: { id: true, formateurs: SELECTION_AFFECTES, session: { select: { formateurs: SELECTION_AFFECTES } } },
  });
  return new Map(
    creneaux.map((c) => [c.id, { formateurs: versFormateurs(attendusParmi(c.formateurs, c.session.formateurs)), explicites: c.formateurs.length > 0 }]),
  );
}

export async function peutSignerCreneau(utilisateur: Compte, creneauId: string) {
  if (utilisateur.role === "ADMIN") return true;
  if (utilisateur.role !== "FORMATEUR") return false;
  return (await formateursAttendus(creneauId)).some((f) => f.id === utilisateur.id);
}

// Organiser une session : ses créneaux, ses affectations et ses salles
export async function peutOrganiserSession(utilisateur: Compte | null, sessionId: string) {
  if (!utilisateur) return false;
  if (utilisateur.role === "ADMIN") return (await prisma.sessionFormation.count({ where: { id: sessionId } })) > 0;
  if (utilisateur.role !== "FORMATEUR") return false;
  return (await prisma.formateurSession.count({ where: { sessionId, userId: utilisateur.id, droit: "REFERENT" } })) > 0;
}

export type FormateurDroit = { userId: string; droit: DroitFormateur };

// ---------- Conflits d'horaires ----------

export type Conflit = { formateur: string; session: string; debut: Date; fin: Date };

// Pour chaque créneau d'une session, les autres créneaux (de toutes les sessions) où l'un de ses formateurs est attendu
// en même temps. Un créneau sans affectation ne compte que si sa session n'a qu'un formateur : à plusieurs, rien ne dit
// lequel vient. Un simple avertissement : le créneau s'enregistre quand même.
export async function conflitsDeSession(sessionId: string): Promise<Map<string, Conflit[]>> {
  const conflits = new Map<string, Conflit[]>();
  const selection = {
    id: true,
    debut: true,
    fin: true,
    formateurs: SELECTION_AFFECTES,
    session: { select: { nom: true, formateurs: SELECTION_AFFECTES } },
  } as const;
  const miens = await prisma.creneauEmargement.findMany({ where: { sessionId }, select: selection });
  if (!miens.length) return conflits;
  const certains = (c: (typeof miens)[number]) =>
    c.formateurs.length || c.session.formateurs.length === 1 ? versFormateurs(attendusParmi(c.formateurs, c.session.formateurs)) : [];
  const ids = [...new Set(miens.flatMap((c) => certains(c).map((f) => f.id)))];
  if (!ids.length) return conflits;
  const autres = await prisma.creneauEmargement.findMany({
    where: {
      debut: { lt: new Date(Math.max(...miens.map((c) => c.fin.getTime()))) },
      fin: { gt: new Date(Math.min(...miens.map((c) => c.debut.getTime()))) },
      OR: [{ formateurs: { some: { userId: { in: ids } } } }, { formateurs: { none: {} }, session: { formateurs: { some: { userId: { in: ids } } } } }],
    },
    orderBy: { debut: "asc" },
    select: selection,
  });
  for (const c of miens) {
    const trouves = certains(c).flatMap((f) =>
      autres
        .filter((a) => a.id !== c.id && a.debut < c.fin && a.fin > c.debut && certains(a).some((x) => x.id === f.id))
        .map((a) => ({ formateur: f.nom, session: a.session.nom, debut: a.debut, fin: a.fin })),
    );
    if (trouves.length) conflits.set(c.id, trouves);
  }
  return conflits;
}
