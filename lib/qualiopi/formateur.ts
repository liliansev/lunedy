import "server-only";
import { prisma } from "@/lib/db";
import { attendusParmi, peutSignerCreneau, SELECTION_AFFECTES, versFormateurs } from "@/lib/qualiopi/affectations";
import { etatCreneau, type EtatCreneau, traceSuffisant } from "@/lib/qualiopi/emargement";
import { type Salle, SELECTION_LIVE_SALLES, SELECTION_SALLES, sallesAMontrer, sallesPourFormulaire } from "@/lib/qualiopi/salles";
import { etatSession, type EtatSession } from "@/lib/qualiopi/sessions";
import type { UtilisateurReel } from "@/lib/session";
import type { SalleCreneauInput } from "@/lib/validations/salles";

// Espace formateur (pack Qualiopi, app/(formateur)) : lectures des sessions confiées à un compte FORMATEUR (ou ADMIN qui
// anime), et signature du formateur sur un créneau. Les droits se vérifient avant (exigerFormateur, peutAnimerSession,
// lib/session.ts) ; ces lectures ne rendent que ce qu'un formateur doit voir (ni adresse, ni financement, ni réponses aux
// questionnaires).

export const ACTIVITE_SIGNATURE_FORMATEUR = "qualiopi.emargement.formateur";

// Sessions confiées au compte : celles dont il est l'un des formateurs (un admin aussi : son espace formateur montre les
// sessions qu'il anime, pas toutes)
const confieesA = (userId: string) => ({ formateurs: { some: { userId } } });

export type SessionFormateur = {
  id: string;
  nom: string;
  debut: Date;
  fin: Date;
  modalite: "DISTANCIEL" | "PRESENTIEL" | "MIXTE";
  lieu: string | null;
  formation: string;
  stagiaires: number;
  etat: EtatSession;
  // Premier créneau pas encore fini qui lui revient (affecté, ou sans affectation), comme les deux comptes qui suivent
  prochain: { debut: Date; fin: Date } | null;
  // Créneaux que le formateur peut signer maintenant (fenêtre ouverte, pas encore signés)
  aSigner: number;
  // Créneaux passés dont la fenêtre est close sans signature du formateur
  manques: number;
};

export async function mesSessions(userId: string, maintenant = new Date()): Promise<SessionFormateur[]> {
  const sessions = await prisma.sessionFormation.findMany({
    where: confieesA(userId),
    orderBy: [{ debut: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      nom: true,
      debut: true,
      fin: true,
      modalite: true,
      lieu: true,
      formation: { select: { titre: true } },
      _count: { select: { inscriptions: true } },
      creneaux: { orderBy: { debut: "asc" }, select: { debut: true, fin: true, formateurSigneLe: true, formateurs: { select: { userId: true } } } },
    },
  });
  return sessions.map((s) => {
    const siens = s.creneaux.filter((c) => !c.formateurs.length || c.formateurs.some((f) => f.userId === userId));
    const etats = siens.map((c) => etatCreneau(c, c.formateurSigneLe !== null, maintenant));
    const prochain = siens.find((c) => c.fin >= maintenant) ?? null;
    return {
      id: s.id,
      nom: s.nom,
      debut: s.debut,
      fin: s.fin,
      modalite: s.modalite,
      lieu: s.lieu,
      formation: s.formation.titre,
      stagiaires: s._count.inscriptions,
      etat: etatSession(s, maintenant),
      prochain: prochain ? { debut: prochain.debut, fin: prochain.fin } : null,
      aSigner: etats.filter((e) => e === "a_signer").length,
      manques: etats.filter((e) => e === "manque").length,
    };
  });
}

export type CreneauFormateur = {
  id: string;
  debut: Date;
  fin: Date;
  intitule: string | null;
  live: string | null;
  etat: EtatCreneau;
  // Signature du formateur : nom signé, compte qui a signé (s'il est connu), date
  signature: { nom: string | null; par: string | null; le: Date } | null;
  signatures: number;
  // Formateurs attendus (affectés au créneau, sinon tous ceux de la session) ; `affectes` : seulement les premiers
  attendus: { id: string; nom: string }[];
  affectes: string[];
  salles: Salle[];
  // Salles propres au créneau, pour le formulaire du référent
  sallesPropres: SalleCreneauInput[];
};

export type StagiaireFormateur = {
  id: string;
  nom: string;
  statut: "INSCRIT" | "EN_COURS" | "TERMINEE" | "ABANDON";
  besoinsAdaptation: string | null;
  // Créneau signé → heure de signature
  signatures: Record<string, Date>;
};

// Une session vue par un formateur qui peut l'animer (l'appelant a vérifié peutAnimerSession)
export async function sessionPourFormateur(id: string, maintenant = new Date()) {
  const s = await prisma.sessionFormation.findUnique({
    where: { id },
    select: {
      id: true,
      nom: true,
      debut: true,
      fin: true,
      modalite: true,
      lieu: true,
      horaires: true,
      lienVisio: true,
      dureeHeures: true,
      formation: { select: { titre: true } },
      formateurs: { orderBy: { user: { name: "asc" } }, select: { droit: true, user: { select: { id: true, name: true, email: true, role: true } } } },
      inscriptions: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          statut: true,
          besoinsAdaptation: true,
          user: { select: { name: true } },
          signatures: { select: { creneauId: true, signeLe: true } },
        },
      },
      creneaux: {
        orderBy: { debut: "asc" },
        select: {
          id: true,
          debut: true,
          fin: true,
          intitule: true,
          formateurNom: true,
          formateurSigneLe: true,
          formateurSignePar: { select: { name: true } },
          evenement: SELECTION_LIVE_SALLES,
          formateurs: SELECTION_AFFECTES,
          salles: SELECTION_SALLES,
          _count: { select: { signatures: true } },
        },
      },
    },
  });
  if (!s) return null;
  const creneaux: CreneauFormateur[] = s.creneaux.map((c) => ({
    id: c.id,
    debut: c.debut,
    fin: c.fin,
    intitule: c.intitule,
    live: c.evenement?.titre ?? null,
    etat: etatCreneau(c, c.formateurSigneLe !== null, maintenant),
    signature: c.formateurSigneLe ? { nom: c.formateurNom, par: c.formateurSignePar?.name ?? null, le: c.formateurSigneLe } : null,
    signatures: c._count.signatures,
    attendus: versFormateurs(attendusParmi(c.formateurs, s.formateurs)),
    affectes: c.formateurs.map((f) => f.user.id),
    salles: sallesAMontrer(c, s),
    sallesPropres: sallesPourFormulaire(c.salles),
  }));
  const stagiaires: StagiaireFormateur[] = s.inscriptions.map((i) => ({
    id: i.id,
    nom: i.user.name,
    statut: i.statut,
    besoinsAdaptation: i.besoinsAdaptation,
    signatures: Object.fromEntries(i.signatures.map((x) => [x.creneauId, x.signeLe])),
  }));
  return {
    id: s.id,
    nom: s.nom,
    debut: s.debut,
    fin: s.fin,
    modalite: s.modalite,
    lieu: s.lieu,
    horaires: s.horaires,
    lienVisio: s.lienVisio,
    dureeHeures: s.dureeHeures,
    formation: s.formation.titre,
    formateurs: s.formateurs.map((f) => ({
      id: f.user.id,
      nom: f.user.name,
      email: f.user.email,
      admin: f.user.role === "ADMIN",
      referent: f.droit === "REFERENT",
    })),
    etat: etatSession(s, maintenant),
    creneaux,
    stagiaires,
  };
}
export type SessionPourFormateur = NonNullable<Awaited<ReturnType<typeof sessionPourFormateur>>>;

