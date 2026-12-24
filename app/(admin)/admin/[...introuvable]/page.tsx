import { notFound } from "next/navigation";

// Une adresse qui ne mène nulle part n'a pas de rendu à valider pour la navigation instantanée (elle ne rend que
// la page introuvable) : sans cela, Next signale en développement une erreur de validation à chaque visite.
export const instant = false;

// Adresse inconnue sous /admin : la page introuvable s'affiche dans le cadre de l'administration (barre latérale,
// « Retour à l'administration », app/(admin)/admin/not-found.tsx) au lieu de la page racine de l'espace élève (D-50).
export default function AdresseInconnueAdmin() {
  notFound();
}
