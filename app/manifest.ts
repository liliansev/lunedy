import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { marqueCourante } from "@/lib/marque";
import { COULEURS_LUNEDY } from "@/lib/marque-base";
import { multiConstruit } from "@/lib/organisme/construction";

// Appli web installable (« Sur l'écran d'accueil ») : remplace les applis iOS et Android de Circle. Icônes de la marque
// générées depuis public/icon.svg (public/icones) ; pour une autre marque, MARQUE_ICONES_DIR, à défaut le logo, à
// défaut le monogramme (lib/marque-base.ts).
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // Plusieurs organismes : la marque de l'hôte, lue à la requête
  if (multiConstruit()) await connection();
  const marque = marqueCourante();
  return {
    name: marque.titre,
    short_name: marque.nomCourt,
    description: marque.description,
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: COULEURS_LUNEDY.papier,
    theme_color: marque.accent?.texte ?? COULEURS_LUNEDY.violet,
    icons: marque.icones.manifeste,
  };
}
