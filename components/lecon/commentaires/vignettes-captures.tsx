"use client";

import { ChevronLeft, ChevronRight, Expand, Shrink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { Dialog, DialogBody, DialogCloseIcon, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type CaptureAffichee = { id: string; url: string; largeur: number | null; hauteur: number | null };

// Hauteur des vignettes : 96 px ; leur largeur suit la forme de la capture, entre 64 et 200 px (recadrée au-delà).
const HAUTEUR = 96;
const largeurVignette = (c: CaptureAffichee) => (c.largeur && c.hauteur ? Math.round(Math.min(200, Math.max(64, (HAUTEUR * c.largeur) / c.hauteur))) : HAUTEUR);

// Captures jointes à un message (question, réponse, boîte de l'administration) : vignettes sous le texte, chacune ouvre
// la capture en grand dans une fenêtre, ajustée à l'écran ou en taille réelle (une capture de scénario se lit de près),
// avec Précédente et Suivante (et les flèches du clavier) quand le message en a plusieurs.
export function VignettesCaptures({ images, auteur, className }: { images: CaptureAffichee[]; auteur: string; className?: string }) {
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [tailleReelle, setTailleReelle] = useState(false);
  if (!images.length) return null;
  const alt = `Capture jointe par ${auteur}`;
  const courante = ouverte === null ? null : images[ouverte];
  const plusieurs = images.length > 1;
  const aller = (pas: number) => setOuverte((i) => (i === null ? i : (i + pas + images.length) % images.length));

  return (
    <>
      <ul aria-label={plusieurs ? `${images.length} captures jointes` : "Capture jointe"} className={cn("flex flex-wrap gap-2", className)}>
        {images.map((image, i) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => {
                setTailleReelle(false);
                setOuverte(i);
              }}
              aria-label={plusieurs ? `Agrandir la capture ${i + 1} sur ${images.length} de ${auteur}` : `Agrandir la capture de ${auteur}`}
              className="group/vignette relative block cursor-zoom-in overflow-hidden rounded-tuile border border-line bg-sunken shadow-pose transition-[border-color,box-shadow] duree-carte hover:border-control hover:shadow-repos"
              style={{ width: largeurVignette(image), height: HAUTEUR }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- lien signé de R2 redonné par /api/commentaires/images */}
              <img
                src={image.url}
                alt={plusieurs ? `${alt} (${i + 1} sur ${images.length})` : alt}
                width={image.largeur ?? undefined}
                height={image.hauteur ?? undefined}
                loading="lazy"
                decoding="async"
                className="size-full object-cover object-top transition-transform duree-carte group-hover/vignette:scale-[1.02] motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>

      <Dialog
        open={courante !== null}
        onOpenChange={(open) => {
          if (!open) setOuverte(null);
        }}
      >
        <DialogContent
          className="w-[min(1200px,calc(100%-24px))]"
          onKeyDown={(e) => {
            if (!plusieurs) return;
            if (e.key === "ArrowRight") aller(1);
            else if (e.key === "ArrowLeft") aller(-1);
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {alt}
              {plusieurs && ouverte !== null ? (
                <span className="donnee text-ink-3">
                  {ouverte + 1} / {images.length}
                </span>
              ) : null}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className={cn("bg-sunken p-3 sm:p-4", tailleReelle ? "overflow-auto" : "place-items-center")}>
            {courante ? (
              // eslint-disable-next-line @next/next/no-img-element -- même lien que la vignette, déjà chargé
              <img
                key={courante.id}
                src={courante.url}
                alt={plusieurs && ouverte !== null ? `${alt} (${ouverte + 1} sur ${images.length})` : alt}
                width={courante.largeur ?? undefined}
                height={courante.hauteur ?? undefined}
                className={cn(
                  "rounded-md bg-surface shadow-pose",
                  tailleReelle ? "max-w-none" : "h-auto max-h-[calc(100dvh-200px)] w-auto max-w-full object-contain",
                )}
              />
            ) : null}
          </DialogBody>
          <DialogFooter className="justify-between">
            <Toggle variant="outline" size="sm" pressed={tailleReelle} onPressedChange={setTailleReelle}>
              {tailleReelle ? <Shrink strokeWidth={1.75} aria-hidden="true" /> : <Expand strokeWidth={1.75} aria-hidden="true" />}
              Taille réelle
            </Toggle>
            {plusieurs ? (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => aller(-1)}>
                  <ChevronLeft strokeWidth={1.75} aria-hidden="true" />
                  Précédente
                </Button>
                <Button variant="outline" size="sm" onClick={() => aller(1)}>
                  Suivante
                  <ChevronRight strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </DialogFooter>
          <DialogCloseIcon />
        </DialogContent>
      </Dialog>
    </>
  );
}
