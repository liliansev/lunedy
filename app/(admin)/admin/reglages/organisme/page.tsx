import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ReglageFenetreEmargement } from "@/components/admin/qualiopi/organisme/fenetre-emargement";
import { IdentiteOrganisme } from "@/components/admin/qualiopi/organisme/identite-organisme";
import { PublicationIndicateurs } from "@/components/admin/qualiopi/organisme/publication-indicateurs";
import { TextesStagiaires } from "@/components/admin/qualiopi/organisme/textes-stagiaires";
import { SectionReglages, SqueletteReglages } from "@/components/admin/reglages/section-reglages";
import { lireFonctions } from "@/lib/fonctions";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { exigerAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Organisme" };

export default function PageOrganisme() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteReglages titre="l’organisme" lignes={[6, 2, 1, 1]} />}>
        <Organisme />
      </Suspense>
    </main>
  );
}

// Onglet Organisme des Réglages (2026-12-11, avant : des sections de la page Général) : identité de l'organisme
// (toujours : attestations, CGV et mentions légales la lisent), puis, quand Qualiopi est allumé (Fonctions), textes
// remis aux stagiaires, délais de signature des feuilles de présence et publication des indicateurs.
async function Organisme() {
  await exigerAdmin();
  const [qualiopi, fonctions] = await Promise.all([lireReglagesQualiopi(), lireFonctions()]);

  return (
    <>
      <EntetePage dansOnglet titre="Organisme" />

      <SectionReglages id="reglages-qualiopi" titre="Identité">
        <IdentiteOrganisme organisme={qualiopi.organisme} />
      </SectionReglages>

      {fonctions.qualiopi ? (
        <>
          <SectionReglages id="reglages-qualiopi-textes" titre="Livret et règlement">
            <TextesStagiaires livret={qualiopi.livretMd ?? ""} reglement={qualiopi.reglementMd ?? ""} />
          </SectionReglages>

          <SectionReglages id="reglages-qualiopi-emargement" titre="Feuilles de présence">
            <ReglageFenetreEmargement initiale={qualiopi.fenetre} />
          </SectionReglages>

          <SectionReglages id="reglages-qualiopi-indicateurs" titre="Indicateurs publics">
            <PublicationIndicateurs initial={qualiopi.indicateursPublics} />
          </SectionReglages>
        </>
      ) : null}
    </>
  );
}
