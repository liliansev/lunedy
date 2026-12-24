import type { CleFonction, Fonctions } from "@/lib/fonctions-base";

// Offre d'un organisme sur la plateforme hébergée, écrite au registre (colonne `plan`) par l'équipe de la plateforme,
// jamais par l'organisme (scripts/orgs/offre.ts). Elle décide de la partie Qualiopi : changer d'offre la montre ou la
// cache, sans rien effacer. Une installation à un seul organisme n'a pas d'offre : tout y est réglable.

export const OFFRES_HEBERGEES = { formation: "Formation", qualiopi: "Qualiopi" } as const;
export type OffreHebergee = keyof typeof OFFRES_HEBERGEES;

// Paliers communs aux deux offres, en inscrits actifs par mois ; au-delà, sur devis
export const PALIERS_ACTIFS = [50, 200, 500, 1000, 2000] as const;
export const palierDe = (actifs: number) => PALIERS_ACTIFS.find((p) => actifs <= p) ?? null;

export const estOffreHebergee = (v: string): v is OffreHebergee => v in OFFRES_HEBERGEES;

// Fonctions que l'offre ne comprend pas : coupées quel que soit le réglage de l'organisme
export const horsOffre = (org: { plan: string; unique: boolean }): CleFonction[] => (!org.unique && org.plan === "formation" ? ["qualiopi"] : []);

export const selonOffre = (org: { plan: string; unique: boolean }, fonctions: Fonctions): Fonctions => {
  const absentes = horsOffre(org);
  return absentes.length ? { ...fonctions, ...Object.fromEntries(absentes.map((cle) => [cle, false])) } : fonctions;
};
