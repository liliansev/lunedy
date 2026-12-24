"use client";

import { ArrowRight } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { SqueletteEnTete } from "@/components/auth/entete-connexion";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

// Aux dimensions des pages de lien (connexion, adresse, désabonnement) : titre et phrase, puis la carte (fil ou ligne
// d'explication, bouton).
export function SqueletteLien() {
  return (
    <>
      <p role="status" className="sr-only">
        Chargement…
      </p>
      <SqueletteEnTete />
      <Card className="gap-6 p-6 sm:p-8" aria-hidden="true">
        <Skeleton className="h-[42px] w-full" />
        <Skeleton className="h-12 w-full rounded-full" />
      </Card>
    </>
  );
}

// Le bouton qui consomme le jeton (« Me connecter », « Confirmer cette adresse ») : un lien vers la vérification de
// Better-Auth, qui redirige ensuite. Au clic, un anneau dit que la demande est en route (la page suivante met un instant
// à venir), et un second clic ne part pas. Retour arrière depuis le cache du navigateur (bfcache) : la page revient telle
// qu'elle était quittée, anneau compris ; on le retire.
export function BoutonVerification({ href, children }: { href: string; children: ReactNode }) {
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    const auRetour = (evenement: PageTransitionEvent) => {
      if (evenement.persisted) setEnCours(false);
    };
    window.addEventListener("pageshow", auRetour);
    return () => window.removeEventListener("pageshow", auRetour);
  }, []);

  return (
    <a
      href={href}
      onClick={(evenement) => {
        if (enCours) evenement.preventDefault();
        else setEnCours(true);
      }}
      aria-busy={enCours || undefined}
      aria-disabled={enCours || undefined}
      className={buttonVariants({ size: "lg", className: "w-full" })}
    >
      {enCours ? <Spinner data-icon="inline-start" /> : null}
      {children}
      <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
    </a>
  );
}
