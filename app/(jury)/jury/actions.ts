"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { etiquetteQualiopiPublic } from "@/app/(public)/donnees";
import { passagePourJure } from "@/lib/qualiopi/jury/acces";
import { annulerAbsence, enregistrerSynthese, marquerAbsent, noterCritere, type ResultatNote, signerCommeJure } from "@/lib/qualiopi/jury/notation";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { origineRequete } from "@/lib/origine-requete";
import { exigerJure } from "@/lib/session";
import { valeurNoteSchema } from "@/lib/validations/jury";
import { traceSignatureSchema } from "@/lib/validations/qualiopi";

// Actions de l'espace jury (pack Qualiopi, épreuves de certification). Chacune, dans cet ordre : le compte connecté est
// un juré possible (exigerJure : sinon la connexion, ou introuvable pour un élève), l'entrée est validée par Zod, puis
// le compte est bien juré de CE passage (passagePourJure). Une exception est journalisée et rendue en message générique.

// Refus d'une note : ceux de lib/qualiopi/jury/notation.ts, plus l'entrée invalide ou le passage d'un autre juré
export type IssueNote = ResultatNote | { ok: false; code: "refus"; erreur: string };
export type IssueSignature = { ok: true; signeLe: string; fige: boolean } | { ok: false; erreur: string };

const REFUS = "Ce passage ne vous est pas confié. Rechargez la page.";
const ECHEC = "L’enregistrement n’a pas abouti. Réessayez dans un instant.";

const idSchema = z.string().min(1).max(40);
const texteSchema = (max: number) => z.string().max(max, `${max.toLocaleString("fr-FR")} caractères au plus.`);

const noterSchema = z
  .object({
    passageId: idSchema,
    critereId: idSchema,
    valeur: valeurNoteSchema.nullable().optional(),
    observation: texteSchema(2000).nullable().optional(),
    versionAttendue: z.number().int().min(0),
  })
  .refine((v) => v.valeur !== undefined || v.observation !== undefined, "Rien à enregistrer.");

const syntheseSchema = z.object({ passageId: idSchema, texte: texteSchema(4000), versionAttendue: z.number().int().min(0) });
const passageSchema = z.object({ passageId: idSchema });
const signerSchema = z.object({ passageId: idSchema, trace: traceSignatureSchema });

const premiereErreur = (e: z.ZodError) => e.issues[0]?.message ?? "Valeur invalide.";

// Note ou observation d'un critère (enregistrement optimiste de l'écran : la version reçue doit être la bonne)
export async function noterCritereAction(entree: unknown): Promise<IssueNote> {
  const utilisateur = await exigerJure();
  const v = noterSchema.safeParse(entree);
  if (!v.success) return { ok: false, code: "refus", erreur: premiereErreur(v.error) };
  if (!(await passagePourJure(utilisateur, v.data.passageId))) return { ok: false, code: "refus", erreur: REFUS };
  try {
    return await noterCritere({ ...v.data, utilisateur });
  } catch (erreur) {
    console.error(`[jury] note non enregistrée (passage ${v.data.passageId}, critère ${v.data.critereId})`, erreur);
    return { ok: false, code: "refus", erreur: ECHEC };
  }
}

export async function enregistrerSyntheseAction(entree: unknown): Promise<IssueNote> {
  const utilisateur = await exigerJure();
  const v = syntheseSchema.safeParse(entree);
  if (!v.success) return { ok: false, code: "refus", erreur: premiereErreur(v.error) };
  if (!(await passagePourJure(utilisateur, v.data.passageId))) return { ok: false, code: "refus", erreur: REFUS };
  try {
    return await enregistrerSynthese({ ...v.data, utilisateur });
  } catch (erreur) {
    console.error(`[jury] synthèse non enregistrée (passage ${v.data.passageId})`, erreur);
    return { ok: false, code: "refus", erreur: ECHEC };
  }
}

// Candidat absent (`absent: false` : l'absence notée par erreur est annulée)
export async function marquerAbsentAction(entree: unknown): Promise<Resultat> {
  const utilisateur = await exigerJure();
  const v = passageSchema.extend({ absent: z.boolean() }).safeParse(entree);
  if (!v.success) return { ok: false, erreur: premiereErreur(v.error) };
  if (!(await passagePourJure(utilisateur, v.data.passageId))) return { ok: false, erreur: REFUS };
  try {
    const a = { passageId: v.data.passageId, utilisateur };
    return await (v.data.absent ? marquerAbsent(a) : annulerAbsence(a));
  } catch (erreur) {
    console.error(`[jury] absence non enregistrée (passage ${v.data.passageId})`, erreur);
    return { ok: false, erreur: ECHEC };
  }
}

// Signature du juré, au nom de son compte. La première fige la grille : les indicateurs publics (taux de blocs validés)
// sont alors relus (updateTag, permis dans une action serveur seulement).
export async function signerGrilleAction(entree: unknown): Promise<IssueSignature> {
  const utilisateur = await exigerJure();
  const v = signerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: premiereErreur(v.error) };
  if (!(await passagePourJure(utilisateur, v.data.passageId))) return { ok: false, erreur: REFUS };
  let r: IssueSignature;
  try {
    const { ip, userAgent } = await origineRequete();
    r = await signerCommeJure({ passageId: v.data.passageId, trace: v.data.trace, ip, userAgent, utilisateur });
  } catch (erreur) {
    console.error(`[jury] signature non enregistrée (passage ${v.data.passageId})`, erreur);
    return { ok: false, erreur: "La signature n’a pas été enregistrée. Réessayez dans un instant." };
  }
  // Facultatif : le cache des pages publiques vit quelques minutes ; un échec ici ne défait pas la signature
  if (r.ok && r.fige) {
    try {
      updateTag(etiquetteQualiopiPublic());
    } catch (erreur) {
      console.error(`[jury] indicateurs publics non relus après le gel (passage ${v.data.passageId})`, erreur);
    }
  }
  return r;
}
