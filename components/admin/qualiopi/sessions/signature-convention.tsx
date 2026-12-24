"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Download, Send, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { toast } from "@ui-sdk/react/toast";
import { annulerDemandeSignature, envoyerASigner, relancerSignataire, signerPourOrganisme } from "@/app/(admin)/admin/sessions/actions";
import { Button, Input } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { Signature } from "@/components/icones";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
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
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE } from "@/lib/typographie";
import { contresignerSchema, demanderSignatureSchema } from "@/lib/validations/qualiopi";

export type SignatureLigne = {
  id: string;
  modele: "convention" | "contrat";
  statut: "ENVOYEE" | "SIGNEE_CLIENT" | "COMPLETE" | "ANNULEE";
  nom: string;
  email: string;
  // « le 24 décembre 2026 »
  envoyeLe: string | null;
  relanceLe: string | null;
  consulteLe: string | null;
  clientSigneLe: string | null;
  organismeSigneLe: string | null;
};

type Props = {
  inscriptionId: string;
  modele: "convention" | "contrat";
  signature: SignatureLigne | null;
  representant: { nom: string; qualite: string };
  signataire: { nom: string; qualite: string; email: string };
  abandon: boolean;
};

const parti = (r: { email: string; envoye: boolean }, quoi: string) =>
  toast.success(r.envoye ? `${quoi} à ${r.email}.` : `${EMAIL.replace("e", "E")} écrit dans la console du serveur (aucun service d’envoi en développement).`);

// Signature en ligne d'une convention ou d'un contrat, sous son lien de téléchargement : envoyer, relancer, signer pour
// l'organisme, annuler. Le document envoyé est figé : pour le corriger, on annule et on renvoie.
export function SignatureEnLigne({ inscriptionId, modele, signature: s, representant, signataire, abandon }: Props) {
  const router = useRouter();
  const [fenetre, setFenetre] = useState<"envoyer" | "signer" | "annuler" | null>(null);
  const [relance, relancer] = useTransition();
  const fermer = () => setFenetre(null);
  const fait = () => {
    fermer();
    router.refresh();
  };
  const contrat = modele === "contrat";

  function envoyerRelance(id: string) {
    relancer(async () => {
      const r = await relancerSignataire({ id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("signature en ligne, relance", e) }));
      if (!r.ok) return void toast.error(r.erreur);
      parti(r.donnees, "Relance envoyée");
      router.refresh();
    });
  }

  const annuler = (
    <Button type="button" variant="ghost" onClick={() => setFenetre("annuler")}>
      <Undo2 strokeWidth={1.75} aria-hidden="true" />
      {s?.statut === "COMPLETE" ? "Remplacer" : "Annuler l’envoi"}
    </Button>
  );

  return (
    <div className="grid gap-2 pb-2">
      {s ? (
        <>
          <Etat ton={s.statut === "COMPLETE" ? "succes" : "attention"} multiligne detail={detailSignature(s)}>
            {s.statut === "COMPLETE"
              ? `${contrat ? "Signé" : "Signée"} des deux parties`
              : s.statut === "SIGNEE_CLIENT"
                ? "À signer pour l’organisme"
                : "En attente de signature"}
          </Etat>
          <div className="flex flex-wrap items-center gap-2">
            {s.statut === "SIGNEE_CLIENT" ? (
              <Button type="button" onClick={() => setFenetre("signer")}>
                <Signature aria-hidden="true" />
                Signer pour l’organisme
              </Button>
            ) : null}
            {s.statut === "ENVOYEE" ? (
              <Button type="button" variant="outline" chargement={relance} onClick={() => envoyerRelance(s.id)}>
                <Send strokeWidth={1.75} aria-hidden="true" />
                Relancer
              </Button>
            ) : null}
            {annuler}
          </div>
        </>
      ) : abandon ? null : (
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setFenetre("envoyer")}>
          <Signature aria-hidden="true" />
          Faire signer en ligne
        </Button>
      )}

      <Dialog open={fenetre === "envoyer"} onOpenChange={(o) => !o && fermer()}>
        <DialogContent>
          {fenetre === "envoyer" ? <Envoyer inscriptionId={inscriptionId} contrat={contrat} signataire={signataire} fait={fait} /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={fenetre === "signer"} onOpenChange={(o) => !o && fermer()}>
        <DialogContent>
          {fenetre === "signer" && s ? (
            <Contresigner id={s.id} inscriptionId={inscriptionId} contrat={contrat} par={s} representant={representant} fait={fait} />
          ) : null}
        </DialogContent>
      </Dialog>
      {s ? <ConfirmerAnnulation s={s} contrat={contrat} ouvert={fenetre === "annuler"} fermer={fermer} fait={fait} /> : null}
    </div>
  );
}

