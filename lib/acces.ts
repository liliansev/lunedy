import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi } from "@/lib/email";
import { cleAchat, enregistrerEvenements, evenementsAccesDonne, type SuiteEvenements } from "@/lib/evenements-automatisations";
import { nomReserve } from "@/lib/noms";
import { libererEmailAutomatisation, reserverEmailAutomatisation } from "@/lib/quota-email";
import { guillemets } from "@/lib/typographie";
import { CLE_TAG_LAB, finApresJours, type OuvrirAccesInput, type RetirerAccesInput } from "@/lib/validations/acces";
import { type BilanAutomatisations, bilanVide } from "@/lib/validations/automatisations";
import { ARRIVEE } from "@/lib/validations/connexion";

export class ErreurAcces extends Error {
  constructor(
    public code: "tag_inconnu" | "eleve_inconnu" | "offre_inconnue" | "offre_sans_tag",
    message: string,
  ) {
    super(message);
  }
}

// Un accès est actif s'il n'est pas retiré et que sa fin n'est pas passée.
export const accesActif = (maintenant = new Date()): Prisma.AccesWhereInput => ({
  retireLe: null,
  OR: [{ fin: null }, { fin: { gt: maintenant } }],
});

// Automatisations « groupe d'accès donné » écrites avec l'accès (lib/evenements-automatisations.ts), appliquées après
// la transaction. Ne lève jamais (le moteur non plus) : ce qui échoue reste en attente et le tour le rejoue.
export async function appliquerEvenementsAcces(ids: string[]): Promise<BilanAutomatisations> {
  if (!ids.length) return bilanVide();
  // Chargé à l'appel : lib/automatisations.ts importe ce module.
  const { traiterEvenements } = await import("@/lib/automatisations");
  return traiterEvenements(ids);
}

