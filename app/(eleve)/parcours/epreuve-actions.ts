"use server";

import { z } from "zod";
import { origineRequete } from "@/lib/origine-requete";
import { passagePourCandidat } from "@/lib/qualiopi/jury/acces";
import { enregistrerAutoEvaluation, signerResultat } from "@/lib/qualiopi/jury/candidat";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { exigerUtilisateur } from "@/lib/session";
import { autoEvaluationSchema } from "@/lib/validations/jury";
import { traceSignatureSchema } from "@/lib/validations/qualiopi";

// Actions du candidat sur son épreuve de certification (/parcours/<inscription>/epreuve/<passage>) : enregistrer son
// auto-évaluation, signer son résultat. Chacune : l'utilisateur, la validation, puis le passage doit être le sien
// (passagePourCandidat) ; les règles d'ouverture et le verrou du passage sont dans lib/qualiopi/jury/candidat.ts.

const INTROUVABLE = "Ce passage est introuvable. Rechargez la page.";

const idSchema = z.string().min(1).max(40);
// 30 compétences de 12 critères au plus (grilleSchema)
const autoEvaluerSchema = z.object({
  inscriptionId: idSchema,
  passageId: idSchema,
  notes: autoEvaluationSchema.refine((n) => Object.keys(n).length <= 360, "Trop de critères."),
});
const signerSchema = z.object({ inscriptionId: idSchema, passageId: idSchema, trace: traceSignatureSchema });

async function passageAutorise(userId: string, inscriptionId: string, passageId: string) {
  const passage = await passagePourCandidat(userId, passageId);
  return passage?.inscriptionId === inscriptionId;
}

export async function enregistrerAutoEvaluationAction(entree: z.input<typeof autoEvaluerSchema>): Promise<Resultat<{ enregistreLe: string }>> {
  const utilisateur = await exigerUtilisateur();
  const v = autoEvaluerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Certaines notes ne sont pas valides. Rechargez la page." };
  try {
    if (!(await passageAutorise(utilisateur.id, v.data.inscriptionId, v.data.passageId))) return { ok: false, erreur: INTROUVABLE };
    return await enregistrerAutoEvaluation({ passageId: v.data.passageId, userId: utilisateur.id, notes: v.data.notes });
  } catch (erreur) {
    console.error(`[parcours] auto-évaluation non enregistrée (${utilisateur.id}, ${v.data.passageId})`, erreur);
    return { ok: false, erreur: "L’enregistrement n’a pas abouti. Réessayez dans un instant." };
  }
}

export async function signerResultatAction(entree: z.input<typeof signerSchema>): Promise<Resultat<{ signeLe: string }>> {
  const utilisateur = await exigerUtilisateur();
  const v = signerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues.find((i) => i.path[0] === "trace")?.message ?? INTROUVABLE };
  try {
    if (!(await passageAutorise(utilisateur.id, v.data.inscriptionId, v.data.passageId))) return { ok: false, erreur: INTROUVABLE };
    return await signerResultat({ passageId: v.data.passageId, userId: utilisateur.id, trace: v.data.trace, ...(await origineRequete()) });
  } catch (erreur) {
    console.error(`[parcours] signature du résultat non enregistrée (${utilisateur.id}, ${v.data.passageId})`, erreur);
    return { ok: false, erreur: "La signature n’a pas été enregistrée. Réessayez dans un instant." };
  }
}
