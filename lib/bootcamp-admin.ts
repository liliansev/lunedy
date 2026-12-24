import "server-only";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { OrigineAcces, SourcePresence, StatutSujet } from "@/generated/prisma/enums";
import { emailSujetProjet } from "@/emails/sujet-projet";
import { accesActif } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettrePresenceLive } from "@/lib/declencheurs-automatisations";
import { envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { dateParis } from "@/lib/heure-paris";
import { FINE } from "@/lib/typographie";
import { type DecisionSujetEntree, HEURE_LIMITE_PAR_DEFAUT, type PresenceEntree, type ReglagesBootcampEntree } from "@/lib/validations/bootcamp";
import { urlApp } from "@/lib/organisme/contexte";

// Les élèves d'un groupe : ni comptes d'aperçu ni administrateurs (même règle que lib/tags.ts, listeTagsAdmin).
const ELEVE = { role: "ELEVE", ...SANS_APERCU } satisfies Prisma.UserWhereInput;

// Espace d'un groupe d'accès (modèle `Tag`, nom historique) dans l'administration (/admin/groupes/<id>) : ce que le tag ouvre (formations, lives, exercices à
// corriger), ses participants et, pour un bootcamp, la présence aux lives, les sujets de projet et les thèmes proposés.
// Les réglages vivent sur le tag (Tag.suiviPresence, Tag.themesLives, Tag.sujetProjet) ; l'espace du participant
// (/espaces/<clé>) les lit de son côté.
// - Participants : les élèves qui ont un accès actif au tag, comme les inscrits d'une offre (un élève qui a le tag deux
//   fois occupe deux places, sur une seule ligne).
// - Grille de présence et sujets : les participants, plus les anciens (accès terminé ou retiré) qui ont déjà une
//   présence ou un sujet, pour que l'historique d'un bootcamp fini ne disparaisse pas avec les accès.
// - Présence : une ligne PresenceLive = présent (clic sur « Rejoindre » ou case cochée ici), pas de ligne = absent.
// - Les comptes d'aperçu des admins (« Afficher en tant que membre », lib/apercu.ts) n'y figurent jamais : ni
//   participant, ni présence, ni sujet, ni thème, ni exercice à corriger.

export class ErreurBootcamp extends Error {}

const TAG_INTROUVABLE = "Ce groupe d’accès n’existe plus. Rechargez la page.";
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);

// Espace du participant, côté élève : une page par tag, ouverte à tout élève qui a un accès actif à ce tag.
export const adresseEspace = (cle: string) => `/espaces/${encodeURIComponent(cle)}`;

// Après une écriture : la page d'administration du groupe d'accès, la liste des groupes, l'espace du participant et l'accueil de
// l'élève, qui montrent les réglages, la présence ou les sujets. À appeler depuis une action serveur.
export function invaliderEspaceTag(tag: { id: string; cle: string }) {
  for (const chemin of [`/admin/groupes/${tag.id}`, "/admin/groupes", adresseEspace(tag.cle), "/"]) revalidatePath(chemin);
}

export type Personne = { id: string; nom: string; email: string };

export type ParticipantTag = Personne & {
  // Le plus ancien accès actif au tag
  inscritLe: Date;
  origines: OrigineAcces[];
  // Accès actifs au tag (acheté puis donné : deux places)
  places: number;
};

// Une ligne de la grille de présence ou des sujets : `actif` faux pour un ancien participant (accès terminé ou retiré).
export type LigneParticipant = Personne & { actif: boolean };

export type LiveTag = {
  id: string;
  titre: string;
  debut: Date;
  fin: Date;
  // Participants (lignes de la grille) notés présents
  presents: number;
  themes: number;
  themesATraiter: number;
};

export type CasePresence = { evenementId: string; userId: string; source: SourcePresence; notee: Date };

export type SujetLigne = {
  participant: LigneParticipant;
  sujet: {
    id: string;
    texte: string;
    statut: StatutSujet;
    commentaire: string | null;
    traiteLe: Date | null;
    deposeLe: Date;
    modifieLe: Date;
    // updatedAt en ISO : renvoyé avec la décision, refusée si le sujet a changé depuis l'affichage
    version: string;
  } | null;
};

export type ThemeAdmin = { id: string; texte: string; auteur: { id: string; nom: string } | null; proposeLe: Date; traiteLe: Date | null };
export type ThemesDuLive = { live: { id: string; titre: string; debut: Date; fin: Date }; passe: boolean; themes: ThemeAdmin[] };

