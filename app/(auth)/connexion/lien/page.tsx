import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BoutonVerification, SqueletteLien } from "@/components/auth/bouton-lien";
import { CadrePublic } from "@/components/auth/cadre-public";
import { EnTeteConnexion, PhraseAdresse } from "@/components/auth/entete-connexion";
import { EtapesConnexion } from "@/components/auth/etapes-connexion";
import { CarteLienInvalide } from "@/components/auth/lien-invalide";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lireLienConnexion } from "@/lib/liens-publics";
import { EMAIL, FINE } from "@/lib/typographie";
import { DUREE_LIEN, DUREE_LIEN_ACHAT } from "@/lib/validations/connexion";

export const metadata: Metadata = { title: "Connexion" };

const REGLE = (
  <>
    Un lien de connexion vaut {DUREE_LIEN.libelle}, {DUREE_LIEN_ACHAT.libelle} après un achat, et ne sert qu’une fois{FINE}: ouvrez toujours le plus récent.
  </>
);

async function Contenu({ searchParams }: Pick<PageProps<"/connexion/lien">, "searchParams">) {
  const { u } = await searchParams;
  const lien = await lireLienConnexion(u);
  // Aucun jeton dans l'adresse (tapée à la main) : rien n'a été coupé, on ne le suppose pas (2026-11-13).
  const sansJeton = !(Array.isArray(u) ? u[0] : u);

  if (lien.etat !== "valide") {
    // Lien périmé : la connexion reprend où l'élève allait, et propose l'adresse utilisée sur cet appareil (`relance`).
    const nouveau =
      lien.etat === "perime" ? `/connexion?${new URLSearchParams({ ...(lien.suite !== "/" ? { suite: lien.suite } : {}), relance: "1" })}` : "/connexion";
    return (
      <>
        <EnTeteConnexion titre={lien.etat === "perime" ? "Ce lien ne fonctionne plus" : "Ce lien ne fonctionne pas"}>
          {lien.etat === "perime" ? "Il a expiré ou a déjà servi" : sansJeton ? `Ouvrez le lien reçu par ${EMAIL}` : "Votre messagerie l’a sans doute coupé"}
        </EnTeteConnexion>
        <CarteLienInvalide regle={REGLE}>
          <Link href={nouveau} className={buttonVariants({ size: "lg", className: "w-full" })}>
            <Mail data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Demander un nouveau lien
          </Link>
        </CarteLienInvalide>
      </>
    );
  }

  return (
    <>
      <EnTeteConnexion
        titre={
          <>
            Vous y êtes <span className="surligneur">presque</span>
          </>
        }
      >
        <PhraseAdresse avant="Connexion avec " adresse={lien.adresse} />
      </EnTeteConnexion>
      <Card className="gap-6 p-6 sm:p-8">
        <EtapesConnexion etape={3} />
        <div className="grid gap-3">
          <BoutonVerification href={lien.lien}>Me connecter</BoutonVerification>
          <p className="texte-meta text-center text-pretty text-ink-3">
            Ce n’est pas votre adresse{FINE}? Fermez cette page{FINE}: rien ne se passe sans ce clic.
          </p>
        </div>
      </Card>
    </>
  );
}

// Page d'arrivée du lien de connexion : le jeton n'est consommé qu'au clic de l'élève (les antivirus des messageries
// ouvrent les liens avant lui). Le serveur lit le jeton sans le consommer (lib/liens-publics.ts) : l'adresse du compte,
// masquée, avant d'entrer ; un lien périmé le dit tout de suite au lieu de laisser cliquer pour rien.
export default function PageLienConnexion({ searchParams }: PageProps<"/connexion/lien">) {
  return (
    <CadrePublic>
      <Suspense fallback={<SqueletteLien />}>
        <Contenu searchParams={searchParams} />
      </Suspense>
    </CadrePublic>
  );
}
