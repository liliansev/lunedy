import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { creneauOuvert } from "@/lib/qualiopi/emargement-regles";
import { noterPresence } from "@/lib/evenements";
import { adresseVisioValide, SALLE_PRINCIPALE, type SalleCreneauInput } from "@/lib/validations/salles";

// Salles de réunion d'un créneau (LienReunion) : un créneau en a autant qu'il faut, chacune avec son formateur et ses
// stagiaires. Un créneau sans salle prend celles du live qui lui est lié, sinon le lien de la session.

export const SELECTION_SALLES = {
  orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  select: {
    id: true,
    libelle: true,
    url: true,
    formateur: { select: { id: true, name: true } },
    inscriptions: { select: { id: true } },
  },
} satisfies Prisma.CreneauEmargement$sallesArgs;

export const SELECTION_LIVE_SALLES = {
  select: {
    id: true,
    titre: true,
    lienMeet: true,
    salles: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, libelle: true, url: true } },
  },
} satisfies Prisma.CreneauEmargement$evenementArgs;

type SalleLue = { id: string; libelle: string; url: string; formateur?: { name: string } | null; inscriptions?: { id: string }[] };
type CreneauLu = { salles: SalleLue[]; evenement: { lienMeet: string | null; salles: SalleLue[] } | null };
type SessionLue = { modalite: "DISTANCIEL" | "PRESENTIEL" | "MIXTE"; lienVisio: string | null };

// `id` : celui de la salle, ou SALLE_PRINCIPALE pour le lien par défaut du live ou de la session
export type Salle = { id: string; libelle: string; url: string; formateur: string | null; stagiaires: string[] };

const versSalle = (s: SalleLue): Salle => ({
  id: s.id,
  libelle: s.libelle,
  url: s.url,
  formateur: s.formateur?.name ?? null,
  stagiaires: s.inscriptions?.map((i) => i.id) ?? [],
});
const principale = (url: string | null, libelle: string): Salle[] => (url ? [{ id: SALLE_PRINCIPALE, libelle, url, formateur: null, stagiaires: [] }] : []);

// `source` : d'où viennent les salles. Le lien de la session, déjà en tête de sa page, ne se répète pas sur chaque créneau.
export function sallesDuCreneau(creneau: CreneauLu, session: SessionLue): { salles: Salle[]; source: "creneau" | "live" | "session" } {
  if (creneau.salles.length) return { salles: creneau.salles.map(versSalle), source: "creneau" };
  const duLive = creneau.evenement ? [...principale(creneau.evenement.lienMeet, "Salle principale"), ...creneau.evenement.salles.map(versSalle)] : [];
  if (duLive.length) return { salles: duLive, source: "live" };
  return { salles: session.modalite === "PRESENTIEL" ? [] : principale(session.lienVisio, "Classe virtuelle"), source: "session" };
}

export function sallesAMontrer(creneau: CreneauLu, session: SessionLue) {
  const { salles, source } = sallesDuCreneau(creneau, session);
  return source === "session" ? [] : salles;
}

// Salles d'un créneau, dans la forme du formulaire (lib/validations/salles.ts)
export const sallesPourFormulaire = (salles: (SalleLue & { formateur: { id: string } | null; inscriptions: { id: string }[] })[]): SalleCreneauInput[] =>
  salles.map((s) => ({ id: s.id, libelle: s.libelle, url: s.url, formateurId: s.formateur?.id ?? "", inscriptions: s.inscriptions.map((i) => i.id) }));

// Salles d'un stagiaire : celles où il est attendu, sinon celles ouvertes à tous (sans stagiaire désigné)
export function sallesDuStagiaire(salles: Salle[], inscriptionId: string) {
  const siennes = salles.filter((s) => s.stagiaires.includes(inscriptionId));
  return siennes.length ? siennes : salles.filter((s) => !s.stagiaires.length);
}

// Réunions à venir d'un stagiaire, pour sa convocation (PDF et e-mail) : les créneaux qui ont leurs propres salles ou celles
// d'un live. Un créneau qui prend le lien de la session n'y est pas : la convocation donne déjà ce lien.
export type ReunionStagiaire = { debut: Date; fin: Date; intitule: string | null; salles: { libelle: string; url: string }[] };

export async function reunionsDuStagiaire(inscriptionId: string, maintenant = new Date()): Promise<ReunionStagiaire[]> {
  const inscription = await prisma.inscription.findUnique({
    where: { id: inscriptionId },
    select: {
      session: {
        select: {
          creneaux: {
            where: { fin: { gte: maintenant } },
            orderBy: { debut: "asc" },
            select: { debut: true, fin: true, intitule: true, salles: SELECTION_SALLES, evenement: SELECTION_LIVE_SALLES },
          },
        },
      },
    },
  });
  return (inscription?.session.creneaux ?? []).flatMap((c) => {
    const { salles } = sallesDuCreneau(c, { modalite: "PRESENTIEL", lienVisio: null });
    const siennes = sallesDuStagiaire(salles, inscriptionId).map(({ libelle, url }) => ({ libelle, url }));
    return siennes.length ? [{ debut: c.debut, fin: c.fin, intitule: c.intitule, salles: siennes }] : [];
  });
}

export type IssueSalle = { ok: true; url: string } | { ok: false };

// « Rejoindre » d'un stagiaire (app/(eleve)/parcours/…/rejoindre) : seulement son inscription, dans la même fenêtre que la
// signature (15 min avant le début à 30 min après la fin). Le lien n'est jamais dans la page. Pour un live lié, la
// présence y est notée, comme par « Rejoindre le live ».
export async function rejoindreCreneau(d: { userId: string; inscriptionId: string; creneauId: string; salle: string | null }): Promise<IssueSalle> {
  const [inscription, creneau] = await Promise.all([
    prisma.inscription.findFirst({ where: { id: d.inscriptionId, userId: d.userId, statut: { not: "ABANDON" } }, select: { sessionId: true } }),
    prisma.creneauEmargement.findUnique({
      where: { id: d.creneauId },
      select: {
        debut: true,
        fin: true,
        sessionId: true,
        session: { select: { modalite: true, lienVisio: true } },
        salles: SELECTION_SALLES,
        evenement: SELECTION_LIVE_SALLES,
      },
    }),
  ]);
  if (!inscription || !creneau || creneau.sessionId !== inscription.sessionId || !creneauOuvert(creneau)) return { ok: false };
  const salles = sallesDuStagiaire(sallesDuCreneau(creneau, creneau.session).salles, d.inscriptionId);
  // Sans salle désignée, seulement s'il n'y en a qu'une : à plusieurs, la page propose le choix
  const salle = d.salle ? salles.find((s) => s.id === d.salle) : salles.length === 1 ? salles[0] : undefined;
  if (!salle || !adresseVisioValide(salle.url)) return { ok: false };
  if (creneau.evenement) {
    await noterPresence(creneau.evenement.id, d.userId).catch((e: unknown) => console.error("[parcours] présence au live non notée", d.creneauId, e));
  }
  return { ok: true, url: salle.url };
}
