import { z } from "zod";
import { FINE } from "@/lib/typographie";

// Identifiant d'une vidéo Vimeo tiré du lien que l'admin colle : page de la vidéo (vimeo.com/123456789, suivi ou non
// du code d'une vidéo non répertoriée), lecteur intégré (player.vimeo.com/video/123456789?h=…), page de gestion
// (vimeo.com/manage/videos/123456789) ou l'identifiant seul. null si rien ne ressemble à une vidéo Vimeo.
export function idVimeoDepuisLien(lien: string): string | null {
  const texte = lien.trim();
  if (/^\d{5,12}$/.test(texte)) return texte;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texte) ? texte : `https://${texte}`);
  } catch {
    return null;
  }
  if (!/(^|\.)vimeo\.com$/i.test(url.hostname)) return null;
  const morceaux = url.pathname.split("/").filter(Boolean);
  // Le premier morceau tout en chiffres est l'identifiant ; le suivant, s'il y en a un, est le code de partage.
  return morceaux.find((m) => /^\d{5,12}$/.test(m)) ?? null;
}

export const relierVimeoSchema = z.object({
  id: z.string().min(1).max(40),
  lien: z
    .string()
    .trim()
    .min(1, "Collez le lien de la vidéo Vimeo.")
    .max(500)
    .refine((l) => idVimeoDepuisLien(l) !== null, `Ce lien n’est pas celui d’une vidéo Vimeo (exemple${FINE}: https://vimeo.com/123456789).`),
});
