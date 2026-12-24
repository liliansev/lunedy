"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Bold, CircleAlert, Eye, Italic, Link2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { z } from "zod";
import { apercuEmailEleve, ecrireEleve } from "@/app/(admin)/admin/eleves/[id]/email";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { EMAIL, FINE } from "@/lib/typographie";
import { type EcrireEleveInput, ecrireEleveSchema, MESSAGE_EMAIL_MAX, OBJET_EMAIL_MAX } from "@/lib/validations/eleves";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

type Eleve = { id: string; nom: string; email: string };
type Sortie = z.output<typeof ecrireEleveSchema>;

// « Écrire à l'élève » (menu « … » de sa fiche, 2026-12-19) : objet et message en Markdown réduit, aperçu rendu par le
// serveur au prénom de l'élève, essai à l'administrateur, puis envoi par Resend (app/(admin)/admin/eleves/[id]/email.ts).
// La fenêtre ne se ferme pas pendant un envoi ; le brouillon reste tant que l'e-mail n'est pas parti.
export function FenetreEcrire({ eleve, ouvert, fermer }: { eleve: Eleve; ouvert: boolean; fermer: () => void }) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(v, details) => (!v && enEnvoi.current ? details.cancel() : !v && fermer())}>
      <DialogContent className="w-[min(640px,calc(100%-24px))]">
        <FormulaireEcrire
          eleve={eleve}
          verrouiller={(v) => {
            enEnvoi.current = v;
          }}
          fermer={fermer}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireEcrire({ eleve, verrouiller, fermer }: { eleve: Eleve; verrouiller: (v: boolean) => void; fermer: () => void }) {
  const router = useRouter();
  const prenom = eleve.nom.trim().split(/\s+/)[0] || eleve.nom;
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState<"essai" | "eleve" | null>(null);
  const [apercu, setApercu] = useState<{ sujet: string; html: string } | null>(null);
  const [apercuEnCours, demarrerApercu] = useTransition();
  const form = useForm<EcrireEleveInput, unknown, Sortie>({
    resolver: zodResolver(ecrireEleveSchema),
    defaultValues: { userId: eleve.id, objet: "", message: "", essai: false },
  });
  const { errors } = form.formState;
  const effacerErreur = () => setErreurServeur(null);
  const idMessage = useId();

  // Mise en forme sans connaître la syntaxe : le texte choisi est entouré, la saisie reprend au même endroit
  function entourer(avant: string, apres: string) {
    const zone = document.getElementById(idMessage);
    if (!(zone instanceof HTMLTextAreaElement)) return;
    const { selectionStart: debut, selectionEnd: fin, value } = zone;
    const choisi = value.slice(debut, fin);
    form.setValue("message", `${value.slice(0, debut)}${avant}${choisi}${apres}${value.slice(fin)}`, { shouldDirty: true });
    effacerErreur();
    requestAnimationFrame(() => {
      zone.focus();
      zone.setSelectionRange(debut + avant.length, debut + avant.length + choisi.length);
    });
  }

  function montrerApercu() {
    const { objet, message } = form.getValues();
    demarrerApercu(async () => {
      try {
        const r = await apercuEmailEleve({ userId: eleve.id, objet, message });
        if (!r.ok) return void toast.error(r.erreur);
        setApercu(r.donnees);
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const envoyer = (essai: boolean) =>
    form.handleSubmit(async (valeurs) => {
      setErreurServeur(null);
      setEnvoi(essai ? "essai" : "eleve");
      verrouiller(true);
      try {
        const r = await ecrireEleve({ ...valeurs, essai });
        if (!r.ok) return setErreurServeur(r.erreur);
        if (r.donnees.essai) return void toast.success(`Essai envoyé à ${r.donnees.a}.`);
        fermer();
        form.reset({ userId: eleve.id, objet: "", message: "", essai: false });
        setApercu(null);
        toast.success(`Envoyé à ${r.donnees.a}.`);
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        setErreurServeur(ERREUR_RESEAU);
      } finally {
        verrouiller(false);
        setEnvoi(null);
      }
    });

  return (
    <form onSubmit={envoyer(false)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Écrire à {eleve.nom}</DialogTitle>
        <DialogDescription>Ses réponses arrivent à l’adresse de contact</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.objet ? true : undefined} className="gap-1.5">
          <FieldLabel>Objet</FieldLabel>
          <Input autoComplete="off" maxLength={OBJET_EMAIL_MAX} {...form.register("objet", { onChange: effacerErreur })} />
          <FieldError match>{errors.objet?.message}</FieldError>
        </Field>
        <Field invalid={errors.message ? true : undefined} className="gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <FieldLabel>Message</FieldLabel>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Gras" onClick={() => entourer("**", "**")}>
                <Bold strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Italique" onClick={() => entourer("*", "*")}>
                <Italic strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Lien" onClick={() => entourer("[", "](https://)")}>
                <Link2 strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => entourer("{{prenom}}", "")}>
                Prénom
              </Button>
            </div>
          </div>
          <Textarea rows={9} maxLength={MESSAGE_EMAIL_MAX} id={idMessage} {...form.register("message", { onChange: effacerErreur })} />
          <FieldDescription>
            L’aperçu montre l’{EMAIL} tel que {prenom} le recevra
          </FieldDescription>
          <FieldError match>{errors.message?.message}</FieldError>
        </Field>
        <div className="grid gap-2">
          <Button type="button" variant="outline" className="justify-self-start" chargement={apercuEnCours} onClick={montrerApercu}>
            <Eye strokeWidth={1.75} aria-hidden="true" />
            {apercu ? "Mettre l’aperçu à jour" : `Aperçu de l’${EMAIL}`}
          </Button>
          {apercu ? (
            <div className="grid gap-1.5 overflow-hidden rounded-lg border border-line">
              <p className="texte-meta border-b border-line bg-surface-2 px-3 py-2 dark:bg-hover">
                <span className="text-ink-3">Objet{FINE}: </span>
                <span className="font-medium text-ink">{apercu.sujet}</span>
              </p>
              {/* Rendu réel de l'e-mail, isolé de la page */}
              <iframe title={`Aperçu de l’${EMAIL}`} sandbox="" srcDoc={apercu.html} className="h-[420px] w-full bg-white" />
            </div>
          ) : null}
        </div>
        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={envoi !== null} />}>Annuler</DialogClose>
        <Button type="button" variant="outline" chargement={envoi === "essai"} disabled={envoi !== null} onClick={envoyer(true)}>
          M’envoyer un essai
        </Button>
        <Button type="submit" chargement={envoi === "eleve"} disabled={envoi !== null}>
          Envoyer à {prenom}
        </Button>
      </DialogFooter>
    </form>
  );
}
