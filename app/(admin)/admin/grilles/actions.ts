"use server";

import { z } from "zod";
import { archiverGrille, creerGrille, dupliquerGrille, enregistrerGrille, type IssueEnregistrement, supprimerGrille } from "@/lib/qualiopi/jury/grilles";
import { nouvelleGrilleSchema } from "@/lib/qualiopi/jury/import-tableau";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { exigerAdmin } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { grilleSchema } from "@/lib/validations/jury";

// Grilles d'évaluation des épreuves de certification (/admin/grilles) : création (avec un tableau collé ou non),
// enregistrement de l'éditeur (contrôle de version), duplication, archivage, suppression. Chaque action : l'admin
// d'abord (exigerAdmin), l'entrée validée par Zod ensuite, les écritures dans lib/qualiopi/jury/grilles.ts. Les pages se
// relisent par router.refresh() ou router.push().

const ECHEC = { ok: false as const, erreur: "L’enregistrement n’a pas abouti. Réessayez dans un instant." };
const idSchema = z.object({ id: z.string().min(1).max(40) });
const archiverSchema = idSchema.extend({ archivee: z.boolean() });

// Premier problème, situé dans la grille (« Compétence 2, critère 3 : … »)
function premierProbleme(e: z.ZodError) {
  const p = e.issues[0];
  if (!p) return { ok: false as const, erreur: "Une valeur est invalide." };
  const [racine, i, champ, j] = p.path;
  const ou =
    racine === "competences" && typeof i === "number"
      ? champ === "criteres" && typeof j === "number"
        ? `Compétence ${i + 1}, critère ${j + 1}${FINE}: `
        : `Compétence ${i + 1}${FINE}: `
      : "";
  return { ok: false as const, erreur: `${ou}${p.message}` };
}

export async function creerGrilleAction(entree: unknown): Promise<Resultat<{ id: string; competences: number }>> {
  await exigerAdmin();
  const v = nouvelleGrilleSchema.safeParse(entree);
  if (!v.success) return premierProbleme(v.error);
  try {
    return await creerGrille(v.data);
  } catch (erreur) {
    console.error("[grilles] grille non créée", erreur);
    return { ok: false, erreur: "La grille n’a pas été créée. Réessayez dans un instant." };
  }
}

export async function enregistrerGrilleAction(entree: unknown): Promise<IssueEnregistrement> {
  await exigerAdmin();
  const v = grilleSchema.safeParse(entree);
  if (!v.success) return premierProbleme(v.error);
  try {
    return await enregistrerGrille(v.data);
  } catch (erreur) {
    console.error(`[grilles] grille non enregistrée (${v.data.id ?? "nouvelle"})`, erreur);
    return ECHEC;
  }
}

export async function dupliquerGrilleAction(entree: unknown): Promise<Resultat<{ id: string; titre: string }>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premierProbleme(v.error);
  try {
    return await dupliquerGrille(v.data.id);
  } catch (erreur) {
    console.error(`[grilles] grille non dupliquée (${v.data.id})`, erreur);
    return { ok: false, erreur: "La copie n’a pas été créée. Réessayez dans un instant." };
  }
}

export async function archiverGrilleAction(entree: unknown): Promise<Resultat<{ archivee: boolean }>> {
  await exigerAdmin();
  const v = archiverSchema.safeParse(entree);
  if (!v.success) return premierProbleme(v.error);
  try {
    return await archiverGrille(v.data.id, v.data.archivee);
  } catch (erreur) {
    console.error(`[grilles] archivage non enregistré (${v.data.id})`, erreur);
    return ECHEC;
  }
}

export async function supprimerGrilleAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premierProbleme(v.error);
  try {
    return await supprimerGrille(v.data.id);
  } catch (erreur) {
    console.error(`[grilles] grille non supprimée (${v.data.id})`, erreur);
    return { ok: false, erreur: "La suppression n’a pas abouti. Réessayez dans un instant." };
  }
}
