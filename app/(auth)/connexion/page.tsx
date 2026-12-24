import type { Metadata } from "next";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { SqueletteEnTete } from "@/components/auth/entete-connexion";
import { FormulaireConnexion } from "@/components/auth/formulaire-connexion";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { googleProposeIci } from "@/lib/organisme/google";
import { utilisateurReel } from "@/lib/session";

export const metadata: Metadata = { title: "Connexion" };

// Connexion : la grille douce du site en fond, le logo, un titre Inter au surligneur jaune, puis la carte du formulaire
// et sa pastille noire ; message aux membres Circle en bas de carte, pied des pages légales. Une session déjà ouverte
// (session réelle, jamais l'aperçu d'un admin) est montrée avec « Aller à mon espace » plutôt qu'un formulaire qui
// ferait demander un lien inutile.
export default function PageConnexion() {
  return (
    <CadrePublic>
      <Suspense fallback={<SqueletteFormulaire />}>
        <Connexion />
      </Suspense>
    </CadrePublic>
  );
}

async function Connexion() {
  const reel = await utilisateurReel();
  return <FormulaireConnexion compte={reel ? { nom: reel.nom, email: reel.email } : null} google={googleProposeIci()} />;
}

// Aux dimensions de la première vue : titre et phrase, puis la carte (champ, bouton) et son pied.
function SqueletteFormulaire() {
  return (
    <>
      <p role="status" className="sr-only">
        Chargement…
      </p>
      <SqueletteEnTete />
      <Card className="gap-0 py-0" aria-hidden="true">
        <div className="grid gap-6 p-6 sm:p-8">
          <div className="grid gap-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-full rounded-controle" />
          </div>
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
        <div className="border-t border-line bg-surface-2 px-6 py-4 sm:px-8">
          <Skeleton className="h-10 w-full" />
        </div>
      </Card>
    </>
  );
}
