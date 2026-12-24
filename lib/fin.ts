import "server-only";
import { after } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { emailFin } from "@/emails/fin";
import { accesActif } from "@/lib/acces";
import { prisma } from "@/lib/db";
import { envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { leconsComptees } from "@/lib/lecons-comptees";
import { ACTIVITE_FIN, facultatifsParJour, FIN_ECART_ESSAIS_MS, FIN_ESSAIS, facultatifsDuJour } from "@/lib/quota-email";
import { urlApp } from "@/lib/organisme/contexte";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Messages de fin : l'e-mail réglé dans le constructeur (Markdown, {{prenom}}) part une fois par élève quand il termine
// un module, et une fois quand il termine la formation. Remplace les messages privés automatiques de Circle.
// - Déclenché seulement par une leçon qui passe à « terminée » (marquerTerminee) : un élève qui avait déjà tout fini
//   avant la mise en ligne ne reçoit rien, et rien n'est envoyé après coup.
// - Une ligne MessageFin par élève et par module ou formation (contraintes uniques), réservée juste après la
//   transaction qui termine la leçon (jamais dedans : un échec ici ne doit pas empêcher la leçon d'être terminée) ;
//   décocher puis recocher une leçon ne renvoie rien.
// - Envoi après la réponse (`after`), pour ne pas ralentir la leçon. `envoyeLe` est posé avant l'appel à Resend : la
//   ligne ne part jamais deux fois (même règle que les rappels des lives), et la clé d'idempotence `fin/<id>` couvre
//   le cas où Resend a envoyé sans que la réponse revienne.
// - Erreur temporaire de Resend (quota, débit, panne, réseau) ou quota du jour atteint : la ligne attend le tour suivant
//   (5 minutes, instrumentation.ts) sans perdre d'essai. Autre échec : un essai de plus, le suivant à `createdAt` + 5 min,
//   30 min, 2 h puis 12 h ; au 5e échec, l'envoi est abandonné et noté dans l'activité de l'élève (`fin.non_envoyee`).

const ACTIVITE_FIN_NON_ENVOYEE = "fin.non_envoyee";

// Délai avant chaque essai, compté depuis la réservation et indexé par le nombre d'échecs. Le premier essai suit la leçon
// (`after`) : le tour ne prend une ligne sans échec qu'au bout d'une minute, pour le lui laisser.
const DELAIS_ESSAIS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000, 12 * 3_600_000] as const;
const delaiEssai = (echecs: number) => DELAIS_ESSAIS_MS[Math.min(echecs, DELAIS_ESSAIS_MS.length - 1)]!;

const saisi = (texte: string | null | undefined) => texte?.trim() || null;
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);

// Leçons qui comptent dans le total d'un module, comme dans le programme (lib/formation.ts) : publiées, jalon exclu. Pour
// la formation : leconsComptees (modules optionnels exclus aussi).
const COMPTEES = { statut: "PUBLIEE", type: { not: "JALON" } } as const;

// Accès actif de l'élève à une formation publiée (les mêmes formations que l'accueil, lib/catalogue.ts).
const formationSuivie = (formationId: string, userId: string): Prisma.FormationWhereInput => ({
  id: formationId,
  statut: "PUBLIEE",
  tags: { some: { acces: { some: { userId, ...accesActif() } } } },
});

// Verrou de la réservation, par élève et par formation : deux modules finis en même temps (deux onglets) passent l'un
// après l'autre, et le second voit le premier : le message de la formation n'est pas oublié.
export const cleVerrouFin = (userId: string, formationId: string) => `fin:${userId}:${formationId}`;

