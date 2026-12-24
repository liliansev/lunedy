import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { EditeurAide } from "@/components/admin/reglages/editeur-aide";
import { CADRE_REGLAGES } from "@/components/admin/reglages/section-reglages";
import { Skeleton } from "@/components/ui/skeleton";
import { fonctionActive } from "@/lib/fonctions";
import { reglagesSaisis } from "@/lib/liens";
import { exigerAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Page d’aide" };

// Onglet « Page d'aide » des Réglages (2026-12-11, avant : une section de la page Général) : le texte de /aide, en
// Markdown. Même colonne que l'onglet Fonctions.
export default function PageAideReglages() {
  return (
    <main className="mx-auto w-full max-w-page-fiche px-4 py-contenu sm:px-5">
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Suspense fallback={<Squelette />}>
          <Aide />
        </Suspense>
      </div>
    </main>
  );
}

async function Aide() {
  await exigerAdmin();
  const [saisis, lives] = await Promise.all([reglagesSaisis(), fonctionActive("lives")]);
  return (
    <>
      <EntetePage dansOnglet titre="Page d’aide" description="Ce que les élèves lisent dans Aide" />
      <div id="reglages-aide" className={CADRE_REGLAGES}>
        <EditeurAide initial={saisis.aideMd} lives={lives} />
      </div>
    </>
  );
}

function Squelette() {
  return (
    <>
      <div className="grid gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement de la page d’aide…
        </p>
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div className={CADRE_REGLAGES} aria-hidden="true">
        <div className="grid gap-2 px-4 py-3.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
      </div>
    </>
  );
}
