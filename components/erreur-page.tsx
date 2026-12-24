"use client";

import { ArrowLeft, Hash, Mail, RotateCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { BoutonCopier } from "@/components/admin/copier";
import { LienContact, useContact } from "@/components/contact";
import { CarteEtat, RETOUR_ACCUEIL } from "@/components/page-introuvable";
import { Button, buttonVariants } from "@/components/ui/button";
import { FINE, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Référence de l'erreur côté serveur (empreinte `digest` que Next écrit aussi dans le journal du serveur) ; absente pour
// une erreur née dans le navigateur.
function referenceDe(error: unknown) {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest ? digest : null;
}

// « 14 h 32 », à l'heure de l'appareil
function heure(date: Date) {
  return `${date.getHours()}${INSECABLE}h${INSECABLE}${String(date.getMinutes()).padStart(2, "0")}`;
}

// Contenu commun des limites d'erreur (error.tsx), dans la direction C : la carte d'état de la page introuvable, son
// fil arrêté au nœud courant (point d'exclamation jaune sur la scène), une phrase, « Réessayer » (action principale)
// et une sortie vers l'accueil de l'espace, l'erreur gardée dans la console. L'espace se déduit de l'adresse.
// Le pied donne de quoi retrouver l'erreur : sa référence en mono (le `digest` du journal du serveur) avec « Copier »,
// et l'heure ; l'élève la cite au support, l'administration la cherche dans le journal.
// `pleinePage` : l'erreur racine remplace le layout de l'espace, donc la navigation ; le cadre des pages publiques
// (logo, grille douce, pied légal) s'ajoute. Dans un espace, le fond reste celui de l'application (pas de grille).
export function ErreurPage({ error, retry, pleinePage = false }: { error: unknown; retry: () => void; pleinePage?: boolean }) {
  const admin = usePathname().startsWith("/admin");
  // L'admin garde la taille de ses boutons (32 px), comme sa page introuvable ; même dessin que l'espace élève. Taille
  // donnée ici plutôt que par components/admin/controles : toutes les pages chargent celle-ci (app/global-error.tsx),
  // elle reste donc légère.
  const taille = admin ? "sm" : "default";
  const reference = referenceDe(error);
  const contact = useContact();
  // Heure de l'affichage de l'erreur, celle à chercher dans le journal
  const [survenue] = useState(() => new Date());

  useEffect(() => {
    console.error(error);
  }, [error]);

  const referenceCopiable = reference ? (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      <code className="donnee min-w-0 break-all text-ink">{reference}</code>
      <BoutonCopier valeur={reference} libelle="Copier la référence de l’erreur" confirmation="Référence copiée." className="-my-1" />
    </span>
  ) : null;
  const moment = (
    <time dateTime={survenue.toISOString()} className="donnee" suppressHydrationWarning>
      {heure(survenue)}
    </time>
  );

  const carte = (
    <CarteEtat
      variante="arret"
      titre="Cette page n’a pas pu s’afficher"
      iconeAide={admin && reference ? Hash : Mail}
      actions={
        <>
          <Button size={taille} onClick={retry}>
            <RotateCw strokeWidth={1.75} aria-hidden="true" />
            Réessayer
          </Button>
          <Link href={admin ? "/admin" : RETOUR_ACCUEIL.href} className={buttonVariants({ variant: "outline", size: taille })}>
            <ArrowLeft strokeWidth={1.75} aria-hidden="true" />
            {admin ? "Retour à l’administration" : RETOUR_ACCUEIL.libelle}
          </Link>
        </>
      }
      aide={
        admin ? (
          reference ? (
            <>
              Référence {referenceCopiable} à {moment}, dans le journal du serveur.
            </>
          ) : (
            <>
              Erreur dans le navigateur à {moment}
              {FINE}: le détail est dans sa console.
            </>
          )
        ) : contact || reference ? (
          <>
            {contact ? (
              <>
                Si cela continue, écrivez à <LienContact className="lien" />
                {reference ? ` en citant cette référence${FINE}: ` : "."}
              </>
            ) : (
              `Référence de l’erreur${FINE}: `
            )}
            {referenceCopiable}
          </>
        ) : null
      }
    >
      Réessayez dans un instant.
    </CarteEtat>
  );

  if (pleinePage)
    return (
      <CadrePublic accueil={admin ? "/admin" : "/"} sansAide>
        {carte}
      </CadrePublic>
    );

  // Hauteur de l'écran moins ce qui entoure la page : le panneau de l'admin, ou les barres et la bande de l'espace élève.
  return (
    <main className={cn("grid place-items-center px-4 py-page", admin ? "min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau" : "min-h-ecran-eleve")}>
      {carte}
    </main>
  );
}
