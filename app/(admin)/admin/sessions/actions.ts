"use server";

import type { z } from "zod";
import {
  absencesSchema,
  chercherComptesSchema,
  convoquerSchema,
  demandeSignatureSchema,
  idSchema,
  inscrireSchema,
  lienCreneauSchema,
  relancerSchema,
  signerFormateurSchema,
} from "@/components/admin/qualiopi/sessions/schemas";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { noterAbsences } from "@/lib/qualiopi/emargement";
import { lienCreneau } from "@/lib/qualiopi/lien-emargement";
import type { ResultatAbsences } from "@/components/admin/qualiopi/sessions/fenetre-absences";
import type { ResultatLien } from "@/components/admin/qualiopi/sessions/fenetre-qr";
import { origineRequete } from "@/lib/origine-requete";
import * as sessions from "@/lib/qualiopi/sessions";
import { convoquer } from "@/lib/qualiopi/convocation";
import { annulerSignature, contresigner, demanderSignature, relancerSignature } from "@/lib/qualiopi/signature-convention";
import { relancer } from "@/lib/qualiopi/suivi";
import { exigerAdmin } from "@/lib/session";
import { contresignerSchema, creneauSchema, demanderSignatureSchema, inscriptionSchema, sessionSchema } from "@/lib/validations/qualiopi";

// Actions des sessions de formation (pack Qualiopi) : l'admin d'abord (exigerAdmin), l'entrée validée par Zod ensuite,
// les lectures et écritures dans lib/qualiopi/sessions.ts et lib/qualiopi/suivi.ts. La page se relit par router.refresh().

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
const echec = (quoi: string) => ({ ok: false as const, erreur: `${quoi} Réessayez dans un instant.` });
const SESSION_ABSENTE = { ok: false as const, erreur: "Cette session n’existe plus. Rechargez la page." };

async function formationExiste(id: string) {
  return (await prisma.formation.count({ where: { id } })) > 0;
}

export async function enregistrerSession(entree: unknown): Promise<Resultat<{ id: string }>> {
  await exigerAdmin();
  const v = sessionSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const { id, formateursIds, referentsIds, ...d } = v.data;
  if (!(await formationExiste(d.formationId))) return { ok: false, erreur: "Cette formation n’existe plus. Rechargez la page." };
  // Formateurs : seulement des comptes FORMATEUR ou ADMIN existants (un rôle retiré entre-temps est refusé)
  const formateurs = formateursIds === undefined ? undefined : await sessions.formateursValides(formateursIds);
  if (formateurs === null) return { ok: false, erreur: "Un des formateurs choisis n’a plus ce rôle. Rechargez la page." };
  const donnees = {
    ...d,
    lieu: d.lieu ?? null,
    dureeHeures: d.dureeHeures ?? null,
    formateurNom: d.formateurNom ?? null,
    horaires: d.horaires ?? null,
    lienVisio: d.lienVisio ?? null,
    notes: d.notes ?? null,
    formateursIds: formateurs,
    referentsIds,
  };
  try {
    if (id) return (await sessions.modifierSession(id, donnees)) ? { ok: true, donnees: { id } } : SESSION_ABSENTE;
    return { ok: true, donnees: await sessions.creerSession(donnees) };
  } catch (erreur) {
    console.error("[sessions] session non enregistrée", erreur);
    return echec("La session n’a pas été enregistrée.");
  }
}

export async function contenuSession(entree: unknown): Promise<Resultat<Awaited<ReturnType<typeof sessions.contenuSession>>>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return { ok: true, donnees: await sessions.contenuSession(v.data.id) };
}

export async function supprimerSession(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return (await sessions.supprimerSession(v.data.id)) ? { ok: true, donnees: null } : { ok: false, erreur: "Cette session a déjà été supprimée." };
  } catch (erreur) {
    console.error(`[sessions] session ${v.data.id} non supprimée`, erreur);
    return echec("La session n’a pas été supprimée.");
  }
}

// ---------- Stagiaires ----------

export async function chercherComptes(entree: unknown): Promise<Resultat<{ id: string; name: string; email: string }[]>> {
  await exigerAdmin();
  const v = chercherComptesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return { ok: true, donnees: await sessions.chercherComptes(v.data.sessionId, v.data.q) };
}

