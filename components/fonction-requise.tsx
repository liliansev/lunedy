import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { type CleFonction } from "@/lib/fonctions-base";
import { fonctionActive } from "@/lib/fonctions";

// Pages d'une fonction qu'on peut couper (/admin/reglages/fonctions), hors de l'administration : élève, public,
// formateur, jury. Fonction coupée : l'adresse n'existe pas (page introuvable), comme une page qu'on n'a jamais eue.
// L'administration, elle, dit que la fonction est coupée (components/admin/garde-fonction.tsx).
export async function FonctionRequise({ cle, children }: { cle: CleFonction; children: ReactNode }) {
  if (!(await fonctionActive(cle))) notFound();
  return children;
}
