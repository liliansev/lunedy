"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, MoreHorizontal, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { ecrireActionDeveloppement, enregistrerStatutAction, supprimerActionDeveloppement } from "@/app/(admin)/admin/equipe/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import {
  AIDE_DETAIL,
  AIDE_STATUT,
  EXEMPLE_INTITULE,
  LIBELLE_DETAIL,
  LIBELLES_STATUT,
  LIBELLES_TYPE_DEVELOPPEMENT,
  type StatutPersonnel,
  type TypeDeveloppement,
} from "@/components/admin/equipe/libelles-developpement";
import { Alert } from "@/components/ui/alert";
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
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { dateParis, partiesParis } from "@/lib/heure-paris";
import { FINE } from "@/lib/typographie";
import { ENTRETIENS, STATUTS_PERSONNEL, TYPES_DEVELOPPEMENT } from "@/lib/validations/qualiopi";

const AUCUN = "aucun";
const estEntretien = (t: TypeDeveloppement) => (ENTRETIENS as readonly string[]).includes(t);

// Statut dans l'organisme et date d'embauche d'un salarié (indicateur 22), enregistrés dès qu'ils changent, contrôles
// bloqués pendant l'enregistrement (un seul envoi à la fois) ; un refus remet la valeur d'avant. La date reste gardée si
// le statut change : elle ne compte que pour un salarié.
export function StatutDansOrganisme({ userId, statut, embaucheLe }: { userId: string; statut: StatutPersonnel | null; embaucheLe: string }) {
  const router = useRouter();
  const [valeur, setValeur] = useState<{ statut: StatutPersonnel | null; embaucheLe: string }>({ statut, embaucheLe });
  const [enCours, demarrer] = useTransition();
  const items = [{ value: AUCUN, label: "À préciser" }, ...STATUTS_PERSONNEL.map((s) => ({ value: s, label: LIBELLES_STATUT[s] }))];

  function enregistrer(suivant: { statut: StatutPersonnel | null; embaucheLe: string }) {
    const avant = valeur;
    setValeur(suivant);
    demarrer(async () => {
      const r = await enregistrerStatutAction({
        userId,
        statut: suivant.statut,
        embaucheLe: suivant.embaucheLe ? dateParis(suivant.embaucheLe, "12:00").toISOString() : null,
      }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("équipe, statut dans l’organisme", e) }));
      if (!r.ok) {
        setValeur(avant);
        return void toast.error(r.erreur);
      }
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,11rem)] sm:items-start" aria-busy={enCours || undefined}>
      <Field className="gap-1.5 sm:col-span-2 sm:max-w-none">
        <FieldLabel>Statut dans l’organisme</FieldLabel>
        <Select
          items={items}
          disabled={enCours}
          value={valeur.statut ?? AUCUN}
          onValueChange={(v) => {
            const s = v === AUCUN || v === null ? null : (v as StatutPersonnel);
            if (s !== valeur.statut) enregistrer({ ...valeur, statut: s });
          }}
        >
          <SelectTrigger className="w-full sm:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((i) => (
              <SelectItem key={i.value} value={i.value}>
                {i.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>{AIDE_STATUT[valeur.statut ?? "aucun"]}</FieldDescription>
      </Field>
      {valeur.statut === "SALARIE" ? (
        <Field className="gap-1.5">
          <FieldLabel>Date d’embauche</FieldLabel>
          <DatePicker
            timeZone="Europe/Paris"
            disabled={enCours}
            value={valeur.embaucheLe || null}
            onValueChange={(d) => {
              const jour = typeof d === "string" ? d : "";
              if (jour !== valeur.embaucheLe) enregistrer({ ...valeur, embaucheLe: jour });
            }}
          >
            <InputGroup className="pr-1">
              <DatePickerInput />
              <DatePickerTrigger />
            </InputGroup>
            <DatePickerContent />
          </DatePicker>
        </Field>
      ) : null}
    </div>
  );
}

export type ActionEdition = {
  id?: string;
  type: TypeDeveloppement;
  // Jour à Paris, « 2026-11-14 »
  date: string;
  intitule: string;
  detail: string;
  lien: string;
  compteRenduRemis: boolean;
};

const schema = z.object({
  type: z.enum(TYPES_DEVELOPPEMENT),
  date: z.string().min(1, "Choisissez la date."),
  intitule: z.string().trim().min(1, "Indiquez de quoi il s’agit.").max(200, "200 caractères au plus."),
  detail: z.string().trim().max(3000, "3000 caractères au plus."),
  lien: z.string().trim().max(500, "500 caractères au plus."),
  compteRenduRemis: z.boolean(),
});
type Entree = z.infer<typeof schema>;

function FenetreAction({ ouvert, fermer, personneId, action }: { ouvert: boolean; fermer: () => void; personneId: string; action: ActionEdition }) {
  return (
    <Dialog open={ouvert} onOpenChange={(v) => (v ? undefined : fermer())}>
      <DialogContent>{ouvert ? <Formulaire personneId={personneId} action={action} fermer={fermer} /> : null}</DialogContent>
    </Dialog>
  );
}