// Après la transaction de marquerTerminee (lib/progression.ts), quand la leçon a terminé son module : si le module (et
// peut-être la formation) a un message de fin, réserve son envoi. Rend les lignes réservées. Lève en cas d'erreur de
// base : l'appelant journalise, la leçon reste terminée.
export async function reserverMessagesFin(userId: string, moduleId: string): Promise<string[]> {
  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    select: { formationId: true, messageFin: true, formation: { select: { messageFin: true } } },
  });
  if (!mod) return [];
  const pourModule = saisi(mod.messageFin) !== null;
  const pourFormation = saisi(mod.formation.messageFin) !== null;
  if (!pourModule && !pourFormation) return [];

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cleVerrouFin(userId, mod.formationId)}))`;
    const total = await tx.lecon.count({ where: { moduleId, ...COMPTEES } });
    const restantes = await tx.lecon.count({ where: { moduleId, ...COMPTEES, progressions: { none: { userId, statut: "TERMINEE" } } } });
    if (!total || restantes) return [];
    if (!(await tx.formation.count({ where: formationSuivie(mod.formationId, userId) }))) return [];

    const lignes: Prisma.MessageFinCreateManyInput[] = [];
    if (pourModule) lignes.push({ userId, moduleId });
    if (pourFormation) {
      const ailleurs = await tx.lecon.count({
        where: { ...leconsComptees({ formationId: mod.formationId }), progressions: { none: { userId, statut: "TERMINEE" } } },
      });
      if (!ailleurs) lignes.push({ userId, formationId: mod.formationId });
    }
    if (!lignes.length) return [];
    // Déjà réservée (module refini après un décochage, second onglet) : la contrainte unique l'écarte sans erreur.
    const reservees = await tx.messageFin.createManyAndReturn({ data: lignes, skipDuplicates: true, select: { id: true } });
    return reservees.map((r) => r.id);
  });
}

// Après la réponse de la requête qui a terminé la leçon. Hors requête (script, tâche de fond), l'envoi part tout de
// suite, sans attendre.
export function envoyerApresLaReponse(ids: string[]) {
  if (!ids.length) return;
  const envoyer = async () => {
    for (const id of ids) {
      if ((await envoyerMessageFin(id)) === "attente") return;
    }
  };
  const lancer = () => envoyer().catch((erreur) => console.error(`[fin] envoi en échec (lignes ${ids.join(", ")})`, erreur));
  try {
    after(lancer);
  } catch (raison) {
    console.info(`[fin] after() indisponible (${raison instanceof Error ? raison.message : String(raison)}) : envoi immédiat des lignes ${ids.join(", ")}`);
    lancer();
  }
}

// « attente » : quota ou erreur temporaire, le tour s'arrête là ; « reporte » : cette ligne seulement attend (formation
// repassée en brouillon) ; « supprimee » : rien n'était plus promis.
type Issue = "envoye" | "attente" | "reporte" | "supprimee" | "echec" | "abandonne" | "rien";

const suiteDeLaFormation = (slug: string) => ({ libelle: "Voir la formation", url: new URL(`/formations/${slug}`, urlApp()).toString() });

// Module terminé : la première leçon publiée du module suivant qui en a, sinon la page de la formation.
async function suiteDuModule(mod: { formationId: string; position: number; createdAt: Date }, slug: string) {
  const suivant = await prisma.module.findFirst({
    where: {
      formationId: mod.formationId,
      OR: [{ position: { gt: mod.position } }, { position: mod.position, createdAt: { gt: mod.createdAt } }],
      lecons: { some: { statut: "PUBLIEE" } },
    },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { lecons: { where: { statut: "PUBLIEE" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], take: 1, select: { slug: true } } },
  });
  const lecon = suivant?.lecons[0];
  if (!lecon) return suiteDeLaFormation(slug);
  return { libelle: "Passer au module suivant", url: new URL(`/formations/${slug}/${lecon.slug}`, urlApp()).toString() };
}

// E-mails facultatifs du jour, messages de fin réservés mais pas encore journalisés compris. facultatifsDuJour() ne
// compte que les messages partis (Activite, écrite après l'envoi) : sans ceux en cours, une rafale d'envois parallèles
// (30 élèves qui finissent en même temps, chacun dans son `after`) passerait tout entière sous le plafond.
async function facultatifsAvecEnvoisEnCours() {
  const debut = new Date();
  debut.setUTCHours(0, 0, 0, 0);
  const [facultatifs, reservees, journalisees] = await Promise.all([
    facultatifsDuJour(),
    prisma.messageFin.count({ where: { envoyeLe: { gte: debut } } }),
    prisma.activite.count({ where: { type: { in: Object.values(ACTIVITE_FIN) }, createdAt: { gte: debut } } }),
  ]);
  return facultatifs + Math.max(0, reservees - journalisees);
}

type Ligne = { id: string; userId: string; portee: "module" | "formation"; titre: string; moduleId: string | null; formationId: string };

// Après un envoi en échec : l'erreur d'origine d'abord, puis la ligne remise en attente (sa propre erreur à part).
async function apresEchec(ligne: Ligne, erreur: unknown): Promise<Issue> {
  const temporaire = erreur instanceof ErreurEnvoi && erreur.temporaire;
  const code = erreur instanceof ErreurEnvoi ? erreur.code : "inconnu";
  console.error(`[fin] e-mail non envoyé (ligne ${ligne.id}, élève ${ligne.userId}, ${ligne.portee} ${ligne.moduleId ?? ligne.formationId})`, erreur);
  try {
    if (temporaire) {
      await prisma.messageFin.update({ where: { id: ligne.id }, data: { envoyeLe: null } });
      console.warn(`[fin] ligne ${ligne.id} : erreur temporaire de Resend (${code}), remise au tour suivant sans compter d'essai.`);
      return "attente";
    }
    const { echecs, createdAt } = await prisma.messageFin.update({
      where: { id: ligne.id },
      data: { envoyeLe: null, echecs: { increment: 1 } },
      select: { echecs: true, createdAt: true },
    });
    if (echecs < FIN_ESSAIS) {
      const prochain = new Date(createdAt.getTime() + delaiEssai(echecs));
      console.warn(`[fin] ligne ${ligne.id} : essai ${echecs} sur ${FIN_ESSAIS} en échec (${code}), prochain essai après ${prochain.toISOString()}.`);
      return "echec";
    }
    console.error(`[fin] ligne ${ligne.id} abandonnée après ${FIN_ESSAIS} essais (${code}) : l'élève ${ligne.userId} ne recevra pas ce message.`);
    await prisma.activite
      .create({
        data: {
          userId: ligne.userId,
          type: ACTIVITE_FIN_NON_ENVOYEE,
          details: { messageFinId: ligne.id, portee: ligne.portee, titre: ligne.titre, moduleId: ligne.moduleId, formationId: ligne.formationId, erreur: code },
        },
      })
      .catch((e) => console.error(`[fin] abandon de la ligne ${ligne.id} non journalisé`, e));
    return "abandonne";
  } catch (miseAJour) {
    // P2025 : la ligne a disparu entre-temps (compte supprimé par l'élève, module ou formation supprimé).
    if (codePrisma(miseAJour) === "P2025") {
      console.warn(`[fin] ligne ${ligne.id} disparue avant d'être remise en attente (compte, module ou formation supprimé).`);
      return "rien";
    }
    console.error(`[fin] ligne ${ligne.id} : échec non enregistré, elle reste réservée et ne repartira pas seule`, miseAJour);
    return "echec";
  }
}

