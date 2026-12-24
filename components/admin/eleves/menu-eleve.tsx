"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Mail, MoreHorizontal, Pencil, Trash2, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { modifierEleve, supprimerEleve } from "@/app/(admin)/admin/actions";
import { Button, Input } from "@/components/admin/controles";
import { FenetreEcrire } from "@/components/admin/eleves/ecrire-eleve";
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
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { EMAIL, FINE, guillemets, nomCite } from "@/lib/typographie";
import { type ModifierEleveInput, modifierEleveSchema, type SupprimerEleveInput, supprimerEleveSchema } from "@/lib/validations/eleves";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

type Eleve = { id: string; nom: string; email: string };

// Menu « … » en tête de la fiche d'un élève. « Écrire à l'élève » en tête (2026-12-19) : un e-mail de l'équipe, par
// Resend (components/admin/eleves/ecrire-eleve.tsx). « Modifier l'élève » ouvre son nom et son adresse de connexion ; «
// Supprimer l'élève », en dernier et en rouge, fait recopier l'adresse avant d'effacer le compte. `refusSuppression` :
// ce qui empêche la suppression (même règle que « Supprimer mon compte », lib/compte.ts), dit dans la fenêtre à la
// place du formulaire. `adresseModifiable` : faux pour un compte administrateur. `eleveDeTest` : c'est le compte
// qu'ouvre « Espace élève ».
export function MenuEleve({
  eleve,
  adresseModifiable,
  refusSuppression,
  eleveDeTest,
}: {
  eleve: Eleve;
  adresseModifiable: boolean;
  refusSuppression: string | null;
  eleveDeTest: boolean;
}) {
  const [fenetre, setFenetre] = useState<"ecrire" | "modifier" | "supprimer" | null>(null);
  const fermer = () => setFenetre(null);
  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="outline" size="icon" className="relative cible-tactile" aria-label={`Autres actions pour ${eleve.nom}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-56">
          <MenuItem onSelect={() => setFenetre("ecrire")}>
            <MenuItemIcon>
              <Mail strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Écrire à l’élève
          </MenuItem>
          <MenuItem onSelect={() => setFenetre("modifier")}>
            <MenuItemIcon>
              <Pencil strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier l’élève
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setFenetre("supprimer")}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer l’élève
          </MenuItem>
        </MenuContent>
      </Menu>
      <FenetreEcrire eleve={eleve} ouvert={fenetre === "ecrire"} fermer={fermer} />
      <FenetreModifier eleve={eleve} adresseModifiable={adresseModifiable} ouvert={fenetre === "modifier"} fermer={fermer} />
      <FenetreSupprimer eleve={eleve} refus={refusSuppression} eleveDeTest={eleveDeTest} ouvert={fenetre === "supprimer"} fermer={fermer} />
    </>
  );
}

// Nom et adresse de connexion. Aucun e-mail ne part : l'équipe corrige une faute de frappe ou reprend l'adresse que
// l'élève lui a donnée. Seul ce qui a changé s'enregistre ; la fenêtre ne se ferme pas pendant l'envoi.
function FenetreModifier({ eleve, adresseModifiable, ouvert, fermer }: { eleve: Eleve; adresseModifiable: boolean; ouvert: boolean; fermer: () => void }) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(v, details) => (!v && enEnvoi.current ? details.cancel() : !v && fermer())}>
      <DialogContent>
        <FormulaireModifier
          eleve={eleve}
          adresseModifiable={adresseModifiable}
          verrouiller={(v) => {
            enEnvoi.current = v;
          }}
          fermer={fermer}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireModifier({
  eleve,
  adresseModifiable,
  verrouiller,
  fermer,
}: {
  eleve: Eleve;
  adresseModifiable: boolean;
  verrouiller: (v: boolean) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<ModifierEleveInput>({
    resolver: zodResolver(modifierEleveSchema),
    defaultValues: { userId: eleve.id, nom: eleve.nom, email: eleve.email },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  async function envoyer(valeurs: ModifierEleveInput) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = await modifierEleve(valeurs);
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      const adresse = r.donnees.email.toLowerCase() !== eleve.email.toLowerCase();
      toast.success(adresse ? `Enregistré. ${r.donnees.nom} se connectera désormais avec ${r.donnees.email}.` : `${guillemets(r.donnees.nom)} enregistré.`);
      router.refresh();
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur(ERREUR_RESEAU);
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Modifier {nomCite(eleve.nom)}</DialogTitle>
        <DialogDescription>Aucun {EMAIL} ne part à l’élève</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom</FieldLabel>
          <Input autoComplete="off" {...form.register("nom", { onChange: () => setErreurServeur(null) })} />
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <Field invalid={errors.email ? true : undefined} disabled={!adresseModifiable} className="gap-1.5">
          <FieldLabel>Adresse {EMAIL}</FieldLabel>
          <Input
            type="email"
            autoComplete="off"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            {...form.register("email", { onChange: () => setErreurServeur(null) })}
          />
          <FieldDescription>
            {adresseModifiable ? "Celle de sa connexion et de ses prochains achats" : "Celle d’un administrateur ne change pas d’ici"}
          </FieldDescription>
          <FieldError match>{errors.email?.message}</FieldError>
        </Field>
        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  );
}

// Suppression du compte, comme « Supprimer mon compte » côté élève : l'administrateur recopie l'adresse de l'élève, et
// « Supprimer définitivement » ne s'active qu'une fois l'adresse recopiée. Un compte qui ne peut pas être supprimé
// (abonnement en cours, session de formation, rôle d'équipe) le dit, sans formulaire. Après la suppression, retour à
// la liste des élèves.
function FenetreSupprimer({
  eleve,
  refus,
  eleveDeTest,
  ouvert,
  fermer,
}: {
  eleve: Eleve;
  refus: string | null;
  eleveDeTest: boolean;
  ouvert: boolean;
  fermer: () => void;
}) {
  const router = useRouter();
  const form = useForm<SupprimerEleveInput>({ resolver: zodResolver(supprimerEleveSchema), defaultValues: { userId: eleve.id, confirmation: "" } });
  const { isSubmitting, errors } = form.formState;
  const recopiee = useWatch({ control: form.control, name: "confirmation" }).trim().toLowerCase() === eleve.email.trim().toLowerCase();

  async function supprimer(valeurs: SupprimerEleveInput) {
    const r = await supprimerEleve(valeurs).catch((erreur: unknown) => {
      console.error(erreur);
      return { ok: false as const, erreur: ERREUR_RESEAU };
    });
    if (!r.ok) {
      form.setError("confirmation", { message: r.erreur }, { shouldFocus: true });
      return;
    }
    fermer();
    toast.success(`Compte de ${r.donnees.nom} supprimé.`);
    router.replace("/admin/eleves");
    router.refresh();
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (isSubmitting) return details.cancel();
        if (!o) {
          fermer();
          form.reset({ userId: eleve.id, confirmation: "" });
        }
      }}
    >
      <AlertDialogContent>
        <form noValidate onSubmit={form.handleSubmit(supprimer)} className="contents">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UserX strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {refus ? (
                <>Impossible de supprimer {nomCite(eleve.nom)}</>
              ) : (
                <>
                  Supprimer {nomCite(eleve.nom)}
                  {FINE}?
                </>
              )}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            {refus ? (
              <AlertDialogDescription>{refus}</AlertDialogDescription>
            ) : (
              <>
                <AlertDialogDescription>
                  <b>C’est définitif.</b> Aucun {EMAIL} ne part à l’élève.
                </AlertDialogDescription>
                <ul className="grid max-w-texte list-disc gap-1 pl-5 text-sm text-pretty text-ink-2 marker:text-ink-3">
                  <li>Ses accès, sa progression, ses notes, ses livrables, ses présences aux lives et son activité sont effacés.</li>
                  <li>
                    Ses questions sous les leçons restent, signées «{FINE}Ancien élève{FINE}».
                  </li>
                  <li>Ses factures restent chez le service de paiement.</li>
                </ul>
                {eleveDeTest ? (
                  <Alert variant="attention">
                    <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                    <AlertDescription>
                      C’est l’élève de test{FINE}: «{FINE}Espace élève{FINE}» ne l’ouvrira plus.
                    </AlertDescription>
                  </Alert>
                ) : null}
                <Field invalid={errors.confirmation ? true : undefined} className="gap-1.5">
                  <FieldLabel>
                    <span className="[overflow-wrap:anywhere]">
                      Recopiez <span className="font-semibold text-ink">{eleve.email}</span> pour confirmer
                    </span>
                  </FieldLabel>
                  <Input type="email" autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} {...form.register("confirmation")} />
                  <FieldError match>{errors.confirmation?.message}</FieldError>
                </Field>
              </>
            )}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose disabled={isSubmitting} render={<Button type="button" variant="ghost" />}>
              {refus ? "Fermer" : "Annuler"}
            </AlertDialogClose>
            {refus ? null : (
              <Button type="submit" variant="destructive" chargement={isSubmitting} disabled={!recopiee}>
                Supprimer définitivement
              </Button>
            )}
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
