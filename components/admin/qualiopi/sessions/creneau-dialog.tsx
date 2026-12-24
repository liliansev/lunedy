"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { z } from "zod";
import { Button, Input } from "@/components/admin/controles";
import { type FormulaireCreneau, formulaireCreneauSchema } from "@/components/admin/qualiopi/sessions/schemas";
import { type PersonneChoix, SelecteurFormateurs } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { allerALaSalleInvalide, EditeurSalles } from "@/components/admin/salles-reunion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeInput } from "@/components/ui/time-input";
import { dateParis } from "@/lib/heure-paris";
import { FINE } from "@/lib/typographie";
import type { creneauSchema } from "@/lib/validations/qualiopi";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";
const SANS_LIVE = "aucun";

export type LiveChoix = { id: string; libelle: string };
export type CreneauExistant = { id: string; valeurs: Pick<FormulaireCreneau, "jour" | "debut" | "fin"> };

// Fenêtre d'un créneau : date et heures, intitulé, formateurs qui l'animent, salles de réunion. Dans l'administration et
// dans l'espace d'un formateur référent, qui n'a pas `lives` (le live lié ne se règle que dans l'administration).
export function FormulaireCreneauDialog({
  id,
  sessionId,
  lives,
  formateurs,
  stagiaires,
  valeurs,
  existants = [],
  signatures = 0,
  formateurASigne = false,
  horairesFiges = false,
  enregistrer,
  supprimer,
  fermer,
}: {
  id?: string;
  sessionId: string;
  lives?: LiveChoix[];
  // Formateurs et stagiaires de la session, à répartir
  formateurs: PersonneChoix[];
  stagiaires: PersonneChoix[];
  valeurs: FormulaireCreneau;
  // Créneaux déjà prévus dans la session : un chevauchement se signale, sans bloquer (deux groupes en parallèle)
  existants?: CreneauExistant[];
  signatures?: number;
  formateurASigne?: boolean;
  // Créneau déjà signé, vu par un formateur référent : ses heures ne changent plus
  horairesFiges?: boolean;
  enregistrer: (creneau: z.input<typeof creneauSchema>) => Promise<{ ok: true } | { ok: false; erreur: string }>;
  // Suppression proposée au pied de la fenêtre, confirmée d'un second clic (un créneau que personne n'a signé)
  supprimer?: () => Promise<{ ok: true } | { ok: false; erreur: string }>;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<FormulaireCreneau>({ resolver: zodResolver(formulaireCreneauSchema), defaultValues: valeurs });
  const [aSupprimer, setASupprimer] = useState(false);
  const [suppression, demarrerSuppression] = useTransition();
  const { errors, isSubmitting } = form.formState;
  const intitule = useWatch({ control: form.control, name: "intitule" });
  const [jour, debut, fin] = useWatch({ control: form.control, name: ["jour", "debut", "fin"] });
  const chevauche =
    debut && fin && debut < fin ? existants.find((c) => c.id !== id && c.valeurs.jour === jour && c.valeurs.debut < fin && debut < c.valeurs.fin) : undefined;
  const choixLives = [{ value: SANS_LIVE, label: "Aucun" }, ...(lives ?? []).map((l) => ({ value: l.id, label: l.libelle }))];

  // Qui anime une salle anime le créneau (même règle au serveur, ecrireCreneau) : il s'ajoute à la liste dès qu'une salle
  // le désigne, en sort si seule cette salle l'y avait mis, et ne s'en retire pas à la main.
  const [ajoutes, setAjoutes] = useState<string[]>([]);
  const [retenu, setRetenu] = useState<string | null>(null);
  function suivreAnimateurs(animateurs: string[]) {
    setRetenu(null);
    const affectes = form.getValues("formateursIds").filter((f) => animateurs.includes(f) || !ajoutes.includes(f));
    if (!affectes.length) return form.setValue("formateursIds", affectes);
    const nouveaux = animateurs.filter((f) => !affectes.includes(f));
    setAjoutes([...ajoutes, ...nouveaux]);
    form.setValue("formateursIds", [...new Set([...affectes, ...nouveaux])]);
  }
  function garderAnimateurs(ids: string[]) {
    const animateurs = form.getValues("salles").map((s) => s.formateurId);
    const retire = ids.length ? form.getValues("formateursIds").find((f) => !ids.includes(f) && animateurs.includes(f)) : undefined;
    setRetenu(retire ? (formateurs.find((f) => f.id === retire)?.nom ?? null) : null);
    return retire ? [...ids, retire] : ids;
  }

  async function envoyer(v: FormulaireCreneau) {
    setErreurServeur(null);
    try {
      const r = await enregistrer({
        id,
        sessionId,
        debut: dateParis(v.jour, v.debut).toISOString(),
        fin: dateParis(v.jour, v.fin).toISOString(),
        intitule: v.intitule,
        ...(lives ? { evenementId: v.evenementId || null } : {}),
        formateursIds: v.formateursIds,
        salles: v.salles,
      });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(id ? "Créneau modifié." : "Créneau ajouté.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  function confirmerSuppression() {
    if (!supprimer) return;
    if (!aSupprimer) return setASupprimer(true);
    demarrerSuppression(async () => {
      try {
        const r = await supprimer();
        if (!r.ok) return setErreurServeur(r.erreur);
        fermer();
        toast("Créneau supprimé.");
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreurServeur(ERREUR_RESEAU);
      }
    });
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer, allerALaSalleInvalide)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier le créneau" : "Nouveau créneau"}</DialogTitle>
        <DialogDescription>Heure de Paris</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {signatures || formateurASigne ? (
          <Alert variant="attention">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Ce créneau est déjà signé{FINE}:{" "}
              {horairesFiges ? "seule l’administration peut changer sa date et ses heures." : "ne changez ses heures que pour corriger une erreur de saisie."}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5 max-[420px]:grid-cols-2">
          <Field invalid={errors.jour ? true : undefined} className="gap-1.5 max-[420px]:col-span-2">
            <FieldLabel>Date</FieldLabel>
            <Controller
              control={form.control}
              name="jour"
              render={({ field }) => (
                <DatePicker
                  disabled={horairesFiges}
                  timeZone="Europe/Paris"
                  value={field.value || null}
                  onValueChange={(v) => field.onChange(typeof v === "string" ? v : "")}
                >
                  <InputGroup className="pr-1">
                    <DatePickerInput onBlur={field.onBlur} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
              )}
            />
            <FieldError match>{errors.jour?.message}</FieldError>
          </Field>
          <Field invalid={errors.debut ? true : undefined} className="gap-1.5">
            <FieldLabel>Début</FieldLabel>
            <Controller
              control={form.control}
              name="debut"
              render={({ field }) => (
                <TimeInput disabled={horairesFiges} value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />
              )}
            />
            <FieldError match>{errors.debut?.message}</FieldError>
          </Field>
          <Field invalid={errors.fin ? true : undefined} className="gap-1.5">
            <FieldLabel>Fin</FieldLabel>
            <Controller
              control={form.control}
              name="fin"
              render={({ field }) => (
                <TimeInput disabled={horairesFiges} value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />
              )}
            />
            <FieldError match>{errors.fin?.message}</FieldError>
          </Field>
        </div>
        {chevauche ? (
          <Alert variant="attention" role="status">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Un créneau existe déjà ce jour-là, de {chevauche.valeurs.debut} à {chevauche.valeurs.fin}. Vous pouvez continuer si deux groupes travaillent en
              parallèle.
            </AlertDescription>
          </Alert>
        ) : null}
        <Field invalid={errors.intitule ? true : undefined} className="gap-1.5">
          <FieldLabel>Intitulé (facultatif)</FieldLabel>
          <Input autoComplete="off" {...form.register("intitule")} />
          {intitule ? null : <FieldExemple>Classe virtuelle 1</FieldExemple>}
          <FieldError match>{errors.intitule?.message}</FieldError>
        </Field>
        {formateurs.length > 1 ? (
          <Field className="gap-1.5">
            <FieldLabel>Formateurs du créneau</FieldLabel>
            <Controller
              control={form.control}
              name="formateursIds"
              render={({ field }) => (
                <SelecteurFormateurs formateurs={formateurs} valeur={field.value} onChange={(ids) => field.onChange(garderAnimateurs(ids))} />
              )}
            />
            {retenu ? (
              <p role="status" className="texte-meta font-medium text-warn-text">
                {retenu} anime une salle{FINE}: changez d’abord la salle.
              </p>
            ) : (
              <FieldDescription>Sans choix{FINE}: tous ceux de la session</FieldDescription>
            )}
          </Field>
        ) : null}
        {lives ? (
          <Field className="gap-1.5">
            <FieldLabel>Live de la plateforme (facultatif)</FieldLabel>
            <Controller
              control={form.control}
              name="evenementId"
              render={({ field }) => (
                <Select items={choixLives} value={field.value || SANS_LIVE} onValueChange={(v) => field.onChange(!v || v === SANS_LIVE ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-80">
                    {choixLives.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        ) : null}
        <Controller
          control={form.control}
          name="salles"
          render={({ field }) => (
            <EditeurSalles
              salles={field.value}
              onChange={(salles) => {
                field.onChange(salles);
                suivreAnimateurs(salles.map((s) => s.formateurId).filter(Boolean));
              }}
              nouvelle={(n) => ({ libelle: `Salle ${n}`, url: "", formateurId: "", inscriptions: [] })}
              erreurs={errors.salles}
              aide="Sans salle, le lien de la session sert"
              formateurs={formateurs}
              stagiaires={stagiaires}
            />
          )}
        />
        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        {supprimer ? (
          <Button type="button" variant={aSupprimer ? "destructive" : "ghost"} className="sm:mr-auto" chargement={suppression} onClick={confirmerSuppression}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            {aSupprimer ? "Confirmer la suppression" : "Supprimer"}
          </Button>
        ) : null}
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {id ? "Enregistrer" : "Ajouter le créneau"}
        </Button>
      </DialogFooter>
    </form>
  );
}
