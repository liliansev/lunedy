import "server-only";
import { prisma } from "@/lib/db";
import { attendusParCreneau, AUCUN_ATTENDU, peutSignerCreneau, SELECTION_AFFECTES } from "@/lib/qualiopi/affectations";
import { enregistrerSignatureFormateur, type OrigineSignature, type ResultatSignature } from "@/lib/qualiopi/emargement";
import {
  absencesParInscription,
  type EtatAbsence,
  etatCreneau,
  type EtatCreneau,
  etatFormateurs,
  type FormateursAttendus,
  raisonNonAttendu,
  refusFenetre,
} from "@/lib/qualiopi/emargement-regles";
import { lireFenetreEmargement } from "@/lib/qualiopi/organisme";
import { type Salle, SELECTION_LIVE_SALLES, SELECTION_SALLES, sallesAMontrer, sallesPourFormulaire } from "@/lib/qualiopi/salles";
import { etatSession, type EtatSession } from "@/lib/qualiopi/sessions";
import type { UtilisateurReel } from "@/lib/session";
import type { SalleCreneauInput } from "@/lib/validations/salles";

// Espace formateur (pack Qualiopi, app/(formateur)) : lectures des sessions confiées à un compte FORMATEUR (ou ADMIN qui
// anime), et signature du formateur sur un créneau. Les droits se vérifient avant (exigerFormateur, peutAnimerSession,
// lib/session.ts) ; ces lectures ne rendent que ce qu'un formateur doit voir (ni adresse, ni financement, ni réponses aux
// questionnaires).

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
  // Créneaux qui attendent la signature de ce formateur maintenant (fenêtre ouverte)
  aSigner: number;
  // Le premier d'entre eux
  creneauASigner: { id: string; intitule: string | null; debut: Date; fin: Date } | null;
  // Créneaux passés dont la fenêtre est close et qui attendaient encore sa signature
  manques: number;
};

// Le créneau attend-il la signature de ce formateur ? Non s'il a signé, si le créneau revient à d'autres, ou si un
// collègue a signé un créneau sans formateur désigné.
function attendSaSignature(userId: string, attendus: FormateursAttendus, signatures: { userId: string | null; nomSigne: string }[]) {
  const etat = etatFormateurs(attendus, signatures);
  return !etat.complet && etat.restants.some((f) => f.id === userId);
}

export async function mesSessions(userId: string, maintenant = new Date()): Promise<SessionFormateur[]> {
  const fenetre = await lireFenetreEmargement();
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
      creneaux: {
        orderBy: { debut: "asc" },
        select: { id: true, intitule: true, debut: true, fin: true, signaturesFormateur: { select: { userId: true, nomSigne: true } } },
      },
    },
  });
  const attendus = await attendusParCreneau(sessions.map((s) => s.id));
  return sessions.map((s) => {
    const siens = s.creneaux.filter((c) => (attendus.get(c.id) ?? AUCUN_ATTENDU).formateurs.some((f) => f.id === userId));
    const etats = siens
      .filter((c) => attendSaSignature(userId, attendus.get(c.id) ?? AUCUN_ATTENDU, c.signaturesFormateur))
      .map((c) => ({ c, etat: etatCreneau(c, false, fenetre, maintenant) }));
    const aSigner = etats.filter((e) => e.etat === "a_signer").map((e) => e.c);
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
      aSigner: aSigner.length,
      creneauASigner: aSigner[0] ? { id: aSigner[0].id, intitule: aSigner[0].intitule, debut: aSigner[0].debut, fin: aSigner[0].fin } : null,
      manques: etats.filter((e) => e.etat === "manque").length,
    };
  });
}

