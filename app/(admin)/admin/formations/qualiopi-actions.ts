"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { etiquetteQualiopiPublic } from "@/app/(public)/donnees";
import { prisma } from "@/lib/db";
import { exigerAdmin } from "@/lib/session";
import { ficheFormationSchema } from "@/lib/validations/qualiopi";

// Fiche Qualiopi d'une formation (Formation.fiche), réglée dans l'onglet Réglages du constructeur, enregistrée seule
// comme le reste du constructeur. La page de programme publique (/programme/<slug>) la relit aussitôt.

type Resultat = { ok: true; donnees: null } | { ok: false; erreur: string };

const enregistrerFicheSchema = z.object({ formationId: z.string().min(1).max(40), fiche: ficheFormationSchema });

export async function enregistrerFiche(entree: z.input<typeof enregistrerFicheSchema>): Promise<Resultat> {
  await exigerAdmin();
  const v = enregistrerFicheSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeur invalide." };
  try {
    const { count } = await prisma.formation.updateMany({ where: { id: v.data.formationId }, data: { fiche: v.data.fiche as Prisma.InputJsonValue } });
    if (!count) return { ok: false, erreur: "Cette formation n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[formations] fiche Qualiopi de ${v.data.formationId} non enregistrée`, erreur);
    return { ok: false, erreur: "La fiche n’a pas été enregistrée. Réessayez dans un instant." };
  }
  updateTag(etiquetteQualiopiPublic());
  return { ok: true, donnees: null };
}
