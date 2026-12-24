import { typographie } from "@/lib/typographie";

// Après l'achat (Offre.merciMessage, merciBoutonLibelle, merciBoutonUrl) : le message (Markdown) et le bouton, ou null
// quand rien n'est réglé. Un chemin interne reste tel quel (lien du site), une adresse https:// s'ouvre ailleurs.
export type MerciOffre = { message: string | null; bouton: { libelle: string; url: string; externe: boolean } | null };

export function merciDeLOffre(offre: { merciMessage: string | null; merciBoutonLibelle: string | null; merciBoutonUrl: string | null }): MerciOffre | null {
  const message = offre.merciMessage?.trim() || null;
  const bouton =
    offre.merciBoutonLibelle?.trim() && offre.merciBoutonUrl?.trim()
      ? { libelle: typographie(offre.merciBoutonLibelle.trim()), url: offre.merciBoutonUrl.trim(), externe: !offre.merciBoutonUrl.trim().startsWith("/") }
      : null;
  return message || bouton ? { message, bouton } : null;
}