export type CreneauFormateur = {
  id: string;
  debut: Date;
  fin: Date;
  intitule: string | null;
  live: string | null;
  // État pour la personne connectée : « signe » quand elle a signé, ou qu'elle n'a pas à le faire
  etat: EtatCreneau;
  // La fenêtre de signature s'est ouverte (elle a pu se refermer depuis)
  ouvert: boolean;
  // Fenêtre ouverte, et elle peut encore signer (même si un collègue suffit)
  peutSigner: boolean;
  // Signatures des formateurs, dans l'ordre, et ceux dont la signature est encore attendue
  formateurs: { id: string; nom: string; le: Date }[];
  restants: string[];
  signatures: number;
  // Stagiaires non attendus (entrés après, sortis avant) et absences notées, par inscription
  nonAttendus: string[];
  absences: Record<string, { etat: EtatAbsence; motif: string }>;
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
export async function sessionPourFormateur(id: string, utilisateur: Pick<UtilisateurReel, "id" | "role">, maintenant = new Date()) {
  const [fenetre, attendus] = await Promise.all([lireFenetreEmargement(), attendusParCreneau([id])]);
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
          entreeLe: true,
          sortieLe: true,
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
          signaturesFormateur: { orderBy: { signeLe: "asc" }, select: { id: true, userId: true, nomSigne: true, signeLe: true } },
          absences: { select: { inscriptionId: true, justifiee: true, motif: true } },
          evenement: SELECTION_LIVE_SALLES,
          formateurs: SELECTION_AFFECTES,
          salles: SELECTION_SALLES,
          _count: { select: { signatures: true } },
        },
      },
    },
  });
  if (!s) return null;
  const creneaux: CreneauFormateur[] = s.creneaux.map((c) => {
    const attendusIci = attendus.get(c.id) ?? AUCUN_ATTENDU;
    const { restants, complet } = etatFormateurs(attendusIci, c.signaturesFormateur);
    const autorise = utilisateur.role === "ADMIN" || attendusIci.formateurs.some((f) => f.id === utilisateur.id);
    const aSigne = c.signaturesFormateur.some((f) => f.userId === utilisateur.id);
    return {
      id: c.id,
      debut: c.debut,
      fin: c.fin,
      intitule: c.intitule,
      live: c.evenement?.titre ?? null,
      etat: etatCreneau(c, aSigne || complet || !autorise, fenetre, maintenant),
      ouvert: etatCreneau(c, false, fenetre, maintenant) !== "a_venir",
      peutSigner: autorise && !aSigne && etatCreneau(c, false, fenetre, maintenant) === "a_signer",
      formateurs: c.signaturesFormateur.map((f) => ({ id: f.id, nom: f.nomSigne, le: f.signeLe })),
      restants: complet ? [] : restants.map((f) => f.nom),
      signatures: c._count.signatures,
      nonAttendus: s.inscriptions.filter((i) => raisonNonAttendu(i, c)).map((i) => i.id),
      absences: absencesParInscription(c.absences),
      attendus: attendusIci.formateurs,
      affectes: c.formateurs.map((f) => f.user.id),
      salles: sallesAMontrer(c, s),
      sallesPropres: sallesPourFormulaire(c.salles),
    };
  });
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
    fenetre,
    creneaux,
    stagiaires,
  };
}
export type SessionPourFormateur = NonNullable<Awaited<ReturnType<typeof sessionPourFormateur>>>;

// Signature du formateur depuis son espace : mêmes garde-fous que pour un stagiaire (fenêtre de l'organisme, tracé assez
// riche). Le nom signé est celui du compte ; un formateur ne signe que les créneaux qui lui reviennent.
export async function signerCommeFormateur({
  utilisateur,
  sessionId,
  creneauId,
  trace,
  origine,
}: {
  utilisateur: Pick<UtilisateurReel, "id" | "nom" | "role">;
  sessionId: string;
  creneauId: string;
  trace: string;
  origine: OrigineSignature;
}): Promise<ResultatSignature> {
  const [creneau, fenetre] = await Promise.all([
    prisma.creneauEmargement.findUnique({ where: { id: creneauId }, select: { id: true, sessionId: true, debut: true, fin: true } }),
    lireFenetreEmargement(),
  ]);
  if (!creneau || creneau.sessionId !== sessionId) return { ok: false, erreur: "Ce créneau n’est plus dans la session. Rechargez la page." };
  if (!(await peutSignerCreneau(utilisateur, creneauId))) return { ok: false, erreur: "Ce créneau est confié à un autre formateur." };
  const refus = refusFenetre(creneau, fenetre);
  if (refus) return { ok: false, erreur: refus };
  return enregistrerSignatureFormateur({ creneauId, userId: utilisateur.id, nomSigne: utilisateur.nom, trace, saisieParId: null, ...origine });
}
