import { CircleCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BoutonVerification, SqueletteLien } from "@/components/auth/bouton-lien";
import { CadrePublic } from "@/components/auth/cadre-public";
import { EnTeteConnexion } from "@/components/auth/entete-connexion";
import { CarteLienInvalide } from "@/components/auth/lien-invalide";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lireLienAdresse } from "@/lib/liens-publics";
import { EMAIL, FINE, INSECABLE } from "@/lib/typographie";

export const metadata: Metadata = { title: "Confirmer votre adresse" };

function AllerAuCompte() {
  return (
    <Link href="/compte" className={buttonVariants({ size: "lg", className: "w-full" })}>
      <UserRound data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
      Aller à mon compte
    </Link>
  );
}

const Adresse = ({ children }: { children: string }) => <strong className="font-semibold [overflow-wrap:anywhere] text-ink">{children}</strong>;

async function Contenu({ searchParams }: Pick<PageProps<"/connexion/adresse">, "searchParams">) {
  const { u } = await searchParams;
  const lien = await lireLienAdresse(u);
  // Aucun jeton dans l'adresse (tapée à la main) : rien n'a été coupé, on ne le suppose pas (2026-11-13).
  const sansJeton = !(Array.isArray(u) ? u[0] : u);

  if (lien.etat === "coupe" || lien.etat === "perime") {
    return (
      <>
        <EnTeteConnexion titre={lien.etat === "perime" ? "Ce lien ne fonctionne plus" : "Ce lien ne fonctionne pas"}>
          {lien.etat === "perime"
            ? `Il a expiré${FINE}: il valait 1${INSECABLE}heure`
            : sansJeton
              ? "Ouvrez le lien de confirmation reçu"
              : "Votre messagerie l’a sans doute coupé"}
        </EnTeteConnexion>
        <CarteLienInvalide regle={<>Recommencez le changement depuis Mon compte, section Profil{FINE}: un nouveau lien partira vers la nouvelle adresse.</>}>
          <AllerAuCompte />
        </CarteLienInvalide>
      </>
    );
  }

  if (lien.etat === "deja_fait") {
    return (
      <>
        <EnTeteConnexion titre="Adresse déjà confirmée">C’est déjà celle de votre compte</EnTeteConnexion>
        <Card className="gap-6 p-6 sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <span className="grid size-[52px] place-items-center rounded-tuile bg-accent-soft text-success-text">
              <CircleCheck className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="texte-meta text-pretty text-ink-2">
              Vous vous connectez désormais avec <Adresse>{lien.adresse}</Adresse>, et nos {EMAIL}s y arrivent.
            </p>
          </div>
          <AllerAuCompte />
        </Card>
      </>
    );
  }

  return (
    <>
      {/* L'adresse en entier dans la carte, au-dessus du bouton (une faute de frappe doit se voir avant de confirmer) ;
          sous le titre, une ligne. */}
      <EnTeteConnexion titre="Confirmez votre nouvelle adresse">Elle remplacera l’ancienne</EnTeteConnexion>
      <Card className="gap-6 p-6 sm:p-8">
        <p className="text-center text-lg font-semibold [overflow-wrap:anywhere] text-ink">{lien.adresse}</p>
        <div className="grid gap-3">
          <BoutonVerification href={lien.lien}>Confirmer cette adresse</BoutonVerification>
          <p className="texte-meta text-center text-pretty text-ink-3">
            Vous vous connecterez avec elle, et nos {EMAIL}s y arriveront. Vous n’avez rien demandé{FINE}? Fermez cette page{FINE}: rien ne change.
          </p>
        </div>
      </Card>
    </>
  );
}

// Page d'arrivée du lien envoyé à la nouvelle adresse (« Mon compte », lib/auth.ts) : le changement ne se fait qu'au clic,
// pas à l'ouverture du lien par l'antivirus d'une messagerie. Publique (sous /connexion) : le lien peut s'ouvrir sur un
// appareil sans session. Le serveur lit le jeton signé sans rien consommer (lib/liens-publics.ts) pour montrer l'adresse
// confirmée, et dire tout de suite qu'un lien a expiré ou a déjà servi.
export default function PageAdresse({ searchParams }: PageProps<"/connexion/adresse">) {
  return (
    <CadrePublic>
      <Suspense fallback={<SqueletteLien />}>
        <Contenu searchParams={searchParams} />
      </Suspense>
    </CadrePublic>
  );
}
