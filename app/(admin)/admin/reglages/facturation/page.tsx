import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { CompteFacturation, RelierFacturation } from "@/components/admin/reglages/facturation";
import { SectionReglages, SqueletteReglages } from "@/components/admin/reglages/section-reglages";
import { lireConnexion } from "@/lib/facturation";
import { lireFonctions } from "@/lib/fonctions";
import { exigerAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Facturation" };

export default function PageFacturation() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteReglages titre="la facturation" lignes={[3]} />}>
        <Facturation />
      </Suspense>
    </main>
  );
}

// Onglet Facturation des Réglages : l'outil de facturation de l'organisme (liste dans lib/facturation/outils.ts). Les brouillons se créent
// depuis l'onglet Facturation d'une session.
async function Facturation() {
  await exigerAdmin();
  const [connexion, fonctions] = await Promise.all([lireConnexion(), lireFonctions()]);
  return (
    <>
      <EntetePage dansOnglet titre="Facturation" />
      <SectionReglages id="reglages-facturation" titre="Outil de facturation">
        {connexion ? (
          <CompteFacturation
            outil={connexion.outil}
            nom={connexion.compteNom}
            comptes={connexion.comptes}
            iban={connexion.iban}
            sessions={fonctions.qualiopi}
          />
        ) : (
          <RelierFacturation sessions={fonctions.qualiopi} />
        )}
      </SectionReglages>
    </>
  );
}