// Nom du tag pour le titre de l'onglet ; null pour un tag inconnu.
export async function nomTag(tagId: string) {
  const tag = await prisma.tag.findUnique({ where: { id: tagId }, select: { nom: true } });
  return tag?.nom ?? null;
}

// Toute la page d'un groupe d'accès en une lecture (requêtes en parallèle) ; null pour un groupe inconnu (la page répond introuvable).
export async function espaceTag(tagId: string, maintenant = new Date()) {
  const tag = await prisma.tag.findUnique({
    where: { id: tagId },
    select: {
      id: true,
      cle: true,
      nom: true,
      couleur: true,
      // Accès aux lives (lib/public-lives.ts)
      lives: true,
      suiviPresence: true,
      themesLives: true,
      sujetProjet: true,
      consigneSujet: true,
      sujetAvant: true,
      formations: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, titre: true, statut: true, modules: { select: { lecons: { select: { type: true, statut: true } } } } },
      },
    },
  });
  if (!tag) return null;

  const actifs = accesActif(maintenant);
  const surLesLivesDuTag = { evenement: { tags: { some: { id: tagId } } } };
  const personne = { select: { id: true, name: true, email: true } } as const;
  const [acces, anciensAcces, evenements, depotsEnAttente, presences, sujets, themes] = await Promise.all([
    // Élèves seulement, comme la liste des groupes (lib/tags.ts, listeTagsAdmin) : un compte administrateur qui a le groupe
    // n'est pas compté (2026-11-13 : 265 ici contre 264 dans la liste).
    prisma.acces.findMany({ where: { tagId, ...actifs, user: ELEVE }, orderBy: { debut: "asc" }, select: { debut: true, origine: true, user: personne } }),
    // Accès terminés ou retirés : de quoi garder les anciens participants qui ont une présence (filtrés plus bas)
    prisma.acces.findMany({ where: { tagId, NOT: actifs, user: ELEVE }, orderBy: { debut: "asc" }, select: { user: personne } }),
    prisma.evenement.findMany({
      where: { tags: { some: { id: tagId } } },
      orderBy: { debut: "asc" },
      select: { id: true, titre: true, debut: true, fin: true },
    }),
    // Exercices rendus par les participants dans les formations du tag, pas encore corrigés (/admin/ateliers)
    prisma.depotAtelier.count({
      where: {
        statut: "DEPOSE",
        user: { ...SANS_APERCU, acces: { some: { tagId, ...actifs } } },
        lecon: { module: { formation: { tags: { some: { id: tagId } } } } },
      },
    }),
    prisma.presenceLive.findMany({ where: surLesLivesDuTag, select: { evenementId: true, userId: true, source: true, createdAt: true } }),
    prisma.sujetProjet.findMany({
      where: { tagId, user: SANS_APERCU },
      select: { id: true, texte: true, statut: true, commentaire: true, traiteLe: true, createdAt: true, updatedAt: true, user: personne },
    }),
    prisma.themeLive.findMany({
      // Auteur parti (compte supprimé) : le thème reste, sans auteur
      where: { ...surLesLivesDuTag, OR: [{ userId: null }, { user: SANS_APERCU }] },
      orderBy: { createdAt: "asc" },
      select: { id: true, evenementId: true, texte: true, traiteLe: true, createdAt: true, user: { select: { id: true, name: true } } },
    }),
  ]);

  // Un élève par ligne, même s'il a le tag deux fois ; le total des places compte chaque accès.
  const parEleve = new Map<string, ParticipantTag>();
  for (const a of acces) {
    const deja = parEleve.get(a.user.id);
    if (deja) {
      deja.places += 1;
      if (!deja.origines.includes(a.origine)) deja.origines.push(a.origine);
      continue;
    }
    parEleve.set(a.user.id, { id: a.user.id, nom: a.user.name, email: a.user.email, inscritLe: a.debut, origines: [a.origine], places: 1 });
  }
  const participants = [...parEleve.values()];
  const anciens = new Map<string, Personne>();
  for (const { user } of anciensAcces) if (!parEleve.has(user.id)) anciens.set(user.id, { id: user.id, nom: user.name, email: user.email });

  const ligne = (p: Personne, actif: boolean): LigneParticipant => ({ id: p.id, nom: p.nom, email: p.email, actif });

  // Présence : seuls les lives commencés se notent ; lignes = participants, puis anciens déjà notés présents.
  const commences = evenements.filter((e) => e.debut <= maintenant);
  const idsCommences = new Set(commences.map((e) => e.id));
  const presentsAnciens = new Set(presences.filter((p) => idsCommences.has(p.evenementId) && anciens.has(p.userId)).map((p) => p.userId));
  const lignesPresence = [
    ...participants.map((p) => ligne(p, true)),
    ...[...anciens.values()].filter((p) => presentsAnciens.has(p.id)).map((p) => ligne(p, false)),
  ];
  const idsLignes = new Set(lignesPresence.map((l) => l.id));
  // Un live partagé avec un autre tag (le Lab) : la présence des autres élèves ne regarde pas ce tag.
  const cases: CasePresence[] = presences
    .filter((p) => idsLignes.has(p.userId) && idsCommences.has(p.evenementId))
    .map(({ createdAt, ...p }) => ({ ...p, notee: createdAt }));

  const themesParLive = new Map<string, typeof themes>();
  for (const t of themes) themesParLive.set(t.evenementId, [...(themesParLive.get(t.evenementId) ?? []), t]);

  const lives: LiveTag[] = evenements.map((e) => {
    const sesThemes = themesParLive.get(e.id) ?? [];
    return {
      ...e,
      presents: cases.filter((c) => c.evenementId === e.id).length,
      themes: sesThemes.length,
      themesATraiter: sesThemes.filter((t) => !t.traiteLe).length,
    };
  });

  // Sujets : un participant par ligne (déposé ou non), puis les sujets d'anciens participants.
  const sujetDe = new Map(sujets.map((s) => [s.user.id, s]));
  const versSujet = (s: (typeof sujets)[number]): SujetLigne["sujet"] => ({
    id: s.id,
    texte: s.texte,
    statut: s.statut,
    commentaire: s.commentaire,
    traiteLe: s.traiteLe,
    deposeLe: s.createdAt,
    modifieLe: s.updatedAt,
    version: s.updatedAt.toISOString(),
  });
  const lignesSujets: SujetLigne[] = [
    ...participants.map((p) => {
      const s = sujetDe.get(p.id);
      return { participant: ligne(p, true), sujet: s ? versSujet(s) : null };
    }),
    ...sujets
      .filter((s) => !parEleve.has(s.user.id))
      .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((s) => ({ participant: ligne({ id: s.user.id, nom: s.user.name, email: s.user.email }, false), sujet: versSujet(s) })),
  ];

  // Thèmes : par live à venir (en cours compris), tous ; puis les lives passés qui en ont, le plus récent d'abord.
  const versTheme = (t: (typeof themes)[number]): ThemeAdmin => ({
    id: t.id,
    texte: t.texte,
    auteur: t.user ? { id: t.user.id, nom: t.user.name } : null,
    proposeLe: t.createdAt,
    traiteLe: t.traiteLe,
  });
  const themesAVenir: ThemesDuLive[] = evenements
    .filter((e) => e.fin >= maintenant)
    .map((e) => ({ live: e, passe: false, themes: (themesParLive.get(e.id) ?? []).map(versTheme) }));
  const themesPasses: ThemesDuLive[] = evenements
    .filter((e) => e.fin < maintenant && themesParLive.has(e.id))
    .reverse()
    .map((e) => ({ live: e, passe: true, themes: (themesParLive.get(e.id) ?? []).map(versTheme) }));

  const { formations, ...reglages } = tag;
  return {
    ...reglages,
    // Le groupe donne l'accès aux lives (Tag.lives) ; `lives`, plus bas, sont les lives dont il est le public
    accesLives: reglages.lives,
    maintenant,
    participants,
    // Accès actifs (places) : un élève qui a le tag deux fois compte deux fois
    places: acces.length,
    formations: formations.map(({ modules, ...f }) => {
      const lecons = modules.flatMap((m) => m.lecons);
      return {
        ...f,
        lecons: lecons.length,
        publiees: lecons.filter((l) => l.statut === "PUBLIEE").length,
        // Exercices à rendre : les ateliers publiés
        exercices: lecons.filter((l) => l.type === "ATELIER" && l.statut === "PUBLIEE").length,
      };
    }),
    lives: {
      aVenir: lives.filter((l) => l.fin >= maintenant),
      // Le plus récent d'abord
      passes: lives.filter((l) => l.fin < maintenant).reverse(),
    },
    depotsEnAttente,
    presence: { lives: lives.filter((l) => idsCommences.has(l.id)), lignes: lignesPresence, cases },
    sujets: {
      lignes: lignesSujets,
      // Participants (accès actif) qui n'ont encore rien déposé : la liste copiée par « Copier les adresses »
      sansSujet: participants.filter((p) => !sujetDe.has(p.id)).map((p) => p.email),
    },
    themes: { aVenir: themesAVenir, passes: themesPasses, aTraiter: themes.filter((t) => !t.traiteLe).length },
  };
}