export async function inscrireStagiaires(entree: unknown): Promise<Resultat<{ ajoutes: number; deja: number }>> {
  const admin = await exigerAdmin();
  const v = inscrireSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await sessions.inscrire(v.data.sessionId, [...new Set(v.data.userIds)], admin.email);
    return r ? { ok: true, donnees: r } : SESSION_ABSENTE;
  } catch (erreur) {
    console.error(`[sessions] stagiaires non inscrits (session ${v.data.sessionId})`, erreur);
    return echec("Les stagiaires n’ont pas été inscrits.");
  }
}

export async function modifierInscription(entree: unknown): Promise<Resultat> {
  const admin = await exigerAdmin();
  const v = inscriptionSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const { id, ...d } = v.data;
  if (d.entreeLe && d.sortieLe && d.sortieLe < d.entreeLe) return { ok: false, erreur: "La date de sortie précède la date d’entrée." };
  try {
    const fait = await sessions.modifierInscription(
      id,
      {
        statut: d.statut,
        financement: d.financement,
        numeroDossier: d.numeroDossier ?? null,
        entreprise: d.entreprise ?? null,
        entreeLe: d.entreeLe ?? null,
        sortieLe: d.sortieLe ?? null,
        motifSortie: d.motifSortie ?? null,
        besoinsAdaptation: d.besoinsAdaptation ?? null,
        heuresRealisees: d.heuresRealisees ?? null,
        typeStagiaire: d.typeStagiaire ?? null,
        tarifCentimes: d.tarifCentimes ?? null,
        entrepriseSiret: d.entrepriseSiret ?? null,
        entrepriseAdresse: d.entrepriseAdresse ?? null,
        entrepriseContact: d.entrepriseContact ?? null,
      },
      admin.email,
    );
    return fait ? { ok: true, donnees: null } : { ok: false, erreur: "Ce stagiaire n’est plus inscrit. Rechargez la page." };
  } catch (erreur) {
    console.error(`[sessions] inscription ${id} non modifiée`, erreur);
    return echec("L’inscription n’a pas été modifiée.");
  }
}

export async function contenuInscription(entree: unknown): Promise<Resultat<Awaited<ReturnType<typeof sessions.contenuInscription>>>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return { ok: true, donnees: await sessions.contenuInscription(v.data.id) };
}

export async function retirerInscription(entree: unknown): Promise<Resultat> {
  const admin = await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return (await sessions.retirerInscription(v.data.id, admin.email)) ? { ok: true, donnees: null } : { ok: false, erreur: "Ce stagiaire a déjà été retiré." };
  } catch (erreur) {
    console.error(`[sessions] inscription ${v.data.id} non retirée`, erreur);
    return echec("Le stagiaire n’a pas été retiré.");
  }
}

// ---------- Émargement ----------

async function liveExiste(id: string | null | undefined) {
  return !id || (await prisma.evenement.count({ where: { id } })) > 0;
}

export async function enregistrerCreneau(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = creneauSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const { id, sessionId, ...d } = v.data;
  if (d.fin.getTime() - d.debut.getTime() > 12 * 3_600_000) return { ok: false, erreur: "Un créneau dure 12 heures au plus." };
  if (!(await liveExiste(d.evenementId))) return { ok: false, erreur: "Ce live n’existe plus. Choisissez-en un autre." };
  const donnees = { ...d, intitule: d.intitule ?? null, evenementId: d.evenementId ?? null };
  try {
    const r = await sessions.ecrireCreneau(id, sessionId, donnees);
    return r.ok ? { ok: true, donnees: null } : { ok: false, erreur: sessions.ERREURS_CRENEAU[r.raison] };
  } catch (erreur) {
    console.error(`[sessions] créneau non enregistré (session ${sessionId})`, erreur);
    return echec("Le créneau n’a pas été enregistré.");
  }
}

export async function supprimerCreneau(entree: unknown): Promise<Resultat<{ signatures: number }>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await sessions.supprimerCreneau(v.data.id);
    return r ? { ok: true, donnees: r } : { ok: false, erreur: "Ce créneau a déjà été supprimé." };
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025") return { ok: false, erreur: "Ce créneau a déjà été supprimé." };
    console.error(`[sessions] créneau ${v.data.id} non supprimé`, erreur);
    return echec("Le créneau n’a pas été supprimé.");
  }
}

