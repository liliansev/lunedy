import type { VarianteBarre } from "@/components/liens-navigation";

// Fond de la barre : élève sur la barre papier avec un filet à droite ; administration sur son propre gris
// (--barre-admin), qui suit le thème depuis le design neutre. Avant, la barre d'administration était noire et portait
// la classe .dark ; garder .dark sur un fond devenu clair rendait les liens illisibles (texte clair sur gris clair,
// 2026-11-28) : la barre prend maintenant les jetons du thème courant. Partagé par la barre latérale, le tiroir, la
// barre haute et le cadre d'attente de l'admin (module neutre, importable côté serveur comme côté client).
export function classesBarre(variante: VarianteBarre) {
  return variante === "eleve" ? "bg-barre text-ink" : "bg-barre-admin text-ink";
}