function nomParDefaut(email: string) {
  const local = email.split("@")[0] ?? email;
  return local.replace(/[._-]+/g, " ").replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

// Nom d'un élève créé par un achat (API d'accès, paiement Stripe) : celui reçu, sauf s'il est réservé à l'équipe
// (lib/noms.ts) ; l'élève s'afficherait sinon sous ce nom à côté de ses questions. Le nom tiré de l'adresse le
// remplace, comme quand aucun nom n'est reçu, et « Élève » si celui-là l'est aussi. L'élève choisit le sien ensuite
// dans « Mon compte », sous la même règle.
const NOM_NEUTRE = "Élève";
async function nomDAcheteur(nom: string | undefined, email: string) {
  const equipe = (await prisma.user.findMany({ where: { role: "ADMIN" }, select: { name: true } })).map((u) => u.name);
  return [nom, nomParDefaut(email)].find((n) => n?.trim() && !nomReserve(n, equipe)) ?? NOM_NEUTRE;
}

// Un tag à la fois, pour l'API d'accès (automatisation de vente) : élève créé s'il n'existe pas, accès idempotent sur
// la référence de l'achat, e-mail de bienvenue. `abonnementStripeId` : accès qui naît relié à son abonnement, que le
// webhook suit ensuite jusqu'à la fin (lib/lab.ts). Les achats d'une offre passent par ouvrirAccesParOffre.
export async function ouvrirAcces(input: OuvrirAccesInput, { abonnementStripeId }: { abonnementStripeId?: string } = {}) {
  const [tag, nom] = await Promise.all([
    prisma.tag.findUnique({ where: { cle: input.tag }, select: { id: true, nom: true } }),
    nomDAcheteur(input.nom, input.email),
  ]);
  if (!tag) throw new ErreurAcces("tag_inconnu", `Aucun groupe d'accès n'a la clé « ${input.tag} ».`);

  const lireExistant = () =>
    prisma.acces.findUnique({
      where: { tagId_reference: { tagId: tag.id, reference: input.reference } },
      select: { id: true, userId: true },
    });

  const creer = () =>
    prisma.$transaction(async (tx) => {
      const existant = await tx.acces.findUnique({
        where: { tagId_reference: { tagId: tag.id, reference: input.reference } },
        select: { id: true, userId: true },
      });
      if (existant) return { statut: "deja" as const, accesId: existant.id, userId: existant.userId, evenements: [] as string[] };

      const user = await tx.user.upsert({
        where: { email: input.email },
        update: {},
        create: { id: randomUUID(), email: input.email, name: nom },
        select: { id: true },
      });
      const acces = await tx.acces.create({
        data: {
          userId: user.id,
          tagId: tag.id,
          origine: input.origine,
          reference: input.reference,
          abonnementStripeId: abonnementStripeId ?? null,
          fin: input.fin ? new Date(input.fin) : null,
        },
        select: { id: true },
      });
      await tx.activite.create({
        data: {
          userId: user.id,
          type: "acces.ouvert",
          details: { tag: tag.nom, origine: input.origine, reference: input.reference },
        },
      });
      // « Groupe d'accès donné », sans e-mail d'automatisation si l'appel n'en voulait pas (l'import Circle ne passe pas ici)
      const evenements = await evenementsAccesDonne(tx, [{ accesId: acces.id, userId: user.id, tagId: tag.id }], {
        origine: "API d’accès",
        silencieux: !input.envoyerEmail,
      });
      return { statut: "cree" as const, accesId: acces.id, userId: user.id, evenements };
    });

  let resultat: Awaited<ReturnType<typeof creer>>;
  try {
    resultat = await creer();
  } catch (erreur) {
    // Deux appels simultanés pour le même achat : le second bute sur une contrainte d'unicité.
    // On renvoie l'accès créé par le premier, comme pour un appel répété.
    if (!(erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")) throw erreur;
    const existant = await lireExistant();
    if (!existant) throw erreur;
    resultat = { statut: "deja", accesId: existant.id, userId: existant.userId, evenements: [] };
  }

  // L'e-mail part après la transaction : un échec d'envoi ne doit pas annuler l'accès. Il est noté sur la fiche de l'élève.
  let emailEnvoye = false;
  if (resultat.statut === "cree" && input.envoyerEmail) {
    try {
      await envoyerLienBienvenue(input.email, tag.id, { achat: input.origine === "ACHAT" });
      emailEnvoye = true;
    } catch (erreur) {
      console.error("[acces] e-mail de bienvenue non envoyé", input.email, erreur);
      await noterEmailNonEnvoye(resultat.userId, { tag: tag.nom, reference: input.reference }, erreur);
    }
  }

  const { evenements, ...rendu } = resultat;
  return { ...rendu, tag: tag.nom, emailEnvoye, automatisations: await appliquerEvenementsAcces(evenements) };
}

// E-mail d'accès qui n'est pas parti (Resend refuse ou ne répond pas) : l'accès est ouvert, mais l'élève ne le sait pas.
// L'activité « acces.email_non_envoye » (tag ou offre, référence de l'achat, erreur courte) le dit sur sa fiche, d'où
// l'équipe renvoie le lien de connexion (menu de l'accès). Pour un achat, elle sert aussi de file : le tour de
// lib/email-achat.ts renvoie l'e-mail et prévient l'équipe. Une écriture refusée reste au journal.
async function noterEmailNonEnvoye(
  userId: string,
  quoi: { tag: string; reference: string; raison?: "quota" } | { offre: string; reference: string },
  erreur: unknown,
) {
  const message = (erreur instanceof Error ? erreur.message : String(erreur)).replace(/\s+/g, " ").slice(0, 300);
  await prisma.activite
    .create({ data: { userId, type: "acces.email_non_envoye", details: { ...quoi, erreur: message } } })
    .catch((e: unknown) => console.error("[acces] e-mail non envoyé non noté sur la fiche", userId, e));
}

export type IssueAccesOffre = {
  // « deja » : rien de neuf (paiement rejoué, ou élève déjà inscrit à l'offre)
  statut: "cree" | "deja";
  userId: string;
  // Accès ouverts par cet appel, un par tag
  ouverts: { id: string; tagId: string }[];
  offre: string;
  emailEnvoye: boolean;
  // Automatisations « groupe d'accès donné » des accès ouverts ; avec `automatisationsApres`, leurs événements, à appliquer
  // par l'appelant (bilan vide ici)
  automatisations: BilanAutomatisations;
  evenements: string[];
};

// Accès donnés par une offre (lib/offres.ts) : un par tag qu'elle donne, reliés à elle (Acces.offreId), en une
// transaction, puis un seul e-mail de bienvenue qui nomme l'offre. L'élève est créé s'il n'existe pas.
// - achat (webhook) : idempotent sur `reference` (la session Stripe) ; un paiement rejoué ne crée rien de plus et
//   n'envoie pas de second e-mail. Deux livraisons simultanées butent sur l'unicité (tag, référence) : la seconde relit.
// - participant ajouté depuis la page de l'offre (`seulementSiNouveau`) : rien ne s'ouvre si l'élève y est déjà inscrit
//   (accès actif venu d'elle) ; verrou par élève et par offre contre les doubles clics.
// `abonnementStripeId` : les accès naissent reliés à l'abonnement qui les paie (ils suivent ensemble sa fin).
// Durées (DureeOffre, 2026-12-05) : un groupe que l'offre donne pour une durée (« les lives pendant 4 semaines ») reçoit
// un accès daté, qui finit `jours` jours plus tard à 23 h 59 heure de Paris. Si l'élève a déjà un accès daté en cours à
// ce groupe, le nouveau part de sa fin : racheter prolonge, sans perdre les jours restants. Un accès daté n'est pas relié
// à l'abonnement d'un paiement en plusieurs fois (lib/lab.ts effacerait sa fin, puis le rendrait « à vie » une fois
// tout réglé). Les durées sont ignorées (`sansDurees`) pour un abonnement mensuel ou annuel, qui règle lui-même la
// durée, et quand tous les groupes de l'offre sont datés alors qu'un abonnement paie : il lui faut un accès à suivre.
export async function ouvrirAccesParOffre(input: {
  email: string;
  nom?: string;
  offreId: string;
  origine: "ACHAT" | "MANUEL";
  reference: string;
  abonnementStripeId?: string;
  // Abonnement Creem qui paie l'achat (lib/webhook-creem.ts) : mêmes règles que l'abonnement Stripe
  abonnementCreemId?: string;
  // Abonnement mensuel ou annuel : les durées de l'offre ne s'appliquent pas
  sansDurees?: boolean;
  envoyerEmail: boolean;
  seulementSiNouveau?: boolean;
  // Administrateur qui ajoute le participant, journalisé
  par?: string;
  // Ne pas appliquer les automatisations ici : rendre leurs événements (webhook, qui les applique après sa réponse)
  automatisationsApres?: boolean;
}): Promise<IssueAccesOffre> {
  const [offre, nom] = await Promise.all([
    prisma.offre.findUnique({
      where: { id: input.offreId },
      select: { id: true, nom: true, tags: { select: { id: true, nom: true, cle: true } }, durees: { select: { tagId: true, jours: true } } },
    }),
    nomDAcheteur(input.nom, input.email),
  ]);
  if (!offre) throw new ErreurAcces("offre_inconnue", `Aucune offre n'a l'identifiant « ${input.offreId} ».`);
  // Le Lab ne se donne jamais par une offre (refusé à l'écriture) : par sûreté, il n'est pas ouvert ici non plus.
  const tags = offre.tags.filter((t) => t.cle !== CLE_TAG_LAB);
  if (!tags.length) throw new ErreurAcces("offre_sans_tag", `L'offre « ${offre.nom} » ne donne aucun groupe d'accès.`);

  const parTag = new Map(offre.durees.map((d) => [d.tagId, d.jours]));
  const toutDate = tags.every((t) => parTag.has(t.id));
  const durees = input.sansDurees || ((input.abonnementStripeId || input.abonnementCreemId) && toutDate) ? new Map<string, number>() : parTag;

  const lireExistant = () => prisma.acces.findFirst({ where: { reference: input.reference }, select: { userId: true } });

  const creer = () =>
    prisma.$transaction(async (tx) => {
      if (input.seulementSiNouveau) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`offre:${input.email}:${offre.id}`}))`;
      // Même achat déjà traité : rien de plus, même si l'offre a gagné un tag depuis (un tag ajouté vaut pour les
      // inscriptions suivantes), et pas de second e-mail.
      const existant = await tx.acces.findFirst({ where: { reference: input.reference }, select: { userId: true } });
      if (existant) return { statut: "deja" as const, userId: existant.userId, ouverts: [], evenements: [] as string[] };
      const userId = (
        await tx.user.upsert({ where: { email: input.email }, update: {}, create: { id: randomUUID(), email: input.email, name: nom }, select: { id: true } })
      ).id;
      if (input.seulementSiNouveau && (await tx.acces.findFirst({ where: { userId, offreId: offre.id, ...accesActif() }, select: { id: true } }))) {
        return { statut: "deja" as const, userId, ouverts: [], evenements: [] as string[] };
      }

      const maintenant = new Date();
      const ouverts: { id: string; tagId: string }[] = [];
      for (const tag of tags) {
        const jours = durees.get(tag.id);
        let fin: Date | null = null;
        if (jours) {
          // Accès daté déjà en cours à ce groupe : le nouveau part de sa fin (les jours restants ne sont pas perdus).
          const enCours = await tx.acces.findFirst({
            where: { userId, tagId: tag.id, retireLe: null, fin: { gt: maintenant } },
            orderBy: { fin: "desc" },
            select: { fin: true },
          });
          fin = finApresJours(enCours?.fin ?? maintenant, jours);
        }
        const acces = await tx.acces.create({
          data: {
            userId,
            tagId: tag.id,
            offreId: offre.id,
            origine: input.origine,
            reference: input.reference,
            abonnementStripeId: fin ? null : (input.abonnementStripeId ?? null),
            abonnementCreemId: fin ? null : (input.abonnementCreemId ?? null),
            fin,
          },
          select: { id: true, tagId: true },
        });
        ouverts.push(acces);
        await tx.activite.create({
          data: {
            userId,
            type: "acces.ouvert",
            details: {
              tag: tag.nom,
              offre: offre.nom,
              origine: input.origine,
              reference: input.reference,
              ...(fin ? { fin: fin.toISOString(), jours } : {}),
              ...(input.par ? { par: input.par } : {}),
            },
          },
        });
      }
      // Achat : l'événement « offre achetée » part avec les accès, dans la même transaction (lib/automatisations.ts,
      // traiterAchat : appliqué par le webhook, même sur un paiement rejoué, tant qu'il n'est pas traité ; sinon par le tour).
      if (input.origine === "ACHAT" && ouverts.length) {
        await enregistrerEvenements(tx, [{ type: "OFFRE_ACHETEE", userId, sourceId: offre.id, cle: cleAchat(input.reference), origine: `achat ${input.reference}` }]);
      }
      const evenements = await evenementsAccesDonne(
        tx,
        ouverts.map((o) => ({ accesId: o.id, userId, tagId: o.tagId })),
        { origine: input.origine === "ACHAT" ? `achat ${input.reference}` : (input.par ?? "participant ajouté"), silencieux: !input.envoyerEmail },
      );
      return { statut: ouverts.length ? ("cree" as const) : ("deja" as const), userId, ouverts, evenements };
    });

  let resultat: Awaited<ReturnType<typeof creer>>;
  try {
    resultat = await creer();
  } catch (erreur) {
    // Deux livraisons simultanées du même paiement : la seconde bute sur l'unicité (tag, référence) et relit les accès
    // ouverts par la première, comme pour un appel répété.
    if (!(erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")) throw erreur;
    const existant = await lireExistant();
    if (!existant) throw erreur;
    resultat = { statut: "deja", userId: existant.userId, ouverts: [], evenements: [] };
  }

  // L'e-mail part après la transaction : un échec d'envoi ne doit pas annuler les accès. Il est noté sur la fiche de
  // l'élève.
  let emailEnvoye = false;
  if (resultat.statut === "cree" && input.envoyerEmail) {
    try {
      const destinataire = await prisma.user.findUnique({ where: { id: resultat.userId }, select: { email: true } });
      await envoyerLienBienvenue(destinataire?.email ?? input.email, null, { offreId: offre.id, achat: input.origine === "ACHAT" });
      emailEnvoye = true;
    } catch (erreur) {
      console.error("[acces] e-mail de bienvenue non envoyé", input.email, erreur);
      await noterEmailNonEnvoye(resultat.userId, { offre: offre.nom, reference: input.reference }, erreur);
    }
  }
  const { evenements, ...rendu } = resultat;
  if (input.automatisationsApres) return { ...rendu, offre: offre.nom, emailEnvoye, automatisations: bilanVide(), evenements };
  return { ...rendu, offre: offre.nom, emailEnvoye, automatisations: await appliquerEvenementsAcces(evenements), evenements: [] };
}

// E-mail de bienvenue : un lien de connexion qui nomme ce que l'accès ouvre (gabarit emails/lien-connexion.ts).
// Seul l'identifiant du tag (ou de l'offre) voyage dans les métadonnées (lib/auth.ts le vérifie en base) ; le libellé se
// construit avec offreDuTag (lib/tags.ts) : les titres des formations ouvertes plutôt que le nom du tag, qui peut être
// interne (« CPF - Make ») et ne se glisse pas derrière une préposition (« Votre accès à Le Lab »). Une offre se nomme
// par son nom public (celui de sa vitrine).
// Un lien expiré ou déjà servi mène droit à la connexion, qui explique et propose un nouveau lien. Un lien valide mène à
// l'espace du rôle (ARRIVEE : l'accueil pour un élève).
// `achat` : le lien de l'e-mail d'un achat dure 24 heures au lieu de 15 minutes, et l'e-mail porte aussi le message et le
// bouton « après l'achat » de l'offre (lib/auth.ts).
export async function envoyerLienBienvenue(email: string, tagId: string | null, { offreId, achat = false }: { offreId?: string; achat?: boolean } = {}) {
  const metadata = offreId ? { offreId, achat } : tagId ? { tagId, achat } : null;
  await auth.api.signInMagicLink({
    body: { email, callbackURL: ARRIVEE, errorCallbackURL: "/connexion", ...(metadata ? { metadata } : {}) },
    headers: new Headers(),
  });
}

export async function retirerAcces(input: RetirerAccesInput) {
  const [tag, user] = await Promise.all([
    prisma.tag.findUnique({ where: { cle: input.tag }, select: { id: true, nom: true } }),
    prisma.user.findUnique({ where: { email: input.email }, select: { id: true } }),
  ]);
  if (!tag) throw new ErreurAcces("tag_inconnu", `Aucun groupe d'accès n'a la clé « ${input.tag} ».`);
  if (!user) throw new ErreurAcces("eleve_inconnu", `Aucun élève n'a l'adresse ${input.email}.`);

  const resultat = await prisma.$transaction(async (tx) => {
    const { count } = await tx.acces.updateMany({
      where: { userId: user.id, tagId: tag.id, retireLe: null, ...(input.reference ? { reference: input.reference } : {}) },
      data: { retireLe: new Date(), motifRetrait: input.motif ?? null },
    });
    if (count > 0) {
      await tx.activite.create({
        data: { userId: user.id, type: "acces.retire", details: { tag: tag.nom, motif: input.motif ?? null } },
      });
    }
    return { retires: count, tag: tag.nom };
  });
  // Automatisations « accès terminé » tout de suite plutôt qu'au prochain tour (lib/automatisations.ts). Ne change pas
  // la réponse : un échec reste au journal, et le tour reprend ce qui n'a pas été vu.
  if (resultat.retires > 0) {
    const { traiterAccesTermines } = await import("@/lib/automatisations");
    await traiterAccesTermines({ userId: user.id }).catch((e: unknown) => console.error("[acces] fins d'accès non traitées", user.id, e));
  }
  return resultat;
}

// ---------- Accès donnés par une automatisation ----------

// Référence d'un accès donné par une automatisation quand un tag (étiquette) est posé sur l'élève : une par groupe
// d'accès, tag et élève (unicité tag + référence). Retirer ce tag ne retire que les accès qui portent sa référence :
// jamais un accès acheté, importé ou donné à la main.
export const referenceEtiquette = (etiquetteId: string, userId: string) => `etiquette:${etiquetteId}:${userId}`;

const actifA = (a: { retireLe: Date | null; fin: Date | null }, maintenant: Date) => !a.retireLe && (!a.fin || a.fin > maintenant);

export type IssueAccesAutomatisation = {
  // Accès créés, rouverts (tag retiré puis reposé, ou durée écoulée) ou prolongés par cet appel
  ouverts: { tagId: string; tag: string; issue: "cree" | "rouvert" | "prolonge" }[];
  // Événements « groupe d'accès donné » écrits avec eux, à traiter dans la chaîne en cours
  evenements: string[];
  // E-mail d'accès : parti, retenu par le quota du jour, refusé par Resend, adresse sans envoi (.invalid), ou aucun (pas
  // demandé, rien de nouveau)
  email: "envoye" | "quota" | "erreur" | "invalide" | "aucun";
  // Le tag a été retiré entre-temps : rien n'est donné
  tagAbsent: boolean;
};

// Référence d'un accès donné par l'étape d'une exécution de workflow lancé par autre chose qu'un tag posé : propre à
// l'exécution et à l'étape (un nouvel essai retrouve son accès).
export const referenceExecution = (executionId: string, etapeId: string) => `execution:${executionId}:${etapeId}`;

// « Donner des groupes d'accès » (lib/automatisations.ts) : un accès par groupe, origine AUTOMATISATION, référence du tag
// posé (referenceEtiquette) quand le workflow part d'un tag ajouté, sinon de l'exécution (referenceExecution), sans offre (ce n'est pas un achat : il ne prend aucune place d'offre), en une transaction,
// puis un seul e-mail d'accès même pour plusieurs groupes. Verrou par élève et par tag : deux poses simultanées du même
// tag ne se marchent pas dessus. Pour chaque groupe :
// - aucun accès de ce tag : créé, pour `dureeJours` jours ou à vie ;
// - accès de ce tag encore ouvert : rien, sauf si la nouvelle durée va plus loin (deux automatisations du même tag) ;
// - accès de ce tag retiré ou terminé (tag retiré puis reposé) : rouvert pour une nouvelle durée.
// L'e-mail (`envoyerEmail`) ne part que si l'un des groupes n'était pas déjà ouvert à l'élève par un autre accès : un
// élève qui a déjà acheté la formation n'est pas réinvité ; il compte dans les e-mails facultatifs du jour
// (lib/quota-email.ts) : au-delà du plafond, il ne part pas et la fiche le dit (raison « quota »). Sous le verrou, le tag
// doit être encore posé (retiré entre-temps : rien n'est donné ; seulement quand le workflow part d'un tag). Le Lab ne se donne jamais ainsi (abonnement Stripe ; refusé à
// l'écriture de l'automatisation, écarté ici par sûreté). `automatisation` : libellé journalisé avec chaque accès.
export async function ouvrirAccesParAutomatisation(input: {
  userId: string;
  // Workflow parti d'un tag ajouté : ce tag (référence du tag, et il doit être encore posé) ; sinon, la référence de l'exécution
  etiquette: { id: string; nom: string } | null;
  reference: string;
  tagIds: string[];
  dureeJours: number | null;
  envoyerEmail: boolean;
  automatisation: string;
  // Chaîne en cours : niveau, origine et silence des événements « groupe d'accès donné »
  suite?: SuiteEvenements;
}): Promise<IssueAccesAutomatisation> {
  const { etiquette } = input;
  const reference = etiquette ? referenceEtiquette(etiquette.id, input.userId) : input.reference;
  const ecrits = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${etiquette ? `etiquette:${input.userId}:${etiquette.id}` : `auto-acces:${input.userId}:${reference}`}))`;
    if (etiquette) {
      const pose = await tx.etiquetteMembre.findUnique({ where: { etiquetteId_userId: { etiquetteId: etiquette.id, userId: input.userId } }, select: { userId: true } });
      if (!pose) return null;
    }
    const maintenant = new Date();
    const fin = input.dureeJours ? new Date(maintenant.getTime() + input.dureeJours * 86_400_000) : null;
    const tags = await tx.tag.findMany({ where: { id: { in: input.tagIds }, cle: { not: CLE_TAG_LAB } }, select: { id: true, nom: true } });
    const existants = await tx.acces.findMany({ where: { reference, tagId: { in: tags.map((t) => t.id) } }, select: { id: true, tagId: true, fin: true, retireLe: true } });
    const actifsAvant = await tx.acces.findMany({ where: { userId: input.userId, tagId: { in: tags.map((t) => t.id) }, ...accesActif(maintenant) }, select: { tagId: true } });
    const dejaOuverts = new Set(actifsAvant.map((a) => a.tagId));
    const faits: (IssueAccesAutomatisation["ouverts"][number] & { nouveau: boolean; accesId: string })[] = [];
    for (const tag of tags) {
      const existant = existants.find((a) => a.tagId === tag.id);
      const details = { tag: tag.nom, origine: "AUTOMATISATION", ...(etiquette ? { etiquette: etiquette.nom } : {}), automatisation: input.automatisation, fin: fin?.toISOString() ?? null };
      if (!existant) {
        const cree = await tx.acces.create({ data: { userId: input.userId, tagId: tag.id, origine: "AUTOMATISATION", reference, debut: maintenant, fin }, select: { id: true } });
        await tx.activite.create({ data: { userId: input.userId, type: "acces.ouvert", details } });
        faits.push({ tagId: tag.id, tag: tag.nom, issue: "cree", nouveau: !dejaOuverts.has(tag.id), accesId: cree.id });
      } else if (!actifA(existant, maintenant)) {
        await tx.acces.update({ where: { id: existant.id }, data: { retireLe: null, motifRetrait: null, fin, finTraiteeLe: null } });
        await tx.activite.create({ data: { userId: input.userId, type: "acces.retabli", details } });
        faits.push({ tagId: tag.id, tag: tag.nom, issue: "rouvert", nouveau: !dejaOuverts.has(tag.id), accesId: existant.id });
      } else if (existant.fin && (!fin || fin > existant.fin)) {
        await tx.acces.update({ where: { id: existant.id }, data: { fin } });
        await tx.activite.create({ data: { userId: input.userId, type: "acces.prolonge", details } });
        faits.push({ tagId: tag.id, tag: tag.nom, issue: "prolonge", nouveau: false, accesId: existant.id });
      }
    }
    const evenements = await evenementsAccesDonne(
      tx,
      faits.filter((f) => f.nouveau).map((f) => ({ accesId: f.accesId, userId: input.userId, tagId: f.tagId })),
      input.suite,
    );
    return { faits, evenements };
  });

  if (!ecrits) return { ouverts: [], evenements: [], email: "aucun", tagAbsent: true };
  const { faits: ouverts, evenements } = ecrits;

  // L'e-mail part après la transaction : un échec d'envoi ne doit pas annuler les accès. Il est noté sur la fiche.
  let email: IssueAccesAutomatisation["email"] = "aucun";
  const premier = ouverts.find((o) => o.nouveau);
  const eleve = input.envoyerEmail && premier ? await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true } }) : null;
  if (premier && eleve && adresseSansEnvoi(eleve.email)) {
    // Adresse en .invalid : rien ne part (lib/email.ts), ne rien réserver ni annoncer « envoyé »
    email = "invalide";
  } else if (premier && eleve) {
    let reservation: string | null = null;
    try {
      reservation = await reserverEmailAutomatisation(input.userId, { tag: premier.tag, reference });
      if (reservation === null) {
        email = "quota";
        console.warn("[acces] e-mail d'accès d'une automatisation retenu : quota du jour atteint", eleve.email);
        await noterEmailNonEnvoye(input.userId, { tag: premier.tag, reference, raison: "quota" }, "quota du jour des e-mails facultatifs atteint");
      } else {
        await envoyerLienBienvenue(eleve.email, premier.tagId);
        email = "envoye";
      }
    } catch (erreur) {
      email = "erreur";
      console.error("[acces] e-mail d'accès d'une automatisation non envoyé", eleve.email, erreur);
      if (reservation) await libererEmailAutomatisation(reservation);
      await noterEmailNonEnvoye(input.userId, { tag: premier.tag, reference }, erreur);
    }
  }
  return { ouverts: ouverts.map((o) => ({ tagId: o.tagId, tag: o.tag, issue: o.issue })), evenements, email, tagAbsent: false };
}