function detailSignature(s: SignatureLigne) {
  if (s.statut === "COMPLETE") return `${s.nom}, puis l’organisme ${s.organismeSigneLe}`;
  if (s.statut === "SIGNEE_CLIENT") return `${s.nom} a signé ${s.clientSigneLe}`;
  const envoi = s.relanceLe ? `relancé ${s.relanceLe}` : s.envoyeLe ? `envoyé ${s.envoyeLe}` : "envoi non confirmé, relancez";
  return `${s.email}, ${envoi}, ${s.consulteLe ? "document ouvert" : "pas encore ouvert"}`;
}

type FormulaireEnvoi = z.input<typeof demanderSignatureSchema>;

function Envoyer({
  inscriptionId,
  contrat,
  signataire,
  fait,
}: {
  inscriptionId: string;
  contrat: boolean;
  signataire: { nom: string; qualite: string; email: string };
  fait: () => void;
}) {
  const form = useForm<FormulaireEnvoi, unknown, z.output<typeof demanderSignatureSchema>>({
    resolver: zodResolver(demanderSignatureSchema),
    defaultValues: { inscriptionId, nom: signataire.nom, qualite: signataire.qualite, email: signataire.email },
  });
  const { errors, isSubmitting } = form.formState;

  // Hors d'un <form> : la fenêtre vit dans celui de la fiche, et React y ferait remonter l'envoi
  const envoyer = form.handleSubmit(async (valeurs) => {
    const r = await envoyerASigner(valeurs).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("signature en ligne, envoi", e) }));
    if (!r.ok) return form.setError("root", { message: r.erreur });
    parti(r.donnees, contrat ? "Contrat envoyé" : "Convention envoyée");
    fait();
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{contrat ? "Faire signer le contrat" : "Faire signer la convention"}</DialogTitle>
        <DialogDescription>Le signataire reçoit un lien personnel</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom du signataire</FieldLabel>
          <Input data-icone="personne" autoComplete="off" {...form.register("nom")} />
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        {contrat ? null : (
          <Field invalid={errors.qualite ? true : undefined} className="gap-1.5">
            <FieldLabel>Qualité (facultatif)</FieldLabel>
            <Input autoComplete="off" {...form.register("qualite")} />
            <FieldDescription>Ex.{FINE}: directrice des ressources humaines</FieldDescription>
            <FieldError match>{errors.qualite?.message}</FieldError>
          </Field>
        )}
        <Field invalid={errors.email ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse {EMAIL}</FieldLabel>
          <Input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} {...form.register("email")} />
          <FieldError match>{errors.email?.message}</FieldError>
        </Field>
        <p className="texte-meta text-pretty text-ink-3">
          Le document part tel qu’il est enregistré et ne change plus. Pour le corriger, annulez puis renvoyez-le.
        </p>
        <Erreur message={errors.root?.message} />
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="button" chargement={isSubmitting} onClick={() => void envoyer()}>
          Envoyer
        </Button>
      </DialogFooter>
    </>
  );
}