export type EspaceTag = NonNullable<Awaited<ReturnType<typeof espaceTag>>>;

// ——— Écritures

async function tagExistant(tagId: string) {
  const tag = await prisma.tag.findUnique({ where: { id: tagId }, select: { id: true, cle: true, nom: true } });
  if (!tag) throw new ErreurBootcamp(TAG_INTROUVABLE);
  return tag;
}

// Réglages du bootcamp. La consigne et la date limite restent enregistrées quand le sujet de projet est coupé : le
// rallumer les retrouve. Date limite en heure de Paris, 23 h 59 sans heure ; une date passée est permise (les
// participants voient alors que la date est dépassée). Les trois interrupteurs ne s'écrivent qu'à la bascule
// (`ecrireInterrupteurBootcamp`) : une page ouverte plus tôt ne les remet pas à leur ancienne valeur. Rend le tag (à invalider).
export async function ecrireReglagesBootcamp(tagId: string, r: ReglagesBootcampEntree) {
  const jour = r.sujetAvantJour.trim();
  try {
    return await prisma.tag.update({
      where: { id: tagId },
      data: {
        consigneSujet: r.consigneSujet.trim() || null,
        sujetAvant: jour ? dateParis(jour, r.sujetAvantHeure.trim() || HEURE_LIMITE_PAR_DEFAUT) : null,
      },
      select: { id: true, cle: true },
    });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") throw new ErreurBootcamp(TAG_INTROUVABLE);
    throw erreur;
  }
}

