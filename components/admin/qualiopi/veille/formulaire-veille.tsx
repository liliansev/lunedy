"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, MoreHorizontal, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { ecrireVeille, retirerVeille } from "@/app/(admin)/admin/veille/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { AIDE_TYPE_VEILLE, LIBELLES_COURTS_TYPE_VEILLE } from "@/components/admin/qualiopi/veille/libelles";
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
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { echecAction } from "@/lib/action-echouee";
import { dateParis, partiesParis } from "@/lib/heure-paris";
import { FINE, guillemets } from "@/lib/typographie";
import { TYPES_VEILLE } from "@/lib/validations/qualiopi";

type TypeVeille = (typeof TYPES_VEILLE)[number];

export type EntreeEdition = {
  id?: string;
  type: TypeVeille;
  // Jour à Paris, « 2026-11-14 »
  date: string;
  source: string;
  lien: string;
  retenu: string;
  suite: string;
  // Action d'amélioration déjà née de cette entrée : la case « en faire une action » ne s'offre plus
  aUneAction: boolean;
};

const schema = z
  .object({
    type: z.enum(TYPES_VEILLE),
    date: z.string().min(1, "Choisissez la date."),
    source: z.string().trim().min(1, "Indiquez la source.").max(200, "200 caractères au plus."),
    lien: z.string().trim().max(500, "500 caractères au plus."),
    retenu: z.string().trim().min(1, "Notez ce que vous en retenez.").max(3000, "3000 caractères au plus."),
    suite: z.string().trim().max(2000, "2000 caractères au plus."),
    creerAction: z.boolean(),
  })
  .refine((v) => !v.creerAction || v.suite.length > 0, { path: ["suite"], message: "Écrivez ce que ça change pour en faire une action." });
type Entree = z.infer<typeof schema>;

const aujourdhui = () => partiesParis(new Date()).jour;

// Fenêtre d'une entrée du journal de veille : création (type prérempli par le filtre de la page) et modification. « En
// faire une action d'amélioration » crée l'action (origine « veille ») à partir de « Ce que ça change ».
export function FenetreVeille({ ouvert, fermer, entree }: { ouvert: boolean; fermer: () => void; entree: EntreeEdition }) {
  return (
    <Dialog open={ouvert} onOpenChange={(v) => (v ? undefined : fermer())}>
      <DialogContent>{ouvert ? <Formulaire entree={entree} fermer={fermer} /> : null}</DialogContent>
    </Dialog>
  );
}

function Formulaire({ entree, fermer }: { entree: EntreeEdition; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: entree.type,
      date: entree.date || aujourdhui(),
      source: entree.source,
      lien: entree.lien,
      retenu: entree.retenu,
      suite: entree.suite,
      creerAction: false,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "type" });

  async function envoyer(v: Entree) {
    setErreur(null);
    const r = await ecrireVeille({
      id: entree.id,
      type: v.type,
      date: dateParis(v.date, "12:00").toISOString(),
      source: v.source,
      lien: v.lien,
      retenu: v.retenu,
      suite: v.suite,
      creerAction: v.creerAction,
    }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("veille, enregistrement", e) }));
    if (!r.ok) return setErreur(r.erreur);
    toast.success(r.donnees.action ? "Entrée enregistrée, action ajoutée au registre." : entree.id ? "Entrée modifiée." : "Entrée ajoutée au journal.");
    fermer();
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{entree.id ? "Modifier l’entrée" : "Nouvelle entrée de veille"}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <FieldSet className="grid justify-items-start gap-1.5">
              <FieldLegend variant="label">Veille</FieldLegend>
              <ControleSegmente
                etiquette="Type de veille"
                repli="aucun"
                className="w-fit max-w-full"
                valeur={field.value}
                onChange={(t) => field.onChange(t)}
                elements={TYPES_VEILLE.map((t) => ({ valeur: t, libelle: LIBELLES_COURTS_TYPE_VEILLE[t] }))}
              />
              <FieldDescription>{AIDE_TYPE_VEILLE[type]}</FieldDescription>
            </FieldSet>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Field invalid={errors.source ? true : undefined} className="gap-1.5">
            <FieldLabel>Source</FieldLabel>
            <Input maxLength={200} placeholder="Lettre de Centre Inffo, webinaire…" {...form.register("source")} />
            <FieldError match>{errors.source?.message}</FieldError>
          </Field>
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
        <Field invalid={errors.lien ? true : undefined} className="gap-1.5">
          <FieldLabel>Lien (facultatif)</FieldLabel>
          <Input type="url" inputMode="url" maxLength={500} placeholder="Collez le lien" {...form.register("lien")} />
          <FieldError match>{errors.lien?.message}</FieldError>
        </Field>
        <Field invalid={errors.retenu ? true : undefined} className="gap-1.5">
          <FieldLabel>Ce que vous en retenez</FieldLabel>
          <Textarea rows={3} maxLength={3000} className="min-h-24" {...form.register("retenu")} />
          <FieldError match>{errors.retenu?.message}</FieldError>
        </Field>
        <Field invalid={errors.suite ? true : undefined} className="gap-1.5">
          <FieldLabel>Ce que ça change pour vos formations (facultatif)</FieldLabel>
          <Textarea rows={2} maxLength={2000} className="min-h-20" {...form.register("suite")} />
          <FieldDescription>C’est ce que l’auditeur cherche{FINE}: une veille dont vous tirez quelque chose</FieldDescription>
          <FieldError match>{errors.suite?.message}</FieldError>
        </Field>
        {entree.aUneAction ? null : (
          <Controller
            control={form.control}
            name="creerAction"
            render={({ field }) => (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-sm">
                <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(valeur) => field.onChange(valeur === true)} />
                <span className="grid gap-0.5">
                  <span className="font-medium">En faire une action d’amélioration</span>
                  <span className="texte-meta text-ink-3">Ajoutée au registre, à faire, avec {guillemets("Ce que ça change")} pour description</span>
                </span>
              </label>
            )}
          />
        )}
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {entree.id ? <Save strokeWidth={1.75} aria-hidden="true" /> : <Plus strokeWidth={1.75} aria-hidden="true" />}
          {entree.id ? "Enregistrer" : "Ajouter au journal"}
        </Button>
      </DialogFooter>
    </form>
  );
}

const VIDE: Omit<EntreeEdition, "type"> = { date: "", source: "", lien: "", retenu: "", suite: "", aUneAction: false };

// Bouton d'en-tête du journal ; `type` préremplit le type de veille du filtre actif
export function BoutonNouvelleVeille({ type, children }: { type: TypeVeille; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        {children}
      </BoutonEntete>
      <FenetreVeille ouvert={ouvert} fermer={() => setOuvert(false)} entree={{ ...VIDE, type }} />
    </>
  );
}

// Menu « … » d'une entrée : Modifier (fenêtre), Supprimer (confirmé ; l'action née de l'entrée reste au registre)
export function MenuVeille({ entree, resume }: { entree: EntreeEdition & { id: string }; resume: string }) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer() {
    setErreur(null);
    const r = await retirerVeille({ id: entree.id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("veille, suppression", e) }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Entrée supprimée du journal.");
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

      <FenetreVeille ouvert={modifier} fermer={() => setModifier(false)} entree={entree} />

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
            <AlertDialogTitle>Supprimer cette entrée du journal{FINE}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {resume.endsWith("…") ? resume : `${resume}.`} Elle disparaît du journal que vous présentez à l’audit
              {entree.aUneAction ? `${FINE}; l’action d’amélioration qui en est née reste au registre` : ""}.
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
