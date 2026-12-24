import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { SANS_APERCU } from "@/lib/apercu";
import { depotsACorriger } from "@/lib/atelier";
import { questionsSansReponse } from "@/lib/commentaires";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";
import { compteursEleves } from "@/lib/eleves";
import { suggestionsATraiter } from "@/lib/liens";
import { JOURS_ABANDONS } from "@/lib/automatisations-admin";
import { reclamationsATraiter, travailSessions } from "@/lib/qualiopi/a-traiter";
import { listeOffresAdmin } from "@/lib/vitrines";

// Accueil de l'administration : ce qui attend une action, le prochain live, les offres en vente et les derniers
// inscrits. Les chiffres de la semaine et la courbe viennent de lib/statistiques.ts. Les comptes d'aperçu (« Voir en
// tant que ») ne comptent nulle part. Aucun montant : le LMS ne garde pas ce qui a été payé (Creem et Stripe le
// gardent).

const ELEVE = { role: "ELEVE", ...SANS_APERCU } satisfies Prisma.UserWhereInput;

// Ce qui attend l'équipe, du plus urgent (un élève attend une réponse) au plus rare. `depuis` : la plus ancienne chose
// en attente, quand elle se lit sans détour.
export async function aTraiter() {
  const [questions, plusAncienneQuestion, livrables, plusAncienLivrable, sujets, eleves, abandons, reclamations, sessions] = await Promise.all([
    questionsSansReponse(),
    prisma.commentaire.findFirst({
      where: { parentId: null, supprimeLe: null, equipe: false, reponses: { none: { equipe: true, supprimeLe: null } }, user: SANS_APERCU },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    depotsACorriger(),
    prisma.depotAtelier.findFirst({ where: { statut: "DEPOSE", user: SANS_APERCU }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    suggestionsATraiter(),
    compteursEleves(),
    // Automatisations qui ont abandonné un membre ces 30 derniers jours (dernier essai échoué), comme la liste des
    // automatisations : nombre d'automatisations concernées et de membres
    prisma.$queryRaw<{ automatisations: bigint; membres: bigint }[]>`
      SELECT count(DISTINCT details->>'automatisationId') AS automatisations, count(DISTINCT "userId") AS membres
      FROM "Activite"
      WHERE type = 'automatisation.echec' AND (details->>'dernier')::boolean IS TRUE AND details ? 'automatisationId'
        AND "createdAt" > now() - interval '${Prisma.raw(String(JOURS_ABANDONS))} days'`,
    // Qualiopi coupé dans les réglages (Fonctions) : rien de ce qui suit ne se compte
    reclamationsATraiter(),
    travailSessions(),
  ]);
  return {
    questions: { nombre: questions, depuis: plusAncienneQuestion?.createdAt ?? null },
    livrables: { nombre: livrables, depuis: plusAncienLivrable?.createdAt ?? null },
    sujets,
    aRelancer: eleves.invitations,
    expirentBientot: eleves.bientot,
    automatisations: { nombre: Number(abandons[0]?.automatisations ?? 0), membres: Number(abandons[0]?.membres ?? 0) },
    reclamations,
    ...sessions,
    eleves: { tous: eleves.tous, actifs: eleves.actifs },
  };
}
export type ATraiter = Awaited<ReturnType<typeof aTraiter>>;

// Le live en cours ou le prochain : son public (groupes d'accès, aucun = tous ceux qui ont l'accès aux lives) et le
// nombre d'élèves qui ont demandé un rappel.
export async function prochainLive(maintenant = new Date()) {
  const live = await prisma.evenement.findFirst({
    where: { fin: { gt: maintenant } },
    orderBy: { debut: "asc" },
    select: {
      id: true,
      titre: true,
      debut: true,
      fin: true,
      lienMeet: true,
      tags: { orderBy: { createdAt: "asc" }, select: { nom: true, couleur: true } },
      _count: { select: { rappels: { where: { user: SANS_APERCU } } } },
    },
  });
  if (!live) return null;
  const { _count, ...reste } = live;
  return { ...reste, rappels: _count.rappels, enDirect: live.debut <= maintenant };
}
export type ProchainLive = NonNullable<Awaited<ReturnType<typeof prochainLive>>>;

const JOURS_VEDETTE = 7;

// Créneau de session en cours, ou le prochain des sept jours à venir : ce que l'accueil met en avant. `sansLien` : une
// session à distance où personne ne pourra entrer.
export async function prochainCreneau(maintenant = new Date()) {
  if (!(await fonctionActive("qualiopi"))) return null;
  const c = await prisma.creneauEmargement.findFirst({
    where: { fin: { gt: maintenant }, debut: { lt: new Date(maintenant.getTime() + JOURS_VEDETTE * 86_400_000) } },
    orderBy: [{ debut: "asc" }, { id: "asc" }],
    select: {
      debut: true,
      fin: true,
      intitule: true,
      evenement: { select: { lienMeet: true } },
      _count: { select: { salles: true } },
      session: {
        select: {
          id: true,
          nom: true,
          modalite: true,
          lienVisio: true,
          formation: { select: { titre: true } },
          _count: { select: { inscriptions: { where: { statut: { not: "ABANDON" } } } } },
        },
      },
    },
  });
  if (!c) return null;
  const { session } = c;
  return {
    sessionId: session.id,
    session: session.nom,
    formation: session.formation.titre,
    intitule: c.intitule,
    debut: c.debut,
    fin: c.fin,
    stagiaires: session._count.inscriptions,
    enCours: c.debut <= maintenant,
    sansLien: session.modalite === "DISTANCIEL" && !session.lienVisio && !c.evenement?.lienMeet && c._count.salles === 0,
  };
}
export type CreneauVedette = NonNullable<Awaited<ReturnType<typeof prochainCreneau>>>;

// Offres en vente (non archivées, au moins une formule en vente), les plus récentes d'abord : inscrits, places et fin
// des inscriptions, comme la liste des offres.
export async function offresEnVente(maintenant = new Date()) {
  const offres = await listeOffresAdmin(maintenant);
  return offres
    .filter((o) => !o.archiveeLe && o.formulesEnVente > 0)
    .toReversed()
    .map((o) => ({ id: o.id, nom: o.nom, publiee: o.publiee, ventes: o.ventes, eteintes: o.formulesEteintes }));
}
export type OffreEnVente = Awaited<ReturnType<typeof offresEnVente>>[number];

// Derniers accès ouverts par un achat ou à la main (ni import Circle ni automatisation, comme « Accès ouverts » des
// statistiques), un par arrivée : une offre qui donne trois groupes d'accès ouvre trois accès d'un coup, rangés ensemble.
export async function derniersInscrits(nombre = 6) {
  const acces = await prisma.acces.findMany({
    where: { origine: { in: ["ACHAT", "MANUEL"] }, user: ELEVE },
    orderBy: { createdAt: "desc" },
    take: nombre * 4,
    select: {
      id: true,
      createdAt: true,
      origine: true,
      reference: true,
      user: { select: { id: true, name: true, email: true } },
      tag: { select: { nom: true, couleur: true } },
      offre: { select: { nom: true } },
    },
  });
  const arrivees = new Map<
    string,
    {
      cle: string;
      le: Date;
      origine: "ACHAT" | "MANUEL";
      eleve: { id: string; nom: string; email: string };
      offre: string | null;
      tags: { nom: string; couleur: string }[];
    }
  >();
  for (const a of acces) {
    // Même élève, même référence (session de paiement, don) : une seule arrivée
    const cle = `${a.user.id}:${a.reference ?? a.id}`;
    const deja = arrivees.get(cle);
    if (deja) {
      if (!deja.tags.some((t) => t.nom === a.tag.nom)) deja.tags.push(a.tag);
      continue;
    }
    if (arrivees.size >= nombre) continue;
    arrivees.set(cle, {
      cle,
      le: a.createdAt,
      origine: a.origine as "ACHAT" | "MANUEL",
      eleve: { id: a.user.id, nom: a.user.name, email: a.user.email },
      offre: a.offre?.nom ?? null,
      tags: [a.tag],
    });
  }
  return [...arrivees.values()];
}
export type Arrivee = Awaited<ReturnType<typeof derniersInscrits>>[number];
