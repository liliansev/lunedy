"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { echecs } from "@/lib/debit-api";
import { fonctionActive } from "@/lib/fonctions";
import { organismeCourant } from "@/lib/organisme/contexte";
import { origineRequete } from "@/lib/origine-requete";
import { signer } from "@/lib/qualiopi/emargement";
import { creneauDuJeton } from "@/lib/qualiopi/lien-emargement";
import { signerParLienSchema } from "@/lib/validations/qualiopi";

// Signature d'un créneau sans compte ouvert : le jeton du lien désigne le créneau, l'adresse e-mail désigne l'inscrit.
// La signature garde la trace de ce mode (« LIEN »), de l'adresse IP et du navigateur.

export type ResultatLien = { ok: true; signeLe: string } | { ok: false; champ: "email" | "trace"; erreur: string };

const refus = (erreur: string, champ: "email" | "trace" = "trace"): ResultatLien => ({ ok: false, champ, erreur });

export async function signerParLien(entree: z.input<typeof signerParLienSchema>): Promise<ResultatLien> {
  const v = signerParLienSchema.safeParse(entree);
  if (!v.success) {
    const probleme = v.error.issues[0];
    return refus(probleme?.message ?? "Valeur invalide.", probleme?.path[0] === "email" ? "email" : "trace");
  }
  const creneauId = creneauDuJeton(v.data.jeton);
  if (!creneauId || !(await fonctionActive("qualiopi"))) return refus("Ce lien n’est plus valable. Demandez-en un autre au formateur.");
  const origine = await origineRequete();
  const cle = `émargement:${organismeCourant().id}:${creneauId}:${origine.ip ?? "inconnue"}`;
  if (echecs.bloque(cle)) return refus("Trop d’essais depuis cette connexion. Attendez une minute.");
  try {
    const inscription = await prisma.inscription.findFirst({
      where: { session: { creneaux: { some: { id: creneauId } } }, user: { email: { equals: v.data.email, mode: "insensitive" } } },
      select: { id: true },
    });
    if (!inscription) {
      echecs.noter(cle);
      return refus("Adresse inconnue pour cette séance. Prenez celle de votre convocation.", "email");
    }
    const r = await signer({ creneauId, inscriptionId: inscription.id, trace: v.data.trace, mode: "LIEN", ...origine });
    return r.ok ? { ok: true, signeLe: r.signeLe.toISOString() } : refus(r.erreur);
  } catch (erreur) {
    console.error(`[emargement] signature par lien non enregistrée (créneau ${creneauId})`, erreur);
    return refus("La signature n’a pas été enregistrée. Réessayez dans un instant.");
  }
}
