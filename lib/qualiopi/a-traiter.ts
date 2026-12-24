import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { repartirPayeurs } from "@/lib/facturation/payeurs";
import { fonctionActive } from "@/lib/fonctions";
import { attendusParCreneau, AUCUN_ATTENDU } from "@/lib/qualiopi/affectations";
import { etatFormateurs, fenetreSignature } from "@/lib/qualiopi/emargement-regles";
import { lireFenetreEmargement } from "@/lib/qualiopi/organisme";

// Ce qui attend l'administration dans les sessions : feuilles que le formateur peut encore signer, conventions que le
// client a signées, factures d'une session finie. Lu par l'accueil et par les compteurs de la navigation, une fois par
// requête. Chaque ligne porte l'adresse où l'action se fait.

const JOUR = 86_400_000;
// Au-delà, une session finie sans facture a été facturée ailleurs
const JOURS_FACTURE = 90;

export type FeuilleASigner = {
  sessionId: string;
  session: string;
  intitule: string | null;
  debut: Date;
  fin: Date;
  ferme: Date;
  signatures: number;
};
export type TravailSessions = {
  feuilles: { nombre: number; premiere: FeuilleASigner | null; href: string };
  conventions: { nombre: number; depuis: Date | null; href: string };
  factures: { nombre: number; sessions: number; href: string };
};

const RIEN: TravailSessions = {
  feuilles: { nombre: 0, premiere: null, href: "/admin/sessions" },
  conventions: { nombre: 0, depuis: null, href: "/admin/sessions" },
  factures: { nombre: 0, sessions: 0, href: "/admin/sessions" },
};

const onglet = (sessionId: string, cle: string) => `/admin/sessions/${sessionId}?onglet=${cle}`;

export const travailSessions = cache(async (): Promise<TravailSessions> => {
  if (!(await fonctionActive("qualiopi"))) return RIEN;
  const maintenant = new Date();
  const [feuilles, conventions, factures] = await Promise.all([feuillesASigner(maintenant), conventionsAContresigner(), facturesAPreparer(maintenant)]);
  return { feuilles, conventions, factures };
});

export const reclamationsATraiter = cache(async () =>
  (await fonctionActive("qualiopi")) ? prisma.reclamation.count({ where: { statut: { in: ["OUVERTE", "EN_COURS"] } } }) : 0,
);

// Créneaux finis dont la signature court encore et que leurs formateurs n'ont pas tous signés, celui qui ferme le premier
// d'abord. Pendant le créneau, le formateur a le temps : rien à signaler. Une fois la fenêtre fermée, plus rien à faire ici.
async function feuillesASigner(maintenant: Date): Promise<TravailSessions["feuilles"]> {
  const fenetre = await lireFenetreEmargement();
  const creneaux = await prisma.creneauEmargement.findMany({
    where: { fin: { lte: maintenant, gte: new Date(maintenant.getTime() - fenetre.marge * 60_000) } },
    orderBy: [{ fin: "asc" }, { id: "asc" }],
    select: {
      id: true,
      debut: true,
      fin: true,
      intitule: true,
      signaturesFormateur: { select: { userId: true, nomSigne: true } },
      session: { select: { id: true, nom: true } },
      _count: { select: { signatures: true } },
    },
  });
  if (!creneaux.length) return RIEN.feuilles;
  const attendus = await attendusParCreneau([...new Set(creneaux.map((c) => c.session.id))]);
  const restants = creneaux.filter((c) => !etatFormateurs(attendus.get(c.id) ?? AUCUN_ATTENDU, c.signaturesFormateur).complet);
  const c = restants[0];
  if (!c) return RIEN.feuilles;
  return {
    nombre: restants.length,
    premiere: {
      sessionId: c.session.id,
      session: c.session.nom,
      intitule: c.intitule,
      debut: c.debut,
      fin: c.fin,
      ferme: fenetreSignature(c, fenetre).ferme,
      signatures: c._count.signatures,
    },
    href: onglet(c.session.id, "emargement"),
  };
}

async function conventionsAContresigner(): Promise<TravailSessions["conventions"]> {
  const demandes = await prisma.signatureConvention.findMany({
    where: { active: true, statut: "SIGNEE_CLIENT" },
    orderBy: { clientSigneLe: "asc" },
    select: { clientSigneLe: true, inscriptionId: true, inscription: { select: { sessionId: true } } },
  });
  const d = demandes[0];
  if (!d) return RIEN.conventions;
  // Le panneau du stagiaire porte la contresignature
  return { nombre: demandes.length, depuis: d.clientSigneLe, href: `/admin/sessions/${d.inscription.sessionId}?inscription=${d.inscriptionId}` };
}

// Payeurs sans brouillon des sessions finies, quand un outil de facturation est relié
async function facturesAPreparer(maintenant: Date): Promise<TravailSessions["factures"]> {
  if (!(await prisma.connexionFacturation.count())) return RIEN.factures;
  const sessions = await prisma.sessionFormation.findMany({
    where: { fin: { lt: maintenant, gte: new Date(maintenant.getTime() - JOURS_FACTURE * JOUR) }, inscriptions: { some: { ligneFacture: null } } },
    orderBy: { fin: "asc" },
    select: {
      id: true,
      inscriptions: {
        where: { ligneFacture: null },
        select: {
          id: true,
          statut: true,
          financement: true,
          numeroDossier: true,
          entreprise: true,
          entrepriseSiret: true,
          entrepriseAdresse: true,
          entrepriseContact: true,
          tarifCentimes: true,
          user: { select: { id: true, name: true, email: true, adressePostale: true } },
        },
      },
    },
  });
  const parSession = sessions.map((s) => ({ id: s.id, nombre: repartirPayeurs(s.inscriptions).payeurs.length })).filter((s) => s.nombre > 0);
  if (!parSession[0]) return RIEN.factures;
  return {
    nombre: parSession.reduce((n, s) => n + s.nombre, 0),
    sessions: parSession.length,
    href: onglet(parSession[0].id, "facturation"),
  };
}