function Contresigner({
  id,
  inscriptionId,
  contrat,
  par,
  representant,
  fait,
}: {
  id: string;
  inscriptionId: string;
  contrat: boolean;
  par: SignatureLigne;
  representant: { nom: string; qualite: string };
  fait: () => void;
}) {
  const form = useForm<z.input<typeof contresignerSchema>, unknown, z.output<typeof contresignerSchema>>({
    resolver: zodResolver(contresignerSchema),
    defaultValues: { id, nom: representant.nom, qualite: representant.qualite, trace: "" },
  });
  const { errors, isSubmitting, isSubmitted } = form.formState;

  const signer = form.handleSubmit(async (valeurs) => {
    const r = await signerPourOrganisme(valeurs).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("signature en ligne, organisme", e) }));
    if (!r.ok) return form.setError("root", { message: r.erreur });
    const quoi = contrat ? "Contrat signé" : "Convention signée";
    if (r.donnees.remis) toast.success(`${quoi}. Exemplaire envoyé à ${r.donnees.email}.`);
    else toast.warning(`${quoi}, mais l’exemplaire n’a pas pu être envoyé à ${r.donnees.email}. Téléchargez-le et transmettez-le.`);
    fait();
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Signer pour l’organisme</DialogTitle>
        <DialogDescription>
          {par.nom} a signé {par.clientSigneLe}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Button
          variant="outline"
          className="justify-self-start"
          render={<a href={`/api/qualiopi/inscriptions/${inscriptionId}/convention`} target="_blank" rel="noopener noreferrer" />}
        >
          <Download strokeWidth={1.75} aria-hidden="true" />
          {contrat ? "Relire le contrat" : "Relire la convention"}
          <span className="sr-only"> (nouvel onglet)</span>
        </Button>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
            <FieldLabel>Votre nom</FieldLabel>
            <Input data-icone="personne" autoComplete="name" {...form.register("nom")} />
            <FieldError match>{errors.nom?.message}</FieldError>
          </Field>
          <Field invalid={errors.qualite ? true : undefined} className="gap-1.5">
            <FieldLabel>Votre qualité</FieldLabel>
            <Input autoComplete="organization-title" {...form.register("qualite")} />
            <FieldError match>{errors.qualite?.message}</FieldError>
          </Field>
        </div>
        <PaveSignature
          disabled={isSubmitting}
          libelle="Signature pour l’organisme"
          onChange={(trace) => form.setValue("trace", trace ?? "", { shouldValidate: isSubmitted })}
        />
        <Erreur message={errors.trace?.message ?? errors.root?.message} />
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="button" chargement={isSubmitting} onClick={() => void signer()}>
          Signer
        </Button>
      </DialogFooter>
    </>
  );
}

function ConfirmerAnnulation({
  s,
  contrat,
  ouvert,
  fermer,
  fait,
}: {
  s: SignatureLigne;
  contrat: boolean;
  ouvert: boolean;
  fermer: () => void;
  fait: () => void;
}) {
  const [enCours, demarrer] = useTransition();
  const signee = s.statut !== "ENVOYEE";
  const nom = contrat ? "ce contrat" : "cette convention";
  function confirmer() {
    demarrer(async () => {
      const r = await annulerDemandeSignature({ id: s.id }).catch((e: unknown) => ({
        ok: false as const,
        erreur: echecAction("signature en ligne, annulation", e),
      }));
      if (!r.ok) return void toast.error(r.erreur);
      toast(signee ? "Demande annulée. Les signatures restent archivées." : "Demande annulée. Le lien ne fonctionne plus.");
      fait();
    });
  }
  return (
    <AlertDialog open={ouvert} onOpenChange={(o, details) => (enCours ? details.cancel() : !o && fermer())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Undo2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>{s.statut === "COMPLETE" ? `Remplacer ${nom} ?` : `Annuler l’envoi de ${nom} ?`}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            {s.statut === "COMPLETE"
              ? "Le document est signé des deux parties. Il restera au dossier d’audit comme exemplaire remplacé, et il faudra faire signer le nouveau."
              : signee
                ? `${s.nom} a déjà signé. Il faudra lui envoyer un nouveau document à signer.`
                : `Le lien envoyé à ${s.email} ne fonctionnera plus. Vous pourrez renvoyer un document corrigé.`}
          </AlertDialogDescription>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" type="button" />} disabled={enCours}>
            Garder
          </AlertDialogClose>
          <Button type="button" variant="destructive" chargement={enCours} onClick={confirmer}>
            {s.statut === "COMPLETE" ? "Remplacer" : "Annuler l’envoi"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Erreur({ message }: { message?: string }) {
  return message ? (
    <Alert variant="erreur">
      <CircleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  ) : null;
}
