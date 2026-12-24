import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ContactExpediteur } from "@/components/admin/reglages/contact-expediteur";
import { LiensBarre } from "@/components/admin/reglages/liens-barre";
import { PaiementsStripe } from "@/components/admin/reglages/paiements-stripe";
import { SectionReglages, SqueletteReglages } from "@/components/admin/reglages/section-reglages";
import { RenvoiAncres } from "@/components/renvoi-ancres";
import { marqueCourante } from "@/lib/marque";
import { tagsAcces } from "@/lib/eleves";
import { envoiOrganisme } from "@/lib/email";
import { domaineEnvoi, liensAdmin, reglagesSaisis } from "@/lib/liens";
import { etatConnect } from "@/lib/organisme/stripe-connect";
import { exigerAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Réglages" };

// Les Réglages étaient une seule page à sections jusqu'au 2026-12-11 (« trop d'informations, il faut défiler ») : la
// page d'aide et l'organisme ont leur onglet. Les anciennes ancres y mènent.
const ANCIENNES_ANCRES: Record<string, string> = {
  "reglages-aide": "/admin/reglages/aide",
  "reglages-qualiopi": "/admin/reglages/organisme",
  "reglages-qualiopi-textes": "/admin/reglages/organisme#reglages-qualiopi-textes",
  "reglages-qualiopi-indicateurs": "/admin/reglages/organisme#reglages-qualiopi-indicateurs",
};

export default function PageReglages() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 py-contenu sm:px-5">
      <RenvoiAncres vers={ANCIENNES_ANCRES} />
      <Suspense fallback={<SqueletteReglages titre="réglages" lignes={[3, 2]} />}>
        <Reglages />
      </Suspense>
    </main>
  );
}

// Onglet Général des Réglages (administration seulement) : liens de la barre latérale de l'élève, adresse de contact et
// expéditeur des e-mails, paiements d'un organisme du registre. Chaque enregistrement fait relire les réglages à tout le
// site (updateTag, app/(admin)/admin/reglages/actions.ts).
async function Reglages() {
  await exigerAdmin();
  const [liens, tags, saisis, connect] = await Promise.all([liensAdmin(), tagsAcces(), reglagesSaisis(), etatConnect()]);

  return (
    <>
      <EntetePage dansOnglet titre="Réglages" />

      <SectionReglages id="reglages-contact" titre="Contact et expéditeur">
        <ContactExpediteur
          valeurs={{ contact: saisis.contact ?? marqueCourante().contact, expediteurNom: saisis.expediteurNom, expediteurEmail: saisis.expediteurEmail }}
          domaine={domaineEnvoi()}
          defaut={envoiOrganisme().emailFrom ?? null}
        />
      </SectionReglages>

      <SectionReglages id="reglages-liens" titre="Liens de la barre">
        <LiensBarre liens={liens} tags={tags} />
      </SectionReglages>

      {/* Organisme du registre : son compte Stripe relié par Connect (l'organisme unique garde sa clé) */}
      {connect.etat !== "sans_objet" ? (
        <SectionReglages id="reglages-paiements" titre="Paiements">
          <PaiementsStripe etat={connect} />
        </SectionReglages>
      ) : null}
    </>
  );
}
