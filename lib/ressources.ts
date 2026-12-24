import "server-only";
import { cache } from "react";
import { cleR2, r2Configure, tailleObjet } from "@/lib/r2";

// Ressources d'une leçon sans vidéo : les fichiers joints à son texte, rangés sur R2 sous lecons/<leçon>/<nom> et liés
// dans le Markdown par /api/lecons/<leçon>/fichiers/<nom> (import Circle). Les images restent dans le texte ; tout
// autre fichier se télécharge ici. Pas encore de modèle en base : nom et taille se lisent dans le lien et sur R2.

const IMAGES = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"]);

const TYPES: Record<string, string> = {
  json: "Fichier JSON",
  zip: "Archive ZIP",
  pdf: "Document PDF",
  csv: "Tableau CSV",
  xlsx: "Classeur Excel",
  xls: "Classeur Excel",
  docx: "Document Word",
  doc: "Document Word",
  txt: "Texte",
  md: "Texte Markdown",
  mp3: "Fichier audio",
  mp4: "Vidéo",
};

export type Ressource = {
  // Nom du fichier sur R2 (dernier segment du lien)
  nom: string;
  // Texte du lien dans la leçon, sinon le nom du fichier
  libelle: string;
  type: string;
  href: string;
};

const echapper = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function ressourcesDeLecon(leconId: string, contenuMd: string | null): Ressource[] {
  if (!contenuMd) return [];
  // [texte](/api/lecons/<id>/fichiers/<nom>), sans les images (![…](…))
  const motif = new RegExp(`(?<!!)\\[([^\\]]*)\\]\\(\\s*(/api/lecons/${echapper(leconId)}/fichiers/([^)\\s?#]+))[^)]*\\)`, "g");
  const vus = new Set<string>();
  const ressources: Ressource[] = [];
  for (const [, texte, href, brut] of contenuMd.matchAll(motif)) {
    let nom = brut!;
    try {
      nom = decodeURIComponent(nom);
    } catch {
      // nom laissé tel quel
    }
    const extension = nom.split(".").pop()?.toLowerCase() ?? "";
    if (IMAGES.has(extension) || vus.has(nom)) continue;
    vus.add(nom);
    const libelle = texte!.replace(/[*_`~]/g, "").trim();
    ressources.push({ nom, libelle: libelle || nom, type: TYPES[extension] ?? `Fichier ${extension.toUpperCase()}`, href: href! });
  }
  return ressources;
}

// Taille d'un fichier joint (« 4 Ko »), ou null si R2 ne répond pas vite : l'onglet s'affiche sans attendre.
export const tailleRessource = cache(async (leconId: string, nom: string): Promise<number | null> => {
  if (!r2Configure) return null;
  try {
    return await Promise.race([tailleObjet(cleR2(`lecons/${leconId}/${nom}`)), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
  } catch (erreur) {
    console.error("[ressources] taille illisible", erreur);
    return null;
  }
});
