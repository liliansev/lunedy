"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { creerQuestionnaire } from "@/app/(admin)/admin/questionnaires/actions";
import { Button } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";
import { LIBELLES_QUESTIONNAIRE, TYPES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

export type FormationChoix = { id: string; titre: string };
export type NoteModele = { type: (typeof TYPES_QUESTIONNAIRE)[number]; note: string };

// Valeur de la portée « Toutes les formations » dans la liste (formationId vide en base)
export const TOUTES = "toutes";

const schema = z.object({
  type: z.enum(TYPES_QUESTIONNAIRE),
  portee: z.string().min(1),
  depart: z.enum(["modele", "vide"]),
});
type Entree = z.infer<typeof schema>;

// « Nouveau questionnaire » : type, portée (toutes les formations ou une), départ d'un modèle (lib/qualiopi/modeles.ts) ou
// d'une page vide. Créé, il s'ouvre sur l'onglet Questions.
export function BoutonNouveauQuestionnaire({ formations, modeles }: { formations: FormationChoix[]; modeles: NoteModele[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        Nouveau questionnaire
      </BoutonEntete>
      <Dialog open={ouvert} onOpenChange={(valeur) => setOuvert(valeur)}>
        <DialogContent>
          <Formulaire formations={formations} modeles={modeles} fermer={() => setOuvert(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Formulaire({ formations, modeles, fermer }: { formations: FormationChoix[]; modeles: NoteModele[]; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({ resolver: zodResolver(schema), defaultValues: { type: "SATISFACTION_CHAUD", portee: TOUTES, depart: "modele" } });
  const { isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "type" });
  const note = modeles.find((m) => m.type === type)?.note;
  const items = [{ value: TOUTES, label: "Toutes les formations" }, ...formations.map((f) => ({ value: f.id, label: f.titre }))];

  async function envoyer(valeurs: Entree) {
    setErreur(null);
    const r = await creerQuestionnaire({
      type: valeurs.type,
      formationId: valeurs.portee === TOUTES ? null : valeurs.portee,
      modele: valeurs.depart === "modele",
    }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("questionnaires, création", e) }));
    if (!r.ok) return setErreur(r.erreur);
    form.reset();
    fermer();
    if (valeurs.depart === "modele" && !r.donnees.actif) {
      toast.info("Questionnaire créé, inactif.", {
        description: `Un autre questionnaire de ce type est déjà actif pour cette portée${FINE}: activez celui-ci quand il sera prêt.`,
      });
    } else if (!r.donnees.actif) {
      toast.info("Questionnaire créé, inactif.", { description: "Écrivez ses questions, puis activez-le." });
    }
    router.push(`/admin/questionnaires/${r.donnees.id}`);
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouveau questionnaire</DialogTitle>
        <DialogDescription>Rempli par les stagiaires de vos sessions</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <FieldSet className="grid gap-1">
              <FieldLegend variant="label">Type</FieldLegend>
              <RadioGroup value={field.value} onValueChange={(v) => v && field.onChange(v)} className="grid gap-0.5">
                {TYPES_QUESTIONNAIRE.map((t) => (
                  <label key={t} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                    <Radio value={t} />
                    {LIBELLES_QUESTIONNAIRE[t]}
                  </label>
                ))}
              </RadioGroup>
            </FieldSet>
          )}
        />
        <Controller
          control={form.control}
          name="portee"
          render={({ field }) => (
            <Field className="gap-1.5">
              <FieldLabel>Portée</FieldLabel>
              <Select items={items} value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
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
          name="depart"
          render={({ field }) => (
            <FieldSet className="grid gap-1">
              <FieldLegend variant="label">Départ</FieldLegend>
              <RadioGroup value={field.value} onValueChange={(v) => v && field.onChange(v)} className="grid gap-0.5">
                <label className="flex min-h-9 cursor-pointer items-start gap-2.5 py-1.5 text-sm">
                  <Radio value="modele" className="mt-0.5" />
                  <span className="grid gap-0.5">
                    <span>Partir du modèle</span>
                    {note ? <span className="texte-meta text-ink-3">{note}</span> : null}
                  </span>
                </label>
                <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                  <Radio value="vide" />
                  Partir d’une page vide
                </label>
              </RadioGroup>
            </FieldSet>
          )}
        />
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Créer le questionnaire
        </Button>
      </DialogFooter>
    </form>
  );
}
