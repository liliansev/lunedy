import { ArrowRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { EnTeteConnexion } from "@/components/auth/entete-connexion";
import { PiedCarte } from "@/components/auth/pied-carte";
import { LienContact, SiContact } from "@/components/contact";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PORTAIL_CREEM, portailStripe } from "@/lib/compte";
import { marque } from "@/lib/marque";
import { EMAIL, FINE } from "@/lib/typographie";

export const metadata: Metadata = { title: "Compte supprimé" };

// Arrivée après la suppression du compte (« Mon compte ») : publique, sous /connexion, puisque la session n'existe plus.
// Titre sans surligneur (une perte ne se célèbre pas). Les factures restent chez le prestataire de paiement (connexion
// par un lien envoyé à l'adresse du paiement, sans compte ici) : le seul endroit où l'ancien élève peut encore aller.
// `?factures=` (creem, stripe ou deux, posé par la suppression, lib/compte.ts) dit lequel ; sans lui, le portail Stripe
// de la marque s'il y en a un, comme avant Creem. Sans espace de facturation ni site (marque blanche, lib/marque.ts),
// les boutons correspondants disparaissent.
// Convention des liens externes : nouvel onglet = icône ExternalLink ; même onglet = flèche, comme une navigation.
export default function PageAuRevoir({ searchParams }: PageProps<"/connexion/au-revoir">) {
  return (
    <CadrePublic sansAide>
      <EnTeteConnexion titre="Votre compte est supprimé">Merci d’avoir suivi nos formations</EnTeteConnexion>
      <Card className="gap-0 py-0">
        <Suspense fallback={<Skeleton className="m-6 h-40 sm:m-8" />}>
          <Suite searchParams={searchParams} />
        </Suspense>
        <SiContact>
          <PiedCarte>
            Une erreur, ou envie de revenir{FINE}? Écrivez à <LienContact className="lien" />.
          </PiedCarte>
        </SiContact>
      </Card>
    </CadrePublic>
  );
}

async function Suite({ searchParams }: Pick<PageProps<"/connexion/au-revoir">, "searchParams">) {
  const { factures } = await searchParams;
  const stripe = portailStripe();
  const espaces = [factures === "creem" || factures === "deux" ? PORTAIL_CREEM : null, stripe && factures !== "creem" ? stripe : null].filter(
    (e) => e !== null,
  );
  return (
    <div className="grid gap-6 p-6 sm:p-8">
      <p className="text-pretty text-ink-2">
        Vos accès, votre progression et vos notes sont effacés{FINE}; un dernier {EMAIL} le confirme.
        {espaces.length ? " Vos factures restent consultables dans votre espace de facturation." : null}
      </p>
      {espaces.length || marque.site ? (
        <div className="grid gap-2">
          {espaces.map((espace, i) => (
            <a
              key={espace}
              href={espace}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}
            >
              {espaces.length > 1 ? (i === 0 ? "Factures de mes achats récents" : "Factures de mes achats précédents") : "Ouvrir mes factures"}
              <ExternalLink data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          ))}
          {marque.site ? (
            <a href={marque.site.url} className={buttonVariants({ variant: "ghost", size: "lg", className: "w-full" })}>
              Retour sur {marque.site.hote}
              <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