export type IssueSignatureFormateur = { ok: true } | { ok: false; erreur: string };

// Signature du formateur depuis son espace : mêmes garde-fous que pour un stagiaire (lib/qualiopi/emargement.ts) :
// fenêtre de 15 minutes avant le début à 30 minutes après la fin, tracé assez riche. Le nom signé est celui du compte.
// Une fois par créneau ; journalisée sur la fiche du formateur (preuve pour l'audit).
export async function signerCommeFormateur({
  utilisateur,
  sessionId,
  creneauId,
  trace,
}: {
  utilisateur: Pick<UtilisateurReel, "id" | "nom" | "role">;
  sessionId: string;
  creneauId: string;
  trace: string;
}): Promise<IssueSignatureFormateur> {
  const creneau = await prisma.creneauEmargement.findUnique({
    where: { id: creneauId },
    select: { id: true, sessionId: true, debut: true, fin: true, formateurSigneLe: true },
  });
  if (!creneau || creneau.sessionId !== sessionId) return { ok: false, erreur: "Ce créneau n’est plus dans la session. Rechargez la page." };
  if (!(await peutSignerCreneau(utilisateur, creneauId))) return { ok: false, erreur: "Ce créneau est confié à un autre formateur." };
  const maintenant = new Date();
  const etat = etatCreneau(creneau, creneau.formateurSigneLe !== null, maintenant);
  if (etat === "signe") return { ok: false, erreur: "Ce créneau est déjà signé par un formateur." };
  if (etat === "a_venir") return { ok: false, erreur: "La signature de ce créneau ouvre 15 minutes avant son début." };
  if (etat === "manque") return { ok: false, erreur: "La signature de ce créneau est close : elle ferme 30 minutes après la fin." };
  if (!traceSuffisant(trace)) return { ok: false, erreur: "Signez dans le cadre avec votre signature habituelle." };
  // Signature et journal dans une seule transaction : la preuve d'audit ne peut pas manquer à une signature écrite
  const r = await prisma.$transaction(async (tx) => {
    const { count } = await tx.creneauEmargement.updateMany({
      where: { id: creneauId, formateurSigneLe: null },
      data: { formateurNom: utilisateur.nom, formateurTrace: trace, formateurSigneLe: maintenant, formateurSigneParId: utilisateur.id },
    });
    if (!count) return (await tx.creneauEmargement.count({ where: { id: creneauId } })) ? ("deja" as const) : ("absent" as const);
    await tx.activite.create({
      data: {
        userId: utilisateur.id,
        type: ACTIVITE_SIGNATURE_FORMATEUR,
        details: { creneauId, sessionId, debut: creneau.debut.toISOString(), nom: utilisateur.nom },
      },
    });
    return "signe" as const;
  });
  if (r === "deja") return { ok: false, erreur: "Ce créneau est déjà signé par un formateur." };
  if (r === "absent") return { ok: false, erreur: "Ce créneau n’existe plus. Rechargez la page." };
  return { ok: true };
}