// « Retirer des groupes d'accès » (lib/automatisations.ts) : seulement des accès encore ouverts d'origine AUTOMATISATION ;
// un accès acheté, importé ou donné à la main au même groupe n'est jamais touché. Workflow parti d'un tag retiré
// (`etiquette`) : seulement les accès que CE tag avait donnés (sa référence), et le tag doit être encore absent sous le
// verrou (reposé entre-temps : rien n'est retiré, `tagRepose`) ; sinon, tous les accès d'automatisation de ces groupes.
// Retrait, pas suppression : la progression est conservée. Rend les groupes retirés : leur fin passe ensuite par les
// automatisations « accès terminé ».
export async function retirerAccesParAutomatisation(input: {
  userId: string;
  etiquette: { id: string; nom: string } | null;
  tagIds: string[];
  automatisation: string;
}): Promise<{ retires: { tagId: string; tag: string }[]; tagRepose: boolean }> {
  const { etiquette } = input;
  const retires = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${etiquette ? `etiquette:${input.userId}:${etiquette.id}` : `auto-retrait:${input.userId}`}))`;
    if (etiquette) {
      const repose = await tx.etiquetteMembre.findUnique({ where: { etiquetteId_userId: { etiquetteId: etiquette.id, userId: input.userId } }, select: { userId: true } });
      if (repose) return null;
    }
    const maintenant = new Date();
    const ouverts = await tx.acces.findMany({
      where: {
        userId: input.userId,
        ...(etiquette ? { reference: referenceEtiquette(etiquette.id, input.userId) } : {}),
        origine: "AUTOMATISATION",
        tagId: { in: input.tagIds },
        ...accesActif(maintenant),
      },
      select: { id: true, tagId: true, tag: { select: { nom: true } } },
    });
    const motif = etiquette ? `Tag ${guillemets(etiquette.nom)} retiré` : `Retiré par l’automatisation ${input.automatisation}`;
    for (const a of ouverts) {
      await tx.acces.update({ where: { id: a.id }, data: { retireLe: maintenant, motifRetrait: motif } });
      await tx.activite.create({
        data: { userId: input.userId, type: "acces.retire", details: { tag: a.tag.nom, motif, ...(etiquette ? { etiquette: etiquette.nom } : {}), automatisation: input.automatisation } },
      });
    }
    return ouverts.map((a) => ({ tagId: a.tagId, tag: a.tag.nom }));
  });
  return retires ? { retires, tagRepose: false } : { retires: [], tagRepose: true };
}

export type IssueAcces = "cree" | "prolonge" | "retabli" | "abonnement" | "deja";
export type DonAcces = { issue: IssueAcces; userId: string; evenements: string[] };

// Don d'un accès depuis l'admin, sûr face aux envois simultanés (verrou par élève et par tag) :
// - accès actif qui dure déjà assez : rien ne change ;
// - accès actif qui finit plus tôt : sa fin est repoussée ;
// - accès retiré pas encore expiré : il est rétabli (il garde son abonnement Stripe éventuel) ;
// - sinon : un nouvel accès est créé.
// Un accès donné par une automatisation (tag posé, origine AUTOMATISATION) n'entre pas dans ce calcul : prolongé ou
// rétabli ici, il resterait lié au tag, dont le retrait reprendrait alors le don de l'admin. Le don manuel en crée un
// à côté, que le tag ne touche jamais.
// Origine ACHAT (« Abonnement payant au Lab » coché) sur un accès manuel existant, relié à aucun abonnement : il passe
// en ACHAT, sinon le webhook Stripe ne le relierait jamais (il écarte les accès MANUEL). Journalisé (`acces.abonnement`) ;
// seul ce changement d'origine renvoie « abonnement » (R-ADM-4).
// `nom` : nom d'un élève créé ici (saisi dans « Donner un accès ») ; un élève existant garde le sien.
export async function accorderAcces({
  email,
  nom,
  tagId,
  tagNom,
  fin,
  origine,
  par,
}: {
  email: string;
  nom?: string;
  tagId: string;
  tagNom: string;
  fin: Date | null;
  origine: "ACHAT" | "MANUEL";
  par: string;
}): Promise<DonAcces> {
  return prisma.$transaction(async (tx): Promise<DonAcces> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acces:${email}:${tagId}`}))`;
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: { id: randomUUID(), email, name: nom || nomParDefaut(email) },
      select: { id: true },
    });
    const maintenant = new Date();
    const existants = await tx.acces.findMany({
      where: { userId: user.id, tagId, origine: { not: "AUTOMATISATION" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, fin: true, retireLe: true, abonnementStripeId: true, origine: true },
    });
    const journal = (type: string) => tx.activite.create({ data: { userId: user.id, type, details: { tag: tagNom, fin: fin?.toISOString() ?? null, par } } });
    const durePlus = (actuelle: Date | null) => actuelle !== null && (fin === null || fin > actuelle);
    // Accès manuel à passer en achat (abonnement payant coché), avec sa trace dans l'activité
    const versAchat = (a: (typeof existants)[number]) => origine === "ACHAT" && a.origine === "MANUEL" && !a.abonnementStripeId;
    const passerEnAchat = async (id: string) => {
      await tx.acces.update({ where: { id }, data: { origine: "ACHAT" } });
      await tx.activite.create({ data: { userId: user.id, type: "acces.abonnement", details: { tag: tagNom, origine: "ACHAT", avant: "MANUEL", par } } });
    };

    const actif = existants.find((a) => !a.retireLe && (!a.fin || a.fin > maintenant));
    if (actif) {
      const enAchat = versAchat(actif);
      if (enAchat) await passerEnAchat(actif.id);
      // Un abonnement Stripe décide seul de sa fin.
      if (actif.abonnementStripeId || !durePlus(actif.fin)) return { issue: enAchat ? "abonnement" : "deja", userId: user.id, evenements: [] };
      await tx.acces.update({ where: { id: actif.id }, data: { fin, finTraiteeLe: null } });
      await journal("acces.prolonge");
      return { issue: "prolonge", userId: user.id, evenements: [] };
    }
    // « Groupe d'accès donné », sans e-mail d'automatisation : l'invitation de « Donner un accès » suffit.
    const donne = (accesId: string) => evenementsAccesDonne(tx, [{ accesId, userId: user.id, tagId }], { origine: par, silencieux: true });

    const retire = existants.find((a) => a.retireLe && (!a.fin || a.fin > maintenant));
    if (retire) {
      if (versAchat(retire)) await passerEnAchat(retire.id);
      const nouvelleFin = retire.abonnementStripeId || !durePlus(retire.fin) ? retire.fin : fin;
      // Rouvert : sa prochaine fin redéclenchera les automatisations « accès terminé ».
      await tx.acces.update({ where: { id: retire.id }, data: { retireLe: null, motifRetrait: null, fin: nouvelleFin, finTraiteeLe: null } });
      await journal("acces.retabli");
      return { issue: "retabli", userId: user.id, evenements: await donne(retire.id) };
    }

    const cree = await tx.acces.create({ data: { userId: user.id, tagId, origine, reference: `manuel:${randomUUID()}`, fin }, select: { id: true } });
    await journal("acces.ouvert");
    return { issue: "cree", userId: user.id, evenements: await donne(cree.id) };
  });
}
