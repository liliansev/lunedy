import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { emailReponseReclamation } from "@/emails/reponse-reclamation";
import type { Prisma, StatutAmelioration, StatutReclamation } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoyerEmail } from "@/lib/email";
import { adresseDuSite, alerterAdmin, messageCourt } from "@/lib/offres";
import { guillemets } from "@/lib/typographie";
import {
  ameliorationSchema,
  ORIGINES_AMELIORATION,
  reclamationAdminSchema,
  reclamationEleveSchema,
  STATUTS_AMELIORATION,
  traiterReclamationSchema,
} from "@/lib/validations/qualiopi";

// Réclamations (indicateur 31 de Qualiopi) et registre d'amélioration continue (indicateur 32). Un stagiaire connecté
// dépose une réclamation depuis /reclamation ; l'équipe en note une pour un tiers (entreprise, financeur, formateur) et
// les traite depuis /admin/reclamations ; une action d'amélioration peut en naître (/admin/amelioration).

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Au plus 5 réclamations par stagiaire sur 24 heures glissantes : chacune envoie une alerte à l'adresse de contact, 10 au
// plus par jour pour tout l'organisme.
const ALERTES_RECLAMATION_PAR_JOUR = 10;
export const RECLAMATIONS_PAR_JOUR = 5;

export const ORIGINE_STAGIAIRE = "stagiaire";

// Réponse envoyée ou non au stagiaire avec le traitement (case « Envoyer la réponse par e-mail »)
export const traiterSchema = traiterReclamationSchema.extend({ envoyer: z.boolean().default(false) });
export type TraiterEntree = z.input<typeof traiterSchema>;

const idSchema = z.object({ id: z.string().min(1).max(40) });

// ---------- Lecture ----------

export const FILTRES_RECLAMATIONS = { ouvertes: "OUVERTE", "en-cours": "EN_COURS", traitees: "TRAITEE" } as const satisfies Record<string, StatutReclamation>;
export type FiltreReclamations = keyof typeof FILTRES_RECLAMATIONS;

export async function compteursReclamations() {
  const groupes = await prisma.reclamation.groupBy({ by: ["statut"], _count: { _all: true } });
  const n = (s: StatutReclamation) => groupes.find((g) => g.statut === s)?._count._all ?? 0;
  return { ouvertes: n("OUVERTE"), "en-cours": n("EN_COURS"), traitees: n("TRAITEE") } satisfies Record<FiltreReclamations, number>;
}

export async function reclamationsAdmin(filtre: FiltreReclamations) {
  return prisma.reclamation.findMany({
    where: { statut: FILTRES_RECLAMATIONS[filtre] },
    // Les plus anciennes d'abord tant qu'elles attendent ; traitées, les plus récentes d'abord
    orderBy: filtre === "traitees" ? { traiteeLe: "desc" } : { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      origine: true,
      nom: true,
      objet: true,
      statut: true,
      createdAt: true,
      traiteeLe: true,
      session: { select: { nom: true, formation: { select: { titre: true } } } },
      _count: { select: { ameliorations: true } },
    },
  });
}

export async function reclamationAdmin(id: string) {
  return prisma.reclamation.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      session: { select: { id: true, nom: true, formation: { select: { titre: true } } } },
      ameliorations: { orderBy: { createdAt: "asc" } },
    },
  });
}

export async function reclamationsEleve(userId: string) {
  return prisma.reclamation.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      objet: true,
      message: true,
      statut: true,
      reponse: true,
      createdAt: true,
      updatedAt: true,
      traiteeLe: true,
      session: { select: { nom: true, formation: { select: { titre: true } } } },
    },
  });
}

// Sessions auxquelles le stagiaire est inscrit (choix facultatif de son formulaire)
export async function sessionsEleve(userId: string) {
  const inscriptions = await prisma.inscription.findMany({
    where: { userId },
    orderBy: { session: { debut: "desc" } },
    select: { session: { select: { id: true, nom: true, formation: { select: { titre: true } } } } },
  });
  return inscriptions.map((i) => i.session);
}