function Formulaire({ personneId, action, fermer }: { personneId: string; action: ActionEdition; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({
    resolver: zodResolver(schema),
    defaultValues: { ...action, date: action.date || partiesParis(new Date()).jour },
  });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "type" });
  const intitule = useWatch({ control: form.control, name: "intitule" });
  const items = TYPES_DEVELOPPEMENT.map((t) => ({ value: t, label: LIBELLES_TYPE_DEVELOPPEMENT[t] }));

  async function envoyer(v: Entree) {
    setErreur(null);
    const r = await ecrireActionDeveloppement({ ...v, id: action.id, personneId, date: dateParis(v.date, "12:00").toISOString() }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("équipe, développement des compétences", e),
    }));
    if (!r.ok) return setErreur(r.erreur);
    toast.success(action.id ? "Action modifiée." : "Action ajoutée au registre.");
    fermer();
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{action.id ? "Modifier l’action" : "Nouvelle action de développement"}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <Field className="gap-1.5">
                <FieldLabel>Type</FieldLabel>
                <Select items={items} value={field.value} onValueChange={(v) => (v ? field.onChange(v) : undefined)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((i) => (
                      <SelectItem key={i.value} value={i.value}>
                        {i.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="date"
            render={({ field }) => (
              <Field invalid={errors.date ? true : undefined} className="gap-1.5">
                <FieldLabel>Date</FieldLabel>
                <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(d) => field.onChange(typeof d === "string" ? d : "")}>
                  <InputGroup className="pr-1">
                    <DatePickerInput onBlur={field.onBlur} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
                <FieldError match>{errors.date?.message}</FieldError>
              </Field>
            )}
          />
        </div>
        <Field invalid={errors.intitule ? true : undefined} className="gap-1.5">
          <FieldLabel>Intitulé</FieldLabel>
          <Input maxLength={200} {...form.register("intitule")} />
          {intitule ? null : <FieldExemple>{EXEMPLE_INTITULE[type]}</FieldExemple>}
          <FieldError match>{errors.intitule?.message}</FieldError>
        </Field>
        <Field invalid={errors.detail ? true : undefined} className="gap-1.5">
          <FieldLabel>{LIBELLE_DETAIL[type]}</FieldLabel>
          <Textarea rows={3} maxLength={3000} className="min-h-24" {...form.register("detail")} />
          <FieldDescription>{AIDE_DETAIL[type]}</FieldDescription>
          <FieldError match>{errors.detail?.message}</FieldError>
        </Field>
        <Field invalid={errors.lien ? true : undefined} className="gap-1.5">
          <FieldLabel>Lien vers le document (facultatif)</FieldLabel>
          <Input type="url" inputMode="url" maxLength={500} placeholder="Collez le lien" spellCheck={false} {...form.register("lien")} />
          <FieldDescription>{estEntretien(type) ? "Compte rendu signé" : "Attestation ou programme"} rangé ailleurs</FieldDescription>
          <FieldError match>{errors.lien?.message}</FieldError>
        </Field>
        {estEntretien(type) ? (
          <Controller
            control={form.control}
            name="compteRenduRemis"
            render={({ field }) => (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-sm">
                <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(valeur) => field.onChange(valeur === true)} />
                <span className="grid gap-0.5">
                  <span className="font-medium">Compte rendu remis au salarié</span>
                  <span className="texte-meta text-ink-3">Le code du travail l’exige après chaque entretien</span>
                </span>
              </label>
            )}
          />
        ) : null}
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {action.id ? <Save strokeWidth={1.75} aria-hidden="true" /> : <Plus strokeWidth={1.75} aria-hidden="true" />}
          {action.id ? "Enregistrer" : "Ajouter au registre"}
        </Button>
      </DialogFooter>
    </form>
  );
}

const VIDE = { date: "", intitule: "", detail: "", lien: "", compteRenduRemis: false };

// Bouton de la section Développement ; un salarié sans entretien commence par l'entretien, les autres par une formation
export function BoutonActionDeveloppement({ personneId, type }: { personneId: string; type: TypeDeveloppement }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>
        <Plus strokeWidth={1.75} aria-hidden="true" />
        Ajouter une action
      </Button>
      <FenetreAction ouvert={ouvert} fermer={() => setOuvert(false)} personneId={personneId} action={{ ...VIDE, type }} />
    </>
  );
}

// Menu « … » d'une action : Modifier (fenêtre), Supprimer (confirmé)
export function MenuActionDeveloppement({ personneId, action, resume }: { personneId: string; action: ActionEdition & { id: string }; resume: string }) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer() {
    setErreur(null);
    const r = await supprimerActionDeveloppement({ id: action.id, personneId }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("équipe, suppression d’une action de développement", e),
    }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Action supprimée du registre.");
    router.refresh();
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon" className="pointer-coarse:size-11" aria-label={`Actions sur ${resume}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-52">
          <MenuItem onSelect={() => setModifier(true)}>
            <MenuItemIcon>
              <Pencil strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setSupprimer(true)}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer
          </MenuItem>
        </MenuContent>
      </Menu>

      <FenetreAction ouvert={modifier} fermer={() => setModifier(false)} personneId={personneId} action={action} />

      <AlertDialog
        open={supprimer}
        onOpenChange={(o) => {
          setSupprimer(o);
          if (o) setErreur(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>Supprimer cette action{FINE}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {resume}. Elle disparaît de la fiche et du dossier d’audit
              {estEntretien(action.type) ? `${FINE}; la prochaine échéance d’entretien se recalcule` : ""}.
            </AlertDialogDescription>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                {erreur}
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={confirmer} render={<Button variant="destructive" />}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
