"use client";

import { House, LogIn, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LienContact, SiContact } from "@/components/contact";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EMAIL, FINE, INSECABLE } from "@/lib/typographie";

// Toutes les 2 s, 20 fois au plus (40 s) : la confirmation du paiement arrive en général en quelques secondes, et le
// prestataire la renvoie 30 s après un premier échec.
const INTERVALLE_MS = 2000;
const ESSAIS = 20;

// Page de bienvenue de qui revient du paiement avant que le webhook ait ouvert son accès : la page se
// relit (router.refresh, le serveur cherche l'accès de cette session de paiement) jusqu'à ce qu'il apparaisse ; le
// serveur remplace alors ce composant par « Votre accès est ouvert ». Après 20 essais, le repli dit ce que la page sait
// (la confirmation n'est pas encore là), une seule fois, avec la suite : l'e-mail « Accès ouvert » et le contact. Actions
// empilées en pleine largeur, comme toutes celles des pages publiques. À poser dans une zone aria-live de la page, qui
// reste en place quand l'accès s'ouvre (les lecteurs d'écran entendent alors le changement).
// `sansSession` : acheteur qui n'est pas connecté ; le repli le mène à la connexion, l'accueil lui étant fermé.
export function AttenteAcces({ sansSession = false }: { sansSession?: boolean }) {
  const router = useRouter();
  const [essais, setEssais] = useState(0);
  const epuise = essais >= ESSAIS;

  useEffect(() => {
    if (epuise) return;
    const minuteur = setTimeout(() => {
      setEssais((n) => n + 1);
      router.refresh();
    }, INTERVALLE_MS);
    return () => clearTimeout(minuteur);
  }, [essais, epuise, router]);

  if (!epuise) {
    return (
      <p className="flex items-center gap-3 font-semibold text-ink">
        <Spinner className="size-[18px]" />
        Ouverture de votre accès…
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      <Alert variant="attention">
        <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
        <AlertTitle>Nous n’avons pas encore la confirmation du paiement</AlertTitle>
        <AlertDescription>
          {/* Sans session, la page dit déjà, sous ces boutons, que le lien arrivera dans cet e-mail. */}
          {sansSession ? (
            <>Votre accès s’ouvrira dès qu’elle arrive.</>
          ) : (
            <>
              Votre accès s’ouvrira dès qu’elle arrive, et l’{EMAIL} «{FINE}Accès ouvert{FINE}» vous préviendra.
            </>
          )}
          <SiContact>
            {" "}
            Rien après 10{INSECABLE}minutes{FINE}? Écrivez à <LienContact />.
          </SiContact>
        </AlertDescription>
      </Alert>
      <div className="grid gap-2">
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => {
            setEssais(0);
            router.refresh();
          }}
        >
          <RefreshCw data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Vérifier à nouveau
        </Button>
        {sansSession ? (
          <Link href="/connexion" className={buttonVariants({ variant: "ghost", size: "lg", className: "w-full" })}>
            <LogIn data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Aller à la connexion
          </Link>
        ) : (
          <Link href="/" className={buttonVariants({ variant: "ghost", size: "lg", className: "w-full" })}>
            <House data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Aller à l’accueil
          </Link>
        )}
      </div>
    </div>
  );
}
