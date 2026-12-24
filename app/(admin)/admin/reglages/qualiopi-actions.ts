"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { etiquetteQualiopiPublic } from "@/app/(public)/donnees";
import { TEXTE_STAGIAIRE_MAX } from "@/components/admin/qualiopi/organisme/limites";
import { fenetreEmargementSchema } from "@/lib/qualiopi/emargement-regles";
import { etiquetteReglages } from "@/lib/reglages";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { organismeSchema } from "@/lib/validations/qualiopi";

// Réglages Qualiopi (/admin/reglages, sections de l'organisme) : identité de l'organisme, livret d'accueil et règlement
// intérieur, publication des indicateurs. Chaque enregistrement fait relire les réglages au site et aux pages
// publiques (/programme/<slug>, /indicateurs).

type Resultat = { ok: true } | { ok: false; erreur: string };

const premiereErreur = (e: z.ZodError) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });

const texteStagiaireSchema = z.object({
  champ: z.enum(["livretMd", "reglementMd"]),
  texte: z.string().max(TEXTE_STAGIAIRE_MAX, `${formaterNombre(TEXTE_STAGIAIRE_MAX)} caractères au plus.`),
});

const publicationSchema = z.object({ publics: z.boolean() });

function publier() {
  updateTag(etiquetteReglages());
  updateTag(etiquetteQualiopiPublic());
}

async function ecrire(quoi: string, donnees: Omit<Prisma.ReglagesCreateInput, "id">): Promise<Resultat> {
  try {
    await prisma.reglages.upsert({ where: { id: "unique" }, create: { ...donnees, id: "unique" }, update: donnees });
  } catch (erreur) {
    console.error(`[reglages] ${quoi} non enregistré`, erreur);
    return { ok: false, erreur: `${quoi} non enregistré. Réessayez dans un instant.` };
  }
  publier();
  return { ok: true };
}

export async function enregistrerOrganisme(entree: z.input<typeof organismeSchema>): Promise<Resultat> {
  await exigerAdmin();
  const v = organismeSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return ecrire("Organisme", { organisme: v.data as Prisma.InputJsonValue });
}

export async function enregistrerTexteStagiaire(entree: z.input<typeof texteStagiaireSchema>): Promise<Resultat> {
  await exigerAdmin();
  const v = texteStagiaireSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const texte = v.data.texte.trim() ? v.data.texte : null;
  return ecrire(v.data.champ === "livretMd" ? "Livret d’accueil" : "Règlement intérieur", { [v.data.champ]: texte });
}

export async function publierIndicateurs(entree: z.input<typeof publicationSchema>): Promise<Resultat> {
  await exigerAdmin();
  const v = publicationSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return ecrire("Publication des indicateurs", { indicateursPublics: v.data.publics });
}

export async function enregistrerFenetreEmargement(entree: z.input<typeof fenetreEmargementSchema>): Promise<Resultat> {
  await exigerAdmin();
  const v = fenetreEmargementSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  return ecrire("Délai de signature", { emargement: v.data });
}
