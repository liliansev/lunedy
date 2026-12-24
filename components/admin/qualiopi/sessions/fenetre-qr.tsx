"use client";

import { CircleAlert, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/admin/controles";
import { BoutonCopier } from "@/components/admin/copier";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { echecAction } from "@/lib/action-echouee";
import type { LienCreneau } from "@/lib/qualiopi/lien-emargement";
import { INSECABLE } from "@/lib/typographie";

export type ResultatLien = { ok: true; lien: LienCreneau } | { ok: false; erreur: string };

// QR code d'un créneau, à projeter ou à montrer : chaque stagiaire signe sur son téléphone, sans se connecter. Le lien
// se copie pour une classe virtuelle, ou s'ouvre sur l'appareil du formateur, qui passe de main en main. Le code reste
// noir sur blanc dans les deux thèmes : inversé, beaucoup d'appareils ne le lisent pas.
export function FenetreQr({ titre, ouverture, charger }: { titre: string; ouverture: string; charger: () => Promise<ResultatLien> }) {
  const [resultat, setResultat] = useState<ResultatLien | null>(null);
  useEffect(() => {
    let actif = true;
    charger()
      .catch((e: unknown) => ({ ok: false as const, erreur: echecAction("émargement, QR code", e) }))
      .then((r) => {
        if (actif) setResultat(r);
      });
    return () => {
      actif = false;
    };
    // Une seule lecture par ouverture : la fenêtre se démonte en se fermant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lien = resultat?.ok ? resultat.lien : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Signer par QR code</DialogTitle>
        <DialogDescription>{titre}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {resultat && !resultat.ok ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{resultat.erreur}</AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-lg border border-line bg-white">
              {lien ? (
                <svg
                  viewBox={`0 0 ${lien.qr.taille} ${lien.qr.taille}`}
                  role="img"
                  aria-label="QR code du lien de signature"
                  className="size-full"
                  shapeRendering="crispEdges"
                >
                  <path d={lien.qr.chemin} fill="#000" />
                </svg>
              ) : (
                <Skeleton className="size-full rounded-none" />
              )}
            </div>
            <p className="texte-meta text-center text-pretty text-ink-2">{ouverture}</p>
            <div className="flex min-w-0 items-center gap-1 rounded-lg border border-line bg-surface-2 py-1 pr-1 pl-3">
              <span className="donnee min-w-0 flex-1 truncate text-xs text-ink-2">{lien?.url ?? INSECABLE}</span>
              {lien ? <BoutonCopier valeur={lien.url} libelle="Copier le lien" confirmation="Lien copié." /> : null}
            </div>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Fermer</DialogClose>
        {lien ? (
          <a href={lien.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
            <ExternalLink strokeWidth={1.75} aria-hidden="true" />
            Signer sur cet appareil
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        ) : null}
      </DialogFooter>
    </>
  );
}