// Un interrupteur du bootcamp, enregistré à la bascule (page d'un groupe d'accès) : la consigne et la date limite
// restent celles enregistrées. Rend le tag (à invalider).
export type InterrupteurBootcamp = "suiviPresence" | "themesLives" | "sujetProjet" | "lives";
export async function ecrireInterrupteurBootcamp(tagId: string, interrupteur: InterrupteurBootcamp, actif: boolean) {
  try {
    return await prisma.tag.update({ where: { id: tagId }, data: { [interrupteur]: actif }, select: { id: true, cle: true } });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") throw new ErreurBootcamp(TAG_INTROUVABLE);
    throw erreur;
  }
}

// Coche (présence notée à la main) ou décoche (ligne supprimée) une case de la grille. Seulement pour un live du tag
// déjà commencé et un élève qui a (ou a eu) un accès au tag. Une présence déjà notée par « Rejoindre » garde son origine ;
// « Annuler » après un décochage (`retablir`) la rend avec son origine et sa date d'avant (jamais dans le futur).
// Un vrai changement (présence créée, ou supprimée) déclenche les automatisations « présent au live » ou « absent du
// live » (lib/declencheurs-automatisations.ts), écrites avec lui et appliquées après la réponse ; cocher une case déjà
// cochée (par « Rejoindre » dans un autre onglet) ou décocher une case vide ne déclenche rien.
// Rend la présence finale (null : absent) et le tag (à invalider).
export async function noterPresence({ tagId, evenementId, userId, present, retablir }: PresenceEntree) {
  const [tag, live, acces] = await Promise.all([
    tagExistant(tagId),
    prisma.evenement.findFirst({ where: { id: evenementId, tags: { some: { id: tagId } } }, select: { debut: true } }),
    prisma.acces.count({ where: { tagId, userId } }),
  ]);
  if (!live) throw new ErreurBootcamp(`Ce live n’existe plus ou n’est plus réservé à ce groupe d’accès. Rechargez la page.`);
  if (live.debut > new Date()) throw new ErreurBootcamp(`Ce live n’a pas encore commencé${FINE}: la présence se note à partir de son début.`);
  if (!acces) throw new ErreurBootcamp(`Cet élève n’a pas d’accès à ce groupe. Rechargez la page.`);

  if (!present) {
    const evenements = await prisma.$transaction(async (tx) => {
      const { count } = await tx.presenceLive.deleteMany({ where: { evenementId, userId } });
      return count ? emettrePresenceLive(tx, { type: "LIVE_ABSENT", userId, evenementId }) : [];
    });
    appliquerApresLaReponse(evenements, "lives");
    return { tag, source: null };
  }
  const source = retablir?.source ?? "ADMIN";
  const notee = retablir ? new Date(Math.min(Date.parse(retablir.notee), Date.now())) : undefined;
  const resultat = await prisma.$transaction(async (tx) => {
    // Sans erreur si la présence existe déjà (« Rejoindre » au même instant, autre onglet) : rien n'est écrit (count 0).
    const { count } = await tx.presenceLive.createMany({ data: [{ evenementId, userId, source, createdAt: notee }], skipDuplicates: true });
    if (count) return { source, evenements: await emettrePresenceLive(tx, { type: "LIVE_PRESENT", userId, evenementId }) };
    // Déjà présent : sa présence reste, avec son origine.
    const p = await tx.presenceLive.findUnique({ where: { evenementId_userId: { evenementId, userId } }, select: { source: true } });
    return { source: p?.source ?? null, evenements: [] };
  });
  appliquerApresLaReponse(resultat.evenements, "lives");
  return { tag, source: resultat.source };
}

