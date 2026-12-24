"use client";

import { CalendarDays, CalendarSync, Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { changerAdresseAbonnement } from "@/app/(eleve)/evenements/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { FINE, guillemets } from "@/lib/typographie";

// Adresses d'abonnement : webcal:// ouvre Apple Calendrier ou Outlook sur l'ordinateur ; Google Agenda ajoute un agenda
// par son adresse (paramètre cid). L'adresse https reste celle à coller dans les autres agendas.
const adresseWebcal = (adresse: string) => adresse.replace(/^https?:/, "webcal:");
const adresseGoogle = (adresse: string) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(adresseWebcal(adresse))}`;

// Fenêtre « Ajouter les lives à mon agenda » (E-45 ; nommée « S'abonner à tous les lives » jusqu'au 2026-12-05 : depuis
// que l'accès aux lives se vend au mois, « s'abonner » se lisait comme un achat) : le bouton dit ce qu'il fait. Deux raccourcis (Apple Calendrier ou
// Outlook, Google Agenda), l'adresse dans un champ en lecture seule avec « Copier » pour les autres agendas, et en
// pied « Créer une nouvelle adresse » : le flux change d'adresse et l'ancienne cesse de fonctionner (rien à voir avec
// l'adresse e-mail, d'où le mot « nouvelle » et l'icône de renouvellement). Ouverte par le bouton de l'en-tête de la
// page des lives : le menu « Ajouter à l'agenda » d'un live ne la propose plus (une seule entrée).
export function FenetreAbonnement({ adresse, ouvert, onOuvertChange }: { adresse: string; ouvert: boolean; onOuvertChange: (ouvert: boolean) => void }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [copie, setCopie] = useState<"non" | "ok" | "refus">("non");
  const [confirmer, setConfirmer] = useState(false);
  const [renouvelee, setRenouvelee] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function copier() {
    navigator.clipboard.writeText(adresse).then(
      () => {
        setCopie("ok");
        setTimeout(() => setCopie("non"), 2500);
      },
      () => {
        // Copie refusée (navigateur, permissions) : l'adresse est sélectionnée pour une copie à la main.
        setCopie("refus");
        champ.current?.select();
      },
    );
  }

  function changer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await changerAdresseAbonnement();
        if (!r.ok) return setErreur(r.erreur);
        setConfirmer(false);
        setRenouvelee(true);
        setCopie("non");
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur("Le changement n’a pas abouti. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        onOuvertChange(o);
        if (!o) {
          setRenouvelee(false);
          setCopie("non");
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajouter les lives à mon agenda</DialogTitle>
          <DialogDescription>Votre agenda se met à jour tout seul</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {renouvelee ? (
            <Alert variant="succes" role="status">
              <Check strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>Nouvelle adresse créée. L’ancienne ne fonctionne plus{FINE}: ajoutez celle-ci à vos agendas.</AlertDescription>
            </Alert>
          ) : null}
          {/* Une colonne : en deux, « Apple Calendrier ou Outlook » débordait de sa cellule */}
          <div className="grid gap-2">
            <a href={adresseWebcal(adresse)} className={buttonVariants({ variant: "outline", className: "w-full justify-start" })}>
              <CalendarDays strokeWidth={1.75} aria-hidden="true" />
              Apple Calendrier ou Outlook
            </a>
            <a
              href={adresseGoogle(adresse)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", className: "w-full justify-start" })}
            >
              <CalendarDays strokeWidth={1.75} aria-hidden="true" />
              Google Agenda
              <span className="sr-only"> (nouvel onglet)</span>
              <ExternalLink className="ml-auto size-3.5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
          <Field className="gap-1.5">
            <FieldLabel>Adresse de l’abonnement</FieldLabel>
            <InputGroup>
              <InputGroupInput
                ref={champ}
                readOnly
                value={adresse}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-[0.8125rem] pointer-coarse:text-base"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="sm" onClick={copier} className="h-8 px-2.5">
                  {copie === "ok" ? (
                    <Check className="text-success-text" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Copy strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {copie === "ok" ? "Copiée" : "Copier"}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <FieldDescription>
              {copie === "refus"
                ? `Copie refusée par le navigateur${FINE}: l’adresse est sélectionnée, copiez-la à la main`
                : `Autre agenda${FINE}: ajoutez un agenda ${guillemets("à partir d’une URL")} et collez cette adresse personnelle`}
            </FieldDescription>
            <span role="status" className="sr-only">
              {copie === "ok" ? "Adresse copiée." : ""}
            </span>
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" className="mr-auto" onClick={() => setConfirmer(true)}>
            <RefreshCw strokeWidth={1.75} aria-hidden="true" />
            Créer une nouvelle adresse
          </Button>
          <DialogClose render={<Button variant="outline" />}>Fermer</DialogClose>
        </DialogFooter>

        <AlertDialog
          open={confirmer}
          onOpenChange={(o, details) => {
            if (enCours) return details.cancel();
            setConfirmer(o);
            setErreur(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia>
                <RefreshCw strokeWidth={1.75} aria-hidden="true" />
              </AlertDialogMedia>
              <AlertDialogTitle>Créer une nouvelle adresse d’abonnement{FINE}?</AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogBody>
              <AlertDialogDescription>
                L’ancienne adresse cessera de fonctionner tout de suite{FINE}: les agendas qui l’utilisent ne recevront plus les lives, il faudra y ajouter la
                nouvelle. Utile si vous l’avez partagée par erreur.
              </AlertDialogDescription>
              {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
            </AlertDialogBody>
            <AlertDialogFooter>
              <AlertDialogClose disabled={enCours} render={<Button variant="ghost" />}>
                Annuler
              </AlertDialogClose>
              <Button chargement={enCours} onClick={changer}>
                Créer une nouvelle adresse
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

// « Ajouter à mon agenda » : ouvre la fenêtre d'abonnement. Bouton secondaire nommé, dans l'en-tête de la page
// des lives (2026-11-13 : il était un bouton icône dans la barre d'outils, qu'il fallait deviner).
export function BoutonAbonnement({ adresse }: { adresse: string }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant="outline" className="@max-[559px]:size-11 @max-[559px]:p-0" onClick={() => setOuvert(true)}>
        <CalendarSync strokeWidth={1.75} aria-hidden="true" />
        <span className="@max-[559px]:sr-only">Ajouter à mon agenda</span>
      </Button>
      <FenetreAbonnement adresse={adresse} ouvert={ouvert} onOuvertChange={setOuvert} />
    </>
  );
}
