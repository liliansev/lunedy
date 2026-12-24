"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { ajouterEvaluationAction, enregistrerProfilAction, supprimerEvaluationAction } from "@/app/(admin)/admin/equipe/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { echecAction } from "@/lib/action-echouee";
import { dateParis, partiesParis } from "@/lib/heure-paris";
import { FINE } from "@/lib/typographie";

export type ProfilEdition = { domaines: string; diplomes: string; experience: string; formation: string; lienCv: string };

const profilSchema = z.object({
  domaines: z.string().trim().max(2000, "2000 caractères au plus."),
  diplomes: z.string().trim().max(2000, "2000 caractères au plus."),
  experience: z.string().trim().max(3000, "3000 caractères au plus."),
  formation: z.string().trim().max(2000, "2000 caractères au plus."),
  lienCv: z.string().trim().max(500, "500 caractères au plus."),
});

const CHAMPS: { nom: keyof ProfilEdition; libelle: string; description: string; vous?: string; exemple: string; lignes: number }[] = [
  {
    nom: "domaines",
    libelle: "Domaines d’intervention",
    description: "Ce que l’organisme lui confie",
    vous: "Ce que l’organisme vous confie",
    exemple: "Gestion de projet, bureautique, prise de parole",
    lignes: 2,
  },
  {
    nom: "diplomes",
    libelle: "Diplômes et certifications",
    description: "Avec l’année et l’organisme",
    exemple: `Master informatique, Université de Lyon, 2015${FINE}; titre de formateur professionnel d’adultes, 2025`,
    lignes: 2,
  },
  {
    nom: "experience",
    libelle: "Expérience",
    description: "Métier exercé et expérience de formateur, y compris à distance",
    exemple: "8 ans de conseil en automatisation, 120 heures de formation par an en classe virtuelle",
    lignes: 3,
  },
  {
    nom: "formation",
    libelle: "Formations suivies",
    description: "Pour entretenir ses compétences, sur le sujet comme sur l’animation",
    vous: "Pour entretenir vos compétences, sur le sujet comme sur l’animation",
    exemple: "Animer une classe virtuelle, 2026",
    lignes: 2,
  },
];

type Enregistrer = (entree: unknown) => Promise<{ ok: true; donnees: null } | { ok: false; erreur: string }>;

// Compétences d'un intervenant (indicateur 21, « déterminées ») : quatre textes et un lien vers le CV, toujours affichés,
// enregistrés par « Enregistrer ». Un exemple ne s'affiche que sous un champ vide. Sur la fiche admin, l'action de
// l'administration ; dans l'espace formateur, `enregistrer` est celle du formateur, qui n'écrit que son propre profil.
export function ProfilIntervenant({
  userId,
  profil,
  enregistrer = enregistrerProfilAction,
}: {
  userId: string;
  profil: ProfilEdition;
  enregistrer?: Enregistrer;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<ProfilEdition>({ resolver: zodResolver(profilSchema), defaultValues: profil });
  const { errors, isSubmitting, isDirty } = form.formState;
  const valeurs = useWatch({ control: form.control });

  async function envoyer(v: ProfilEdition) {
    setErreur(null);
    const r = await enregistrer({ userId, ...v }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("équipe, profil d’intervenant", e),
    }));
    if (!r.ok) return setErreur(r.erreur);
    form.reset(v);
    toast.success(`Profil enregistré${FINE}: le dossier d’audit le reprend.`);
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-4 px-4 py-4">
      {CHAMPS.map((c) => (
        <Field key={c.nom} invalid={errors[c.nom] ? true : undefined} className="gap-1.5">
          <FieldLabel>{c.libelle}</FieldLabel>
          <Textarea rows={c.lignes} className={c.lignes > 2 ? "min-h-24" : "min-h-16"} {...form.register(c.nom)} />
          <FieldDescription>{enregistrer === enregistrerProfilAction ? c.description : (c.vous ?? c.description)}</FieldDescription>
          {valeurs[c.nom] ? null : <FieldExemple>{c.exemple}</FieldExemple>}
          <FieldError match>{errors[c.nom]?.message}</FieldError>
        </Field>
      ))}
      <Field invalid={errors.lienCv ? true : undefined} className="gap-1.5">
        <FieldLabel>Lien vers le CV (facultatif)</FieldLabel>
        <Input type="url" inputMode="url" placeholder="Collez le lien" spellCheck={false} {...form.register("lienCv")} />
        <FieldDescription>Profil LinkedIn ou document partagé{FINE}; aucun fichier n’est stocké ici</FieldDescription>
        <FieldError match>{errors.lienCv?.message}</FieldError>
      </Field>
      {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
        <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
          Enregistrer
        </Button>
        {isDirty ? <p className="texte-meta text-ink-3">Non enregistré</p> : null}
      </div>
    </form>
  );
}

const evaluationSchema = z.object({
  date: z.string().min(1, "Choisissez la date."),
  constat: z.string().trim().min(1, "Notez ce que l’évaluation a montré.").max(3000, "3000 caractères au plus."),
});
type EntreeEvaluation = z.infer<typeof evaluationSchema>;

// Ajout d'un point d'évaluation par l'organisme (observation d'une séance, entretien, bilan de session)
export function BoutonEvaluation({ intervenantId, nom }: { intervenantId: string; nom: string }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>
        <Plus strokeWidth={1.75} aria-hidden="true" />
        Ajouter une évaluation
      </Button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>{ouvert ? <FormulaireEvaluation intervenantId={intervenantId} nom={nom} fermer={() => setOuvert(false)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireEvaluation({ intervenantId, nom, fermer }: { intervenantId: string; nom: string; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeEvaluation>({ resolver: zodResolver(evaluationSchema), defaultValues: { date: partiesParis(new Date()).jour, constat: "" } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: EntreeEvaluation) {
    setErreur(null);
    const r = await ajouterEvaluationAction({ intervenantId, date: dateParis(v.date, "12:00").toISOString(), constat: v.constat }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("équipe, évaluation d’intervenant", e),
    }));
    if (!r.ok) return setErreur(r.erreur);
    toast.success("Évaluation ajoutée.");
    fermer();
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Évaluer {nom}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field invalid={errors.date ? true : undefined} className="gap-1.5 sm:max-w-56">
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
        <Field invalid={errors.constat ? true : undefined} className="gap-1.5">
          <FieldLabel>Ce que l’évaluation a montré</FieldLabel>
          <Textarea rows={4} maxLength={3000} className="min-h-28" {...form.register("constat")} />
          <FieldDescription>Observation d’une séance, entretien, bilan de session{FINE}: ce qui va, ce qui doit progresser</FieldDescription>
          <FieldError match>{errors.constat?.message}</FieldError>
        </Field>
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter l’évaluation
        </Button>
      </DialogFooter>
    </form>
  );
}

// Suppression d'un point d'évaluation, confirmée
export function SupprimerEvaluation({ id, date }: { id: string; date: string }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);

  async function confirmer() {
    setErreur(null);
    const r = await supprimerEvaluationAction({ id }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("équipe, suppression d’évaluation", e),
    }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Évaluation supprimée.");
    router.refresh();
  }

  return (
    <AlertDialog onOpenChange={(o) => (o ? setErreur(null) : undefined)}>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="pointer-coarse:size-11" aria-label={`Supprimer l’évaluation du ${date}`} />}>
        <Trash2 strokeWidth={1.75} aria-hidden="true" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Supprimer l’évaluation du {date}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>Elle disparaît de la fiche et du dossier d’audit.</AlertDialogDescription>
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
  );
}
