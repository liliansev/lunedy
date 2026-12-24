"use server";

import { after } from "next/server";
import type { z } from "zod";
import { echecs } from "@/lib/debit-api";
import { fonctionActive } from "@/lib/fonctions";
import { organismeCourant } from "@/lib/organisme/contexte";
import { origineRequete } from "@/lib/origine-requete";
import { conventionDuJeton } from "@/lib/qualiopi/lien-convention";
import { prevenirOrganisme, signerParLeClient } from "@/lib/qualiopi/signature-convention";
import { signerConventionSchema } from "@/lib/validations/qualiopi";

// Signature d'une convention ou d'un contrat par son lien personnel, sans compte : le jeton désigne la demande.

export async function signerConvention(entree: z.input<typeof signerConventionSchema>): Promise<{ ok: true } | { ok: false; erreur: string }> {
  const v = signerConventionSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeur invalide." };
  const { jeton, nom, qualite, trace } = v.data;
  const origine = await origineRequete();
  const cle = `convention:${organismeCourant().id}:${origine.ip ?? "inconnue"}`;
  if (echecs.bloque(cle)) return { ok: false, erreur: "Trop d’essais depuis cette connexion. Attendez une minute." };
  const id = conventionDuJeton(jeton);
  if (!id || !(await fonctionActive("qualiopi"))) {
    echecs.noter(cle);
    return { ok: false, erreur: "Ce lien n’est plus valable. Demandez-en un autre à votre organisme de formation." };
  }
  try {
    const r = await signerParLeClient({ id, nom, qualite, trace, ...origine });
    if (!r.ok) return r;
    after(() => prevenirOrganisme(id).catch((e: unknown) => console.error(`[convention] organisme non prévenu (demande ${id})`, e)));
    return { ok: true };
  } catch (erreur) {
    console.error(`[convention] signature non enregistrée (demande ${id})`, erreur);
    return { ok: false, erreur: "La signature n’a pas été enregistrée. Réessayez dans un instant." };
  }
}