// Envoie une ligne réservée. `envoyeLe` est posé avant l'appel à Resend : l'envoi qui suit la leçon et le tour ne
// partent jamais tous les deux.
export async function envoyerMessageFin(id: string, maintenant = new Date()): Promise<Issue> {
  const ligne = await prisma.messageFin.findUnique({
    where: { id },
    select: {
      envoyeLe: true,
      echecs: true,
      user: { select: { id: true, name: true, email: true } },
      module: {
        select: {
          id: true,
          titre: true,
          messageFin: true,
          position: true,
          createdAt: true,
          formationId: true,
          formation: { select: { slug: true, statut: true } },
        },
      },
      formation: { select: { id: true, titre: true, slug: true, messageFin: true, statut: true } },
    },
  });
  if (!ligne || ligne.envoyeLe || ligne.echecs >= FIN_ESSAIS) return "rien";
  const { user, module: mod, formation } = ligne;
  const formationId = mod?.formationId ?? formation?.id;
  const portee = mod ? "module" : "formation";
  const supprimer = async (raison: string) => {
    const { count } = await prisma.messageFin.deleteMany({ where: { id, envoyeLe: null } });
    if (count) console.info(`[fin] ligne ${id} supprimée (élève ${user.id}, ${portee} ${mod?.id ?? formationId}) : ${raison}.`);
    return "supprimee" as const;
  };
  if (!formationId) return supprimer("ni module ni formation");
  const message = saisi(mod ? mod.messageFin : formation?.messageFin);
  if (!message) return supprimer("message de fin vidé depuis la réservation");
  // Formation repassée en brouillon : rien n'est retiré à l'élève, la ligne attend qu'elle soit republiée (le tour ne
  // la reprend pas d'ici là).
  if ((mod ? mod.formation.statut : formation?.statut) !== "PUBLIEE") {
    console.info(`[fin] ligne ${id} en attente : formation ${formationId} en brouillon.`);
    return "reporte";
  }
  if (!(await prisma.formation.count({ where: formationSuivie(formationId, user.id) }))) return supprimer("l'élève n'a plus accès à la formation");

  // Quota du jour : les liens de connexion et les rappels déjà promis passent avant. La ligne attend, sans perdre d'essai.
  if ((await facultatifsDuJour()) >= facultatifsParJour()) {
    console.warn(`[fin] ${facultatifsParJour()} e-mails facultatifs atteints aujourd'hui : message de fin ${id} remis au tour suivant.`);
    return "attente";
  }
  const { count } = await prisma.messageFin.updateMany({ where: { id, envoyeLe: null, echecs: { lt: FIN_ESSAIS } }, data: { envoyeLe: maintenant } });
  if (!count) return "rien";
  // Second regard une fois réservée, envois en cours compris (celui-ci aussi) : au-delà du plafond, la réservation est
  // rendue. Deux envois simultanés à la limite se retirent tous les deux ; le tour suivant en envoie un.
  const total = await facultatifsAvecEnvoisEnCours();
  if (total > facultatifsParJour()) {
    await prisma.messageFin.updateMany({ where: { id, envoyeLe: maintenant }, data: { envoyeLe: null } });
    console.warn(`[fin] plafond des e-mails facultatifs atteint avec les envois en cours (${total}) : message de fin ${id} remis au tour suivant.`);
    return "attente";
  }

  const infos: Ligne = { id, userId: user.id, portee, titre: mod ? mod.titre : formation!.titre, moduleId: mod?.id ?? null, formationId };
  try {
    const email = emailFin({
      portee,
      titre: infos.titre,
      message,
      prenom: user.name.trim().split(/\s+/)[0] || undefined,
      suite: mod ? await suiteDuModule(mod, mod.formation.slug) : suiteDeLaFormation(formation!.slug),
    });
    await envoyerEmail({ a: user.email, ...email, cleIdempotence: `fin/${id}` });
  } catch (erreur) {
    // Clé déjà utilisée avec un autre contenu : Resend ne garde que les envois réussis, l'e-mail est donc parti lors d'un
    // essai précédent (réponse perdue) ; le contenu a changé depuis (réglages, module suivant publié).
    if (!(erreur instanceof ErreurEnvoi && erreur.code === "invalid_idempotent_request")) return apresEchec(infos, erreur);
    console.warn(`[fin] ligne ${id} : déjà envoyée lors d'un essai précédent (clé d'idempotence fin/${id}), notée envoyée.`);
  }
  // Journalisé pour l'activité de l'élève et le compte du quota ; un échec ici ne doit pas faire repartir l'e-mail.
  await prisma.activite
    .create({
      data: mod
        ? { userId: user.id, type: ACTIVITE_FIN.module, details: { moduleId: mod.id, formationId } }
        : { userId: user.id, type: ACTIVITE_FIN.formation, details: { formationId } },
    })
    .catch((erreur) => console.error(`[fin] message de fin ${id} non journalisé (élève ${user.id})`, erreur));
  return "envoye";
}

