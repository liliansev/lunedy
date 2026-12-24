import "server-only";
import { reunionsDuStagiaire } from "@/lib/qualiopi/salles";
import { prisma } from "@/lib/db";
import { rolePourDocument } from "@/lib/qualiopi/jury/acces";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import type { UtilisateurCourant, UtilisateurReel } from "@/lib/session";
import { pdfAttestation } from "./attestation";
import { pdfCertificat } from "./certificat";
import { manquesConvention, modeleConvention, pdfConvention } from "./convention";
import { pdfConvocation } from "./convocation";
import { activiteParJour, contexteInscription, contexteSession, evaluationAcquis } from "./donnees";
import { pdfEmargement } from "./emargement";
import { pdfGrilleJury } from "./grille-jury";
import { contexteGrilleJury } from "./grille-jury-donnees";
import { pdfReleve } from "./releve";
import { documentEnSignature } from "@/lib/qualiopi/signature-convention";
import { urlApp } from "@/lib/organisme/contexte";
import { FINE } from "@/lib/typographie";

// Documents Qualiopi produits à la demande (routes /api/qualiopi/inscriptions/<id>/… et /api/qualiopi/sessions/<id>/…),
// avec leurs règles d'accès. Rien n'est stocké, chaque appel relit la base ; seule exception, la convention envoyée à signer.

export type Produit = { ok: true; buffer: Buffer; fichier: string } | { ok: false; statut: number; message: string };

const INTROUVABLE: Produit = { ok: false, statut: 404, message: "Document introuvable." };

function organismeIncomplet(manques: string[], admin: boolean): Produit {
  return {
    ok: false,
    statut: 409,
    message: admin
      ? `Document impossible à produire : l’identité de l’organisme est incomplète (${manques.join(", ")}). Complétez-la dans Réglages, onglet Organisme, puis réessayez.`
      : "Ce document n’est pas encore disponible. Contactez votre organisme de formation.",
  };
}

// Certificat de réalisation : l'admin, ou le stagiaire lui-même une fois sa formation terminée ou interrompue
export async function produireCertificat(id: string, utilisateur: UtilisateurCourant): Promise<Produit> {
  const ctx = await contexteInscription(id);
  const admin = utilisateur.role === "ADMIN";
  if (!ctx || (!admin && ctx.inscription.userId !== utilisateur.id)) return INTROUVABLE;
  if (!admin && ctx.inscription.statut !== "TERMINEE" && ctx.inscription.statut !== "ABANDON")
    return { ok: false, statut: 403, message: "Le certificat de réalisation sera disponible à la fin de votre formation." };
  if (ctx.manques.length) return organismeIncomplet(ctx.manques, admin);
  return { ok: true, ...(await pdfCertificat(ctx)) };
}

// Attestation de fin de formation : l'admin, ou le stagiaire lui-même une fois sa formation terminée
export async function produireAttestation(id: string, utilisateur: UtilisateurCourant): Promise<Produit> {
  const ctx = await contexteInscription(id);
  const admin = utilisateur.role === "ADMIN";
  if (!ctx || (!admin && ctx.inscription.userId !== utilisateur.id)) return INTROUVABLE;
  if (!admin && ctx.inscription.statut !== "TERMINEE")
    return { ok: false, statut: 403, message: "L’attestation de fin de formation sera disponible une fois votre formation terminée." };
  if (ctx.manques.length) return organismeIncomplet(ctx.manques, admin);
  return { ok: true, ...(await pdfAttestation(ctx, await evaluationAcquis(id))) };
}

// Relevé de réalisation : administration seulement (vérifiée par la route)
export async function produireReleve(id: string): Promise<Produit> {
  const ctx = await contexteInscription(id);
  if (!ctx) return INTROUVABLE;
  return { ok: true, ...(await pdfReleve(ctx, await activiteParJour(ctx))) };
}

// Feuille d'émargement d'une session : administration seulement (vérifiée par la route)
export async function produireEmargement(id: string): Promise<Produit> {
  const ctx = await contexteSession(id);
  if (!ctx) return INTROUVABLE;
  return { ok: true, ...(await pdfEmargement(ctx)) };
}

