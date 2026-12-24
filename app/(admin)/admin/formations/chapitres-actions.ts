"use server";

import { prisma } from "@/lib/db";
import { utilisateurCourant } from "@/lib/session";
import { moment } from "@/lib/temps";
import { chapitresVimeo } from "@/lib/vimeo";
import { chapitresDe, enregistrerChapitresSchema, lireChapitresSchema, MAX_CHAPITRES, type Chapitre } from "@/lib/validations/chapitres";
import { guillemets } from "@/lib/typographie";
import { memeVersion, MODIFIEE_AILLEURS } from "@/lib/version-contenu";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const INTROUVABLE = { ok: false as const, erreur: "Cette leçon n’existe plus. Rechargez la page." };
const PAS_VIDEO = { ok: false as const, erreur: "Cette leçon n’est pas une vidéo. Rechargez la page." };

async function estAdmin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN";
}

// Chapitres d'une leçon vidéo (Lecon.donnees) : la liste complète, enregistrée seule par l'éditeur du constructeur.
// Un chapitre qui commence après la fin de la vidéo est refusé (vidéo remplacée par une plus courte, faute de frappe).
// `version` : les données d'où part l'éditeur ; si la base a changé entre-temps (autre onglet), rien n'est écrasé.
export async function enregistrerChapitres(entree: { id: string; chapitres: Chapitre[]; version?: unknown }): Promise<Resultat<{ version: unknown }>> {
  const v = enregistrerChapitresSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Chapitres invalides." };
  if (!(await estAdmin())) return REFUS;
  const { id, chapitres } = v.data;
  const lecon = await prisma.lecon.findUnique({ where: { id }, select: { type: true, dureeSecondes: true } });
  if (!lecon) return INTROUVABLE;
  if (lecon.type !== "VIDEO") return PAS_VIDEO;
  const apres = lecon.dureeSecondes ? chapitres.find((c) => c.debut >= lecon.dureeSecondes!) : undefined;
  if (apres && lecon.dureeSecondes) {
    return { ok: false, erreur: `${guillemets(apres.titre)} commence à ${moment(apres.debut)}, après la fin de la vidéo (${moment(lecon.dureeSecondes)}).` };
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`lecon:${id}`}))`;
    const actuelle = await tx.lecon.findUnique({ where: { id }, select: { donnees: true } });
    if (!actuelle) return INTROUVABLE;
    if (!memeVersion(actuelle.donnees, entree.version)) return { ok: false as const, erreur: MODIFIEE_AILLEURS, conflit: true as const };
    const ecrit = await tx.lecon.update({ where: { id }, data: { donnees: { chapitres } }, select: { donnees: true } });
    return { ok: true as const, donnees: { version: ecrit.donnees as unknown } };
  });
}

// Chapitres enregistrés et version des données d'où l'éditeur part (contrôle de version), quand la page ne les lui passe
// pas : éditeur de la leçon, feuille de chapitrage du constructeur (relus à chaque ouverture).
export async function lireChapitres(entree: { id: string }): Promise<Resultat<{ chapitres: Chapitre[]; version: unknown }>> {
  const v = lireChapitresSchema.safeParse(entree);
  if (!v.success) return INTROUVABLE;
  if (!(await estAdmin())) return REFUS;
  const lecon = await prisma.lecon.findUnique({ where: { id: v.data.id }, select: { type: true, donnees: true } });
  if (!lecon) return INTROUVABLE;
  if (lecon.type !== "VIDEO") return PAS_VIDEO;
  return { ok: true, donnees: { chapitres: chapitresDe(lecon.donnees), version: lecon.donnees as unknown } };
}

// « Reprendre de Vimeo » : les chapitres réglés sur la vidéo Vimeo de la leçon, sans rien écrire (l'éditeur les pose
// dans sa liste, puis les enregistre comme une saisie, avec « Annuler »). Le premier passe à 0:00 si Vimeo le met plus
// loin : la plateforme exige un premier chapitre au début. Les chapitres d'après la fin de la vidéo sont laissés.
export async function reprendreChapitresVimeo(entree: { id: string }): Promise<Resultat<Chapitre[]>> {
  const v = lireChapitresSchema.safeParse(entree);
  if (!v.success) return INTROUVABLE;
  if (!(await estAdmin())) return REFUS;
  const lecon = await prisma.lecon.findUnique({ where: { id: v.data.id }, select: { type: true, vimeoId: true, dureeSecondes: true } });
  if (!lecon) return INTROUVABLE;
  if (lecon.type !== "VIDEO") return PAS_VIDEO;
  if (!lecon.vimeoId) return { ok: false, erreur: "Cette leçon n’a pas encore de vidéo Vimeo." };
  const lu = await chapitresVimeo(lecon.vimeoId);
  if (!lu.ok) return { ok: false, erreur: lu.erreur };
  const chapitres = lu.chapitres.filter((c) => !lecon.dureeSecondes || c.debut < lecon.dureeSecondes).slice(0, MAX_CHAPITRES);
  if (!chapitres.length) return { ok: false, erreur: "Cette vidéo n’a pas de chapitres sur Vimeo." };
  chapitres[0] = { ...chapitres[0]!, debut: 0 };
  return { ok: true, donnees: chapitres };
}