// Tour : lignes réservées pas encore parties (échec, quota atteint, serveur redémarré avant l'envoi) dont le délai est
// passé, les plus anciennes d'abord. Une ligne d'une formation en brouillon n'est pas reprise.
export async function envoyerMessagesFinDus(maintenant = new Date()) {
  const t = maintenant.getTime();
  const dues = await prisma.messageFin.findMany({
    where: {
      envoyeLe: null,
      OR: Array.from({ length: FIN_ESSAIS }, (_, echecs) => ({ echecs, createdAt: { lte: new Date(t - delaiEssai(echecs)) } })),
      AND: [{ OR: [{ module: { formation: { statut: "PUBLIEE" } } }, { formation: { statut: "PUBLIEE" } }] }],
    },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true },
  });
  for (const { id } of dues) {
    if ((await envoyerMessageFin(id, maintenant)) === "attente") return;
  }
}

const globale = globalThis as unknown as { tourMessagesFin?: ReturnType<typeof setInterval> };

export function demarrerMessagesFin() {
  if (globale.tourMessagesFin) return;
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("fin", envoyerMessagesFinDus);
    } finally {
      enCours = false;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[fin] tour en échec", erreur));
  globale.tourMessagesFin = setInterval(lancer, FIN_ECART_ESSAIS_MS);
  globale.tourMessagesFin.unref();
  lancer();
}