// Convention (entreprise, financeur) ou contrat (particulier à ses frais) : l'admin, ou le stagiaire lui-même pour son
// contrat. Le CPF n'en a pas (les conditions générales de Mon Compte Formation en tiennent lieu). La première édition par
// l'admin pose `conventionEditeeLe`.
export async function produireConvention(id: string, utilisateur: UtilisateurCourant): Promise<Produit> {
  const ctx = await contexteInscription(id);
  const admin = utilisateur.role === "ADMIN";
  if (!ctx || (!admin && ctx.inscription.userId !== utilisateur.id)) return INTROUVABLE;
  // Envoyé à signer : le document figé, signé ou non, jamais une nouvelle édition
  const enSignature = await documentEnSignature(id);
  if (enSignature && (admin || enSignature.modele === "contrat")) return { ok: true, buffer: enSignature.buffer, fichier: enSignature.fichier };
  const modele = modeleConvention(ctx.inscription);
  if (!modele)
    return admin
      ? {
          ok: false,
          statut: 409,
          message:
            "Formation financée par le CPF : les conditions générales d’utilisation de Mon Compte Formation tiennent lieu de convention (article D6353-1 du Code du travail). Aucun document à éditer.",
        }
      : INTROUVABLE;
  if (!admin && modele !== "contrat") return INTROUVABLE;
  if (ctx.manques.length) return organismeIncomplet(ctx.manques, admin);
  const manques = manquesConvention(ctx);
  if (manques.length)
    return {
      ok: false,
      statut: 409,
      message: admin
        ? `Document impossible à produire : il manque ${manques.join(", ")}. Complétez la fiche du stagiaire ou l’identité de l’organisme, puis réessayez.`
        : "Votre contrat de formation n’est pas encore disponible. Contactez votre organisme de formation.",
    };
  const pdf = await pdfConvention(ctx, modele);
  if (admin && !ctx.inscription.conventionEditeeLe)
    await prisma.inscription.updateMany({ where: { id, conventionEditeeLe: null }, data: { conventionEditeeLe: new Date() } });
  return { ok: true, ...pdf };
}

// Convocation : l'admin, ou le stagiaire lui-même tant que son inscription n'est pas abandonnée
export async function produireConvocation(id: string, utilisateur: UtilisateurCourant): Promise<Produit> {
  const [ctx, reglages] = await Promise.all([contexteInscription(id), lireReglagesQualiopi()]);
  const admin = utilisateur.role === "ADMIN";
  if (!ctx || (!admin && (ctx.inscription.userId !== utilisateur.id || ctx.inscription.statut === "ABANDON"))) return INTROUVABLE;
  if (!ctx.organisme.raisonSociale) return organismeIncomplet(["raison sociale"], admin);
  const espace = new URL("/parcours", urlApp()).toString();
  return {
    ok: true,
    ...(await pdfConvocation(ctx, {
      espace,
      accueil: Boolean(reglages.livretMd || reglages.reglementMd),
      reunions: await reunionsDuStagiaire(ctx.inscription.id),
    })),
  };
}

// Grille d'évaluation d'un passage d'épreuve de certification (rolePourDocument, lib/qualiopi/jury/acces.ts) : l'admin et
// les jurés du passage toujours (brouillon compris, avec son bandeau), le candidat seulement une fois la grille gelée par
// la première signature d'un juré ; sinon introuvable, comme un passage qui n'existe pas (avant le gel, aucune note ne
// sort pour le candidat). Toujours sur l'utilisateur réel : `utilisateurCourant` ramènerait un juré à ELEVE.
export async function produireGrilleJury(passageId: string, utilisateur: Pick<UtilisateurReel, "id" | "role">): Promise<Produit> {
  const role = await rolePourDocument(utilisateur, passageId);
  if (!role) return INTROUVABLE;
  if (role === "candidat") {
    const gele = await prisma.passageEpreuve.count({ where: { id: passageId, figeLe: { not: null } } });
    if (!gele) return INTROUVABLE;
  }
  const lu = await contexteGrilleJury(passageId);
  if (!lu.ok) {
    if (lu.raison === "introuvable") return INTROUVABLE;
    return {
      ok: false,
      statut: 500,
      message:
        role === "candidat"
          ? "Ce document n’est pas disponible pour l’instant. Contactez votre organisme de formation."
          : `La copie figée de la grille de cette épreuve est illisible${FINE}: le document ne peut pas être produit.`,
    };
  }
  return { ok: true, ...(await pdfGrilleJury(lu.ctx)) };
}

// Réponse HTTP d'un document : PDF en pièce jointe, ou message en texte clair
export function reponseDocument(p: Produit, type = "application/pdf") {
  if (!p.ok) return new Response(p.message, { status: p.statut, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  return new Response(new Uint8Array(p.buffer), {
    headers: { "content-type": type, "content-disposition": `attachment; filename="${p.fichier}"`, "cache-control": "no-store" },
  });
}
