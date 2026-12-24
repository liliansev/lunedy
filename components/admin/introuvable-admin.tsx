"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { CarteEtat } from "@/components/page-introuvable";

// Page introuvable de l'administration : la carte d'état de l'espace élève et de l'erreur de l'admin (bandeau de scène,
// fil coupé, titre de page focalisé au montage par CarteEtat), posée sur le papier de l'admin sans trame (la grille
// appartient à la scène, fondations C1.8). Boutons de l'admin (components/admin/controles.tsx : même
// dessin que l'espace élève, 32 px). Tout se règle par props pour une page introuvable qui dit ce qui manque, par exemple dans
// app/(admin)/admin/eleves/[id]/not-found.tsx :
//   <IntrouvableAdmin titre="Cet élève n’existe plus" texte="Son compte a été supprimé, ou l’adresse est fausse"
//     retour={{ href: "/admin/eleves", libelle: "Retour aux élèves" }} />
// `retour` : le bouton principal (par défaut l'accueil de l'administration) ; `actions` le remplace entièrement.
export function IntrouvableAdmin({
  titre = "Page introuvable",
  texte = "Cette page n’existe pas ou plus",
  retour = { href: "/admin", libelle: "Retour à l’administration" },
  actions,
  aide,
}: {
  titre?: string;
  texte?: ReactNode;
  retour?: { href: string; libelle: string };
  actions?: ReactNode;
  aide?: ReactNode;
}) {
  return (
    <div className="grid place-items-center px-4 py-page">
      <CarteEtat
        variante="coupe"
        titre={titre}
        aide={aide}
        actions={
          actions ?? (
            <Link href={retour.href} className={buttonVariants()}>
              <ArrowLeft strokeWidth={1.75} aria-hidden="true" />
              {retour.libelle}
            </Link>
          )
        }
      >
        {texte}
      </CarteEtat>
    </div>
  );
}