// Valide le sujet ou demande de le revoir, puis prévient le participant par e-mail. La décision ne passe que sur la
// version lue à l'affichage (`version`, updatedAt) : un sujet modifié entre-temps, ou déjà décidé dans un autre onglet,
// est refusé, et aucun second e-mail ne part. L'e-mail part après l'enregistrement : un échec d'envoi ne défait pas la
// décision (le participant la voit dans son espace), il est rendu à l'admin. Clé d'idempotence Resend par décision
// (`sujet/<id>/<date de la décision>`) : un nouvel essai de la même décision ne repart pas.
// Pas compté dans les e-mails facultatifs du jour (lib/quota-email.ts) : comme le retour d'atelier, c'est la réponse
// attendue à un dépôt, envoyée à une personne par un geste de l'admin.
export async function deciderSujet(
  { sujetId, version, decision }: { sujetId: string; version: string; decision: DecisionSujetEntree },
  admin: { email: string; nom: string },
) {
  const sujet = await prisma.sujetProjet.findUnique({
    where: { id: sujetId },
    select: { id: true, texte: true, tag: { select: { id: true, cle: true, nom: true } }, user: { select: { id: true, name: true, email: true } } },
  });
  if (!sujet) throw new ErreurBootcamp("Ce sujet n’existe plus (participant parti ou compte supprimé). Rechargez la page.");

  const traiteLe = new Date();
  const commentaire = decision.commentaire.trim() || null;
  const ecrit = await prisma.$transaction(async (tx) => {
    const { count } = await tx.sujetProjet.updateMany({
      where: { id: sujetId, updatedAt: new Date(version) },
      data: { statut: decision.decision, commentaire, traiteLe },
    });
    if (!count) return false;
    await tx.activite.create({
      data: {
        userId: sujet.user.id,
        type: decision.decision === "VALIDE" ? "sujet.valide" : "sujet.a_revoir",
        details: { tag: sujet.tag.nom, tagId: sujet.tag.id, sujetId, par: admin.email },
      },
    });
    return true;
  });
  if (!ecrit) {
    throw new ErreurBootcamp(
      `Ce sujet a changé depuis l’affichage de la page (le participant l’a modifié, ou une décision vient d’être prise). Il est rechargé ici${FINE}: relisez-le avant de décider.`,
    );
  }

  const url = new URL(adresseEspace(sujet.tag.cle), urlApp()).toString();
  const message = emailSujetProjet({
    prenom: sujet.user.name.split(" ")[0] || undefined,
    auteur: admin.nom.split(" ")[0] || undefined,
    espace: sujet.tag.nom,
    decision: decision.decision,
    sujet: sujet.texte,
    commentaire: commentaire ?? undefined,
    url,
  });
  let erreurEnvoi: string | null = null;
  try {
    await envoyerEmail({ a: sujet.user.email, ...message, cleIdempotence: `sujet/${sujet.id}/${traiteLe.getTime()}` });
  } catch (erreur) {
    console.error(`[bootcamp] e-mail de décision non envoyé (sujet ${sujet.id}, ${sujet.user.email})`, erreur);
    erreurEnvoi = erreur instanceof ErreurEnvoi ? erreur.detail : "erreur inattendue, détail dans le journal du serveur";
  }
  return { tag: sujet.tag, participant: { nom: sujet.user.name, email: sujet.user.email }, erreurEnvoi };
}

// « Marquer traité » ou « Rouvrir » un thème proposé. Rend le tag du live (à invalider) ; un live partagé par plusieurs
// tags les rend tous.
export async function marquerTheme(themeId: string, traite: boolean) {
  try {
    const theme = await prisma.themeLive.update({
      where: { id: themeId },
      data: { traiteLe: traite ? new Date() : null },
      select: { evenement: { select: { tags: { select: { id: true, cle: true } } } } },
    });
    return theme.evenement.tags;
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") throw new ErreurBootcamp("Ce thème n’existe plus (live supprimé). Rechargez la page.");
    throw erreur;
  }
}
