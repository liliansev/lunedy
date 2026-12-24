"use server";

import { z } from "zod";
import { signerCommeFormateur } from "@/lib/qualiopi/formateur";
import { peutAnimerSession, utilisateurReel } from "@/lib/session";
import { traceSignatureSchema } from "@/lib/validations/qualiopi";

// Actions de l'espace formateur (pack Qualiopi). Chacune revérifie, en premier, que le compte connecté peut animer la
// session (peutAnimerSession, lib/session.ts : un formateur de la session, ou un admin), puis valide l'entrée par Zod.

type Resultat = { ok: true } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Cette session ne vous est pas confiée. Rechargez la page." };

const signerSchema = z.object({
  sessionId: z.string().min(1).max(40),
  creneauId: z.string().min(1).max(40),
  trace: traceSignatureSchema,
});

// Signature du formateur sur un créneau, au nom de son compte
export async function signerCreneau(entree: unknown): Promise<Resultat> {
  const v = signerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeur invalide." };
  const utilisateur = await utilisateurReel();
  if (!utilisateur || !(await peutAnimerSession(utilisateur, v.data.sessionId))) return REFUS;
  try {
    return await signerCommeFormateur({ utilisateur, sessionId: v.data.sessionId, creneauId: v.data.creneauId, trace: v.data.trace });
  } catch (erreur) {
    console.error(`[formateur] signature non enregistrée (créneau ${v.data.creneauId})`, erreur);
    return { ok: false, erreur: "La signature n’a pas été enregistrée. Réessayez dans un instant." };
  }
}