// Signature du formateur sur un créneau (jamais celle d'un stagiaire : l'admin ne signe pas à sa place)
export async function signerCreneauFormateur(entree: unknown): Promise<Resultat> {
  const admin = await exigerAdmin();
  const v = signerFormateurSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await sessions.signerFormateur(v.data, admin, await origineRequete());
    return r.ok ? { ok: true, donnees: null } : r;
  } catch (erreur) {
    console.error(`[sessions] signature du formateur non enregistrée (créneau ${v.data.creneauId})`, erreur);
    return echec("La signature n’a pas été enregistrée.");
  }
}

export async function noterAbsencesCreneau(entree: unknown): Promise<ResultatAbsences> {
  const admin = await exigerAdmin();
  const v = absencesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await noterAbsences(v.data.sessionId, v.data.creneauId, v.data.saisies, admin.id);
    return r ? { ok: true, dejaSignes: r.dejaSignes } : { ok: false, erreur: "Ce créneau n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[sessions] absences non enregistrées (créneau ${v.data.creneauId})`, erreur);
    return echec("Les absences n’ont pas été enregistrées.");
  }
}

// Lien de signature d'un créneau, avec son QR code
export async function lienDuCreneau(entree: unknown): Promise<ResultatLien> {
  await exigerAdmin();
  const v = lienCreneauSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const existe = await prisma.creneauEmargement.count({ where: { id: v.data.creneauId, sessionId: v.data.sessionId } });
  return existe ? { ok: true, lien: lienCreneau(v.data.creneauId) } : { ok: false, erreur: "Ce créneau n’existe plus. Rechargez la page." };
}

// ---------- Suivi ----------

export async function relancerStagiaire(entree: unknown): Promise<Resultat<{ email: string }>> {
  const admin = await exigerAdmin();
  const v = relancerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const r = await relancer(v.data.inscriptionId, admin.email);
  return r.ok ? { ok: true, donnees: { email: r.email } } : r;
}

// ---------- Convocation ----------

// E-mail de convocation au stagiaire (lien vers son espace, où la convocation se télécharge)
export async function convoquerStagiaire(entree: unknown): Promise<Resultat<{ email: string; envoye: boolean }>> {
  const admin = await exigerAdmin();
  const v = convoquerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const r = await convoquer(v.data.inscriptionId, admin.email);
  return r.ok ? { ok: true, donnees: { email: r.email, envoye: r.envoye } } : r;
}

// ---------- Signature en ligne de la convention ou du contrat ----------

async function tenter<T>(quoi: string, faire: () => Promise<Resultat<T>>): Promise<Resultat<T>> {
  try {
    return await faire();
  } catch (erreur) {
    console.error("[qualiopi] signature en ligne", quoi, erreur);
    return echec(quoi);
  }
}

export async function envoyerASigner(entree: z.input<typeof demanderSignatureSchema>): Promise<Resultat<{ email: string; envoye: boolean }>> {
  const admin = await exigerAdmin();
  const v = demanderSignatureSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return tenter("Le document n’a pas été envoyé.", async () => {
    const r = await demanderSignature(v.data, admin);
    return r.ok ? { ok: true, donnees: { email: r.email, envoye: r.envoye } } : r;
  });
}

export async function relancerSignataire(entree: unknown): Promise<Resultat<{ email: string; envoye: boolean }>> {
  const admin = await exigerAdmin();
  const v = demandeSignatureSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return tenter("La relance n’est pas partie.", async () => {
    const r = await relancerSignature(v.data.id, admin.email);
    return r.ok ? { ok: true, donnees: { email: r.email, envoye: r.envoye } } : r;
  });
}

export async function annulerDemandeSignature(entree: unknown): Promise<Resultat> {
  const admin = await exigerAdmin();
  const v = demandeSignatureSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return tenter("La demande n’a pas été annulée.", async () => {
    const r = await annulerSignature(v.data.id, admin.email);
    return r.ok ? { ok: true, donnees: null } : r;
  });
}

export async function signerPourOrganisme(entree: z.input<typeof contresignerSchema>): Promise<Resultat<{ email: string; remis: boolean }>> {
  const admin = await exigerAdmin();
  const v = contresignerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const origine = await origineRequete();
  return tenter("La signature n’a pas été enregistrée.", async () => {
    const r = await contresigner({ ...v.data, ...origine }, admin);
    return r.ok ? { ok: true, donnees: { email: r.email, remis: r.remis } } : r;
  });
}
