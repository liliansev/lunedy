"use server";

import { z } from "zod";
import { peutOrganiserSession } from "@/lib/qualiopi/affectations";
import { signerCommeFormateur } from "@/lib/qualiopi/formateur";
import { ecrireCreneau, ERREURS_CRENEAU, supprimerCreneauNonSigne } from "@/lib/qualiopi/sessions";
import { peutAnimerSession, utilisateurReel } from "@/lib/session";
import { creneauSchema, traceSignatureSchema } from "@/lib/validations/qualiopi";

// Actions de l'espace formateur (pack Qualiopi). Chacune revérifie, en premier, que le compte connecté peut animer la
// session (peutAnimerSession, lib/session.ts : un formateur de la session, ou un admin) ou l'organiser
// (peutOrganiserSession, lib/qualiopi/affectations.ts : son formateur référent, ou un admin), puis valide l'entrée par Zod.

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

const REFUS_ORGANISER = { ok: false as const, erreur: "Seul un formateur référent de la session peut organiser ses créneaux." };

// Créneau créé ou modifié par un formateur référent : date, heures, intitulé, formateurs de la session et salles. Le live
// lié reste à l'administration, et un créneau déjà signé ne change plus d'heures ici.
export async function enregistrerCreneauFormateur(entree: unknown): Promise<Resultat> {
  const v = creneauSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeur invalide." };
  const { id, sessionId, debut, fin, intitule, formateursIds, salles } = v.data;
  if (!(await peutOrganiserSession(await utilisateurReel(), sessionId))) return REFUS_ORGANISER;
  if (fin.getTime() - debut.getTime() > 12 * 3_600_000) return { ok: false, erreur: "Un créneau dure 12 heures au plus." };
  try {
    const r = await ecrireCreneau(id, sessionId, { debut, fin, intitule: intitule ?? null, formateursIds, salles }, { horairesFiges: true });
    return r.ok ? { ok: true } : { ok: false, erreur: ERREURS_CRENEAU[r.raison] };
  } catch (erreur) {
    console.error(`[formateur] créneau non enregistré (session ${sessionId})`, erreur);
    return { ok: false, erreur: "Le créneau n’a pas été enregistré. Réessayez dans un instant." };
  }
}

const supprimerSchema = z.object({ sessionId: z.string().min(1).max(40), creneauId: z.string().min(1).max(40) });

// Un créneau signé est une preuve de présence : seule l'administration le supprime
export async function supprimerCreneauFormateur(entree: unknown): Promise<Resultat> {
  const v = supprimerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Valeur invalide." };
  if (!(await peutOrganiserSession(await utilisateurReel(), v.data.sessionId))) return REFUS_ORGANISER;
  try {
    return (await supprimerCreneauNonSigne(v.data.creneauId, v.data.sessionId))
      ? { ok: true }
      : { ok: false, erreur: "Ce créneau est déjà signé ou supprimé. Rechargez la page." };
  } catch (erreur) {
    console.error(`[formateur] créneau ${v.data.creneauId} non supprimé`, erreur);
    return { ok: false, erreur: "Le créneau n’a pas été supprimé. Réessayez dans un instant." };
  }
}
