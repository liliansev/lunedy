"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, MoreHorizontal, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { ecrireAmelioration, retirerAmelioration } from "@/app/(admin)/admin/amelioration/actions";
import { Button, Textarea } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { LIBELLES_ORIGINE_AMELIORATION, LIBELLES_STATUT_AMELIORATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { ControleSegmente } from "@/components/controle-segmente";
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
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { dateParis } from "@/lib/heure-paris";
import { FINE } from "@/lib/typographie";
import { ORIGINES_AMELIORATION, STATUTS_AMELIORATION } from "@/lib/validations/qualiopi";

export type ActionEdition = {
  id?: string;
  origine: (typeof ORIGINES_AMELIORATION)[number];
  description: string;
  statut: (typeof STATUTS_AMELIORATION)[number];
  // Jour à Paris, « 2026-12-03 », ou vide
  echeance: string;
  reclamationId: string | null;
};
export type ReclamationChoix = { id: string; libelle: string };

const AUCUNE = "aucune";

const schema = z.object({
  origine: z.enum(ORIGINES_AMELIORATION),
  description: z.string().trim().min(1, "Décrivez l’action.").max(2000, "2000 caractères au plus."),
  statut: z.enum(STATUTS_AMELIORATION),
  echeance: z.string(),
  reclamation: z.string(),
});
type Entree = z.infer<typeof schema>;

const VIDE: ActionEdition = { origine: "equipe", description: "", statut: "A_FAIRE", echeance: "", reclamationId: null };

// Fenêtre d'une action d'amélioration (indicateur 32) : création depuis le registre ou depuis une réclamation (origine
// et réclamation préremplies), et modification. L'échéance se saisit en jour de Paris ; « Faite » date la réalisation.
export function FenetreAmelioration({
  ouvert,
  fermer,
  action,
  reclamations,
}: {
  ouvert: boolean;
  fermer: () => void;
  action: ActionEdition | null;
  reclamations: ReclamationChoix[];
}) {
  return (
    <Dialog open={ouvert} onOpenChange={(v) => (v ? undefined : fermer())}>
      <DialogContent>{ouvert ? <Formulaire action={action ?? VIDE} reclamations={reclamations} fermer={fermer} /> : null}</DialogContent>
    </Dialog>
  );
}

function Formulaire({ action, reclamations, fermer }: { action: ActionEdition; reclamations: ReclamationChoix[]; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({
    resolver: zodResolver(schema),
    defaultValues: {
      origine: action.origine,
      description: action.description,
      statut: action.statut,
      echeance: action.echeance,
      reclamation: action.reclamationId ?? AUCUNE,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const origines = ORIGINES_AMELIORATION.map((o) => ({ value: o, label: LIBELLES_ORIGINE_AMELIORATION[o] }));
  const choixReclamations = [{ value: AUCUNE, label: "Aucune" }, ...reclamations.map((r) => ({ value: r.id, label: r.libelle }))];

  async function envoyer(v: Entree) {
    setErreur(null);
    const r = await ecrireAmelioration({
      id: action.id,
      origine: v.origine,
      description: v.description,
      statut: v.statut,
      echeance: v.echeance ? dateParis(v.echeance, "12:00").toISOString() : null,
      reclamationId: v.reclamation === AUCUNE ? null : v.reclamation,
    }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("amélioration continue, enregistrement", e) }));
    if (!r.ok) return setErreur(r.erreur);
    toast.success(action.id ? "Action modifiée." : "Action ajoutée au registre.");
    fermer();
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{action.id ? "Modifier l’action" : "Nouvelle action d’amélioration"}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.description ? true : undefined} className="gap-1.5">
          <FieldLabel>Action</FieldLabel>
          <Textarea rows={3} maxLength={2000} className="min-h-24" {...form.register("description")} />
          <FieldDescription>Ce qui change, et pourquoi</FieldDescription>
          <FieldError match>{errors.description?.message}</FieldError>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="origine"
            render={({ field }) => (
              <Field className="gap-1.5">
                <FieldLabel>Origine</FieldLabel>
                <Select items={origines} value={field.value} onValueChange={(o) => o && field.onChange(o)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {origines.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="echeance"
            render={({ field }) => (
              <Field className="gap-1.5">
                <FieldLabel>Échéance (facultative)</FieldLabel>
                <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(d) => field.onChange(typeof d === "string" ? d : "")}>
                  <InputGroup className="pr-1">
                    <DatePickerInput onBlur={field.onBlur} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="statut"
          render={({ field }) => (
            <FieldSet className="grid justify-items-start gap-1.5">
              <FieldLegend variant="label">Statut</FieldLegend>
              <ControleSegmente
                etiquette="Statut de l’action"
                repli="aucun"
                className="w-fit"
                valeur={field.value}
                onChange={(s) => field.onChange(s)}
                elements={STATUTS_AMELIORATION.map((s) => ({ valeur: s, libelle: LIBELLES_STATUT_AMELIORATION[s] }))}
              />
            </FieldSet>
          )}
        />
        <Controller
          control={form.control}
          name="reclamation"
          render={({ field }) => (
            <Field className="gap-1.5">
              <FieldLabel>Réclamation liée</FieldLabel>
              <Select items={choixReclamations} value={field.value} onValueChange={(r) => r && field.onChange(r)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {choixReclamations.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {action.id ? <Save strokeWidth={1.75} aria-hidden="true" /> : <Plus strokeWidth={1.75} aria-hidden="true" />}
          {action.id ? "Enregistrer" : "Ajouter l’action"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// Bouton qui ouvre la fenêtre de création : action principale de l'en-tête du registre, ou bouton contour sous une
// réclamation ; `depart` préremplit (action née d'une réclamation).
export function BoutonNouvelleAmelioration({
  reclamations,
  depart,
  variante = "entete",
  children,
}: {
  reclamations: ReclamationChoix[];
  depart?: Partial<ActionEdition>;
  variante?: "entete" | "contour";
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const icone = <Plus strokeWidth={1.75} aria-hidden="true" />;
  return (
    <>
      {variante === "entete" ? (
        <BoutonEntete icone={icone} onClick={() => setOuvert(true)}>
          {children}
        </BoutonEntete>
      ) : (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setOuvert(true)}>
          {icone}
          {children}
        </Button>
      )}
      <FenetreAmelioration ouvert={ouvert} fermer={() => setOuvert(false)} action={{ ...VIDE, ...depart }} reclamations={reclamations} />
    </>
  );
}

// Menu « … » d'une ligne du registre : Modifier (fenêtre), Supprimer (confirmé).
export function MenuAmelioration({
  action,
  resume,
  reclamations,
}: {
  action: ActionEdition & { id: string };
  resume: string;
  reclamations: ReclamationChoix[];
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer() {
    setErreur(null);
    const r = await retirerAmelioration({ id: action.id }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("amélioration continue, suppression", e),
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

      <FenetreAmelioration ouvert={modifier} fermer={() => setModifier(false)} action={action} reclamations={reclamations} />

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
            <AlertDialogTitle>Supprimer cette action du registre{FINE}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {resume}. Elle disparaît du registre que vous présentez à l’audit{action.statut === "FAITE" ? ", alors qu’elle est faite" : ""}.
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