// Toutes les sessions, pour une réclamation notée par l'équipe
export async function toutesLesSessions() {
  return prisma.sessionFormation.findMany({
    orderBy: { debut: "desc" },
    take: 300,
    select: { id: true, nom: true, formation: { select: { titre: true } } },
  });
}

// ---------- Création ----------

export async function creerReclamationEleve(utilisateur: { id: string; nom: string; email: string }, entree: unknown): Promise<Resultat<{ id: string }>> {
  const v = reclamationEleveSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Réclamation invalide." };
  const { sessionId, objet, message } = v.data;
  try {
    if (sessionId) {
      const inscrit = await prisma.inscription.count({ where: { userId: utilisateur.id, sessionId } });
      if (!inscrit) return { ok: false, erreur: "Cette session ne fait pas partie de vos inscriptions. Rechargez la page." };
    }
    // Compte et création sous un verrou par stagiaire : des envois simultanés ne dépassent pas la limite
    const cree = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reclamation:${utilisateur.id}`}))`;
      const recentes = await tx.reclamation.count({ where: { userId: utilisateur.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
      if (recentes >= RECLAMATIONS_PAR_JOUR) return null;
      const r = await tx.reclamation.create({
        data: {
          userId: utilisateur.id,
          sessionId: sessionId ?? null,
          origine: ORIGINE_STAGIAIRE,
          nom: utilisateur.nom,
          email: utilisateur.email,
          objet,
          message,
        },
        select: { id: true },
      });
      await tx.activite.create({ data: { userId: utilisateur.id, type: "reclamation.deposee", details: { reclamationId: r.id, objet } } });
      return r;
    });
    if (!cree)
      return { ok: false, erreur: `Vous avez déjà envoyé ${RECLAMATIONS_PAR_JOUR} réclamations aujourd’hui. Écrivez-nous directement si c’est urgent.` };
    return { ok: true, donnees: cree };
  } catch (erreur) {
    console.error(`[reclamations] réclamation de ${utilisateur.id} non enregistrée`, erreur);
    return { ok: false, erreur: "Votre réclamation n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

// Alerte à l'adresse de contact des réglages, une seule fois par réclamation (clé « reclamation/<id> », table
// AlerteEnvoyee). Ne lève jamais : appelée après la réponse.
export async function alerterNouvelleReclamation(id: string) {
  try {
    const r = await prisma.reclamation.findUnique({
      where: { id },
      select: {
        id: true,
        nom: true,
        email: true,
        objet: true,
        message: true,
        createdAt: true,
        session: { select: { nom: true, formation: { select: { titre: true } } } },
      },
    });
    if (!r) return;
    // Plafond des alertes de réclamation par jour UTC : au-delà, la réclamation reste dans /admin/reclamations sans e-mail,
    // pour garder le quota de Resend aux liens de connexion
    const debut = new Date();
    debut.setUTCHours(0, 0, 0, 0);
    const alertes = await prisma.alerteEnvoyee.count({ where: { cle: { startsWith: "reclamation/" }, envoyeeLe: { gte: debut } } });
    if (alertes >= ALERTES_RECLAMATION_PAR_JOUR) {
      console.warn(`[reclamations] ${alertes} alertes de réclamation aujourd’hui : la réclamation ${r.id} n’est pas signalée par e-mail`);
      return;
    }
    await alerterAdmin(
      `reclamation/${r.id}`,
      emailAlerteAdmin({
        sujet: `nouvelle réclamation de ${r.nom}`,
        resume: `${r.nom} a déposé une réclamation depuis son espace de formation : ${guillemets(r.objet)}.`,
        faits: [
          ["Stagiaire", r.email ? `${r.nom} (${r.email})` : r.nom],
          ["Session", r.session ? `${r.session.nom} (${r.session.formation.titre})` : null],
          ["Objet", r.objet],
          ["Message", r.message.length > 600 ? `${r.message.slice(0, 600)}…` : r.message],
        ],
        aFaire: "prenez-en connaissance, répondez au stagiaire et notez la suite donnée dans la réclamation (indicateur 31 de Qualiopi).",
        lien: { libelle: "Ouvrir la réclamation", url: adresseDuSite(`/admin/reclamations/${r.id}`) },
      }),
    );
  } catch (erreur) {
    console.error(`[reclamations] alerte de la réclamation ${id} non envoyée : ${messageCourt(erreur)}`, erreur);
  }
}

export async function creerReclamationAdmin(entree: unknown): Promise<Resultat<{ id: string }>> {
  const v = reclamationAdminSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Réclamation invalide." };
  const { sessionId, objet, message, origine, nom, email } = v.data;
  try {
    if (sessionId && !(await prisma.sessionFormation.count({ where: { id: sessionId } }))) {
      return { ok: false, erreur: "Cette session n’existe plus. Rechargez la page." };
    }
    // Un stagiaire connu par son adresse : la réclamation rejoint son compte (il la voit dans son espace)
    const compte = email && origine === ORIGINE_STAGIAIRE ? await prisma.user.findUnique({ where: { email }, select: { id: true } }) : null;
    const cree = await prisma.reclamation.create({
      data: { userId: compte?.id ?? null, sessionId: sessionId ?? null, origine, nom, email: email ?? null, objet, message },
      select: { id: true },
    });
    return { ok: true, donnees: cree };
  } catch (erreur) {
    console.error("[reclamations] réclamation de l’équipe non enregistrée", erreur);
    return { ok: false, erreur: "La réclamation n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

// ---------- Traitement ----------

export type BilanTraitement = { envoi: "envoye" | "non_demande" | "sans_adresse" | "echec"; statut: StatutReclamation };

// Réponse et statut. Passer TRAITEE pose `traiteeLe` (la date d'origine est gardée si elle l'était déjà) ; rouvrir
// l'efface. La réponse part par e-mail au stagiaire si demandé (clé d'idempotence liée au texte : un double clic n'envoie
// qu'un e-mail, une réponse modifiée en renvoie un).
export async function traiterReclamation(entree: unknown, admin: { nom: string; email: string }): Promise<Resultat<BilanTraitement>> {
  const v = traiterSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeurs invalides." };
  const { id, statut, reponse, envoyer } = v.data;
  if (envoyer && !reponse) return { ok: false, erreur: "Écrivez la réponse avant de l’envoyer." };
  const avant = await prisma.reclamation.findUnique({
    where: { id },
    select: { statut: true, traiteeLe: true, userId: true, email: true, nom: true, objet: true },
  });
  if (!avant) return { ok: false, erreur: "Cette réclamation n’existe plus. Rechargez la page." };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.reclamation.update({
        where: { id },
        data: { statut, reponse: reponse ?? null, traiteeLe: statut === "TRAITEE" ? (avant.traiteeLe ?? new Date()) : null },
      });
      if (avant.userId && statut !== avant.statut) {
        await tx.activite.create({ data: { userId: avant.userId, type: "reclamation.statut", details: { reclamationId: id, statut, par: admin.email } } });
      }
    });
  } catch (erreur) {
    console.error(`[reclamations] réclamation ${id} non mise à jour`, erreur);
    return { ok: false, erreur: "La réclamation n’a pas été mise à jour. Réessayez dans un instant." };
  }
  if (!envoyer || !reponse) return { ok: true, donnees: { envoi: "non_demande", statut } };
  const adresse = avant.email;
  if (!adresse || adresseSansEnvoi(adresse)) return { ok: true, donnees: { envoi: "sans_adresse", statut } };
  const message = emailReponseReclamation({
    prenom: avant.nom.split(" ")[0] || undefined,
    auteur: admin.nom.split(" ")[0] || undefined,
    objet: avant.objet,
    reponse,
    traitee: statut === "TRAITEE",
    url: avant.userId ? adresseDuSite("/reclamation") : undefined,
  });
  const empreinte = createHash("sha256").update(`${statut}\n${reponse}`).digest("hex").slice(0, 16);
  try {
    await envoyerEmail({ a: adresse, ...message, cleIdempotence: `reclamation-reponse/${id}/${empreinte}` });
    if (avant.userId)
      await prisma.activite.create({ data: { userId: avant.userId, type: "reclamation.reponse_envoyee", details: { reclamationId: id, par: admin.email } } });
    return { ok: true, donnees: { envoi: "envoye", statut } };
  } catch (erreur) {
    console.error(`[reclamations] réponse à la réclamation ${id} non envoyée`, erreur);
    return { ok: true, donnees: { envoi: "echec", statut } };
  }
}

// ---------- Amélioration continue ----------

export type FiltresAmelioration = { statut: StatutAmelioration | null; origine: (typeof ORIGINES_AMELIORATION)[number] | null };

export function lireFiltresAmelioration(statut: string | undefined, origine: string | undefined): FiltresAmelioration {
  const s = STATUTS_AMELIORATION.find((x) => x.toLowerCase().replace("_", "-") === statut) ?? null;
  const o = ORIGINES_AMELIORATION.find((x) => x === origine) ?? null;
  return { statut: s, origine: o };
}

export async function ameliorationsAdmin(f: FiltresAmelioration) {
  const where: Prisma.ActionAmeliorationWhereInput = { ...(f.origine ? { origine: f.origine } : {}) };
  const [actions, groupes] = await Promise.all([
    prisma.actionAmelioration.findMany({
      where: { ...where, ...(f.statut ? { statut: f.statut } : {}) },
      // À faire et en cours d'abord, par échéance (sans échéance à la fin) ; faites, les plus récentes d'abord
      orderBy: [{ statut: "asc" }, { echeance: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 300,
      include: { reclamation: { select: { id: true, objet: true } } },
    }),
    prisma.actionAmelioration.groupBy({ by: ["statut"], where, _count: { _all: true } }),
  ]);
  const n = (s: StatutAmelioration) => groupes.find((g) => g.statut === s)?._count._all ?? 0;
  return { actions, compteurs: { A_FAIRE: n("A_FAIRE"), EN_COURS: n("EN_COURS"), FAITE: n("FAITE") } };
}

// Création ou modification ; `realiseeLe` posé au passage à FAITE (gardé s'il l'était), effacé sinon.
export async function enregistrerAmelioration(entree: unknown): Promise<Resultat<{ id: string }>> {
  const v = ameliorationSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Action invalide." };
  const { id, origine, description, statut, echeance, reclamationId } = v.data;
  try {
    if (reclamationId && !(await prisma.reclamation.count({ where: { id: reclamationId } }))) {
      return { ok: false, erreur: "La réclamation liée n’existe plus. Rechargez la page." };
    }
    const donnees = { origine, description, statut, echeance: echeance ?? null, reclamationId: reclamationId ?? null };
    if (!id) {
      const cree = await prisma.actionAmelioration.create({ data: { ...donnees, realiseeLe: statut === "FAITE" ? new Date() : null }, select: { id: true } });
      return { ok: true, donnees: cree };
    }
    const avant = await prisma.actionAmelioration.findUnique({ where: { id }, select: { realiseeLe: true } });
    if (!avant) return { ok: false, erreur: "Cette action n’existe plus. Rechargez la page." };
    await prisma.actionAmelioration.update({ where: { id }, data: { ...donnees, realiseeLe: statut === "FAITE" ? (avant.realiseeLe ?? new Date()) : null } });
    return { ok: true, donnees: { id } };
  } catch (erreur) {
    console.error(`[amelioration] action ${id ?? "nouvelle"} non enregistrée`, erreur);
    return { ok: false, erreur: "L’action n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

export async function supprimerAmelioration(entree: unknown): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Action invalide." };
  try {
    const { count } = await prisma.actionAmelioration.deleteMany({ where: { id: v.data.id } });
    if (!count) return { ok: false, erreur: "Cette action n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[amelioration] action ${v.data.id} non supprimée`, erreur);
    return { ok: false, erreur: "L’action n’a pas été supprimée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}

// Réclamations proposées comme lien d'une action (les plus récentes)
export async function reclamationsPourLien() {
  return prisma.reclamation.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, objet: true, nom: true } });
}
