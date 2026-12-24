"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarX2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerInscriptions } from "@/app/(admin)/admin/offres/actions";
import { Button } from "@/components/admin/controles";
import { soumettre, useFormulaireEtape } from "@/components/admin/offres/etapes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { TimeInput } from "@/components/ui/time-input";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";
import { type FormulaireInscriptionsInput, formulaireInscriptionsSchema, HEURE_FIN_PAR_DEFAUT, PLACES_MAX, placesSaisies } from "@/lib/validations/offres";

const CHAMPS = ["jour", "heure", "places"] as const;

// Ce que le serveur enregistre d'une saisie, réécrit comme le formulaire l'affiche : sans heure, 23:59 quand un jour est
// choisi ; places normalisées (« 030 » devient 30, « 1 000 » devient 1000). Le formulaire en repart après un
// enregistrement, pour ne plus se dire modifié quand la page rafraîchie rend les mêmes valeurs.
function commeEnregistre(v: FormulaireInscriptionsInput): FormulaireInscriptionsInput {
  const jour = v.jour.trim();
  const places = v.places.trim() ? placesSaisies(v.places) : null;
  return { jour, heure: jour ? v.heure.trim() || HEURE_FIN_PAR_DEFAUT : "", places: places === null ? "" : String(places) };
}

// Inscriptions d'une offre (lib/ventes.ts) : fin des inscriptions en date et heure de Paris, et nombre de places, tous
// deux facultatifs. Une date passée est permise : elle ferme les inscriptions tout de suite. L'enregistrement aligne les
// liens de paiement (synchroniserLiens) : éteints quand les inscriptions ferment, rallumés quand elles rouvrent. L'état
// calculé se lit dans l'en-tête de la page ; la règle des inscrits, à l'étape Participants. Enregistré par le pied de
// l'étape (« Enregistrer », « Continuer », ⌘S) ou par Entrée.
export function FormulaireInscriptions({ offreId, valeurs }: { offreId: string; valeurs: FormulaireInscriptionsInput }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [avertissement, setAvertissement] = useState<string | null>(null);
  const form = useForm<FormulaireInscriptionsInput>({ resolver: zodResolver(formulaireInscriptionsSchema), defaultValues: valeurs });
  const { errors, isSubmitting, isDirty } = form.formState;
  const jourSaisi = useWatch({ control: form.control, name: "jour" });

  // Valeurs enregistrées changées (enregistrement ici ou dans un autre onglet, page rafraîchie) : le formulaire en repart.
  const { reset } = form;
  const { jour, heure, places } = valeurs;
  useEffect(() => reset({ jour, heure, places }), [reset, jour, heure, places]);

  const effacerMessages = () => {
    setErreurServeur(null);
    setAvertissement(null);
  };

  // Vrai si c'est enregistré (Continuer passe alors à l'étape suivante, même si les liens n'ont pas pu suivre : c'est
  // dit par l'avertissement, et le tour des inscriptions rattrape).
  async function envoyer(v: FormulaireInscriptionsInput) {
    effacerMessages();
    try {
      const r = await enregistrerInscriptions({ offreId, inscriptions: v });
      if (!r.ok) {
        setErreurServeur(r.erreur);
        return false;
      }
      form.reset(commeEnregistre(v));
      const { eteints, rallumes } = r.donnees;
      if (r.donnees.avertissement) {
        setAvertissement(r.donnees.avertissement);
        // Aussi en toast : « Continuer » quitte l'étape, et l'alerte avec elle.
        toast.warning(r.donnees.avertissement, { duration: 12_000 });
      }
      toast.success("Inscriptions enregistrées.", {
        description: eteints
          ? `${eteints > 1 ? `Les ${eteints} liens de paiement sont désactivés` : "Le lien de paiement est désactivé"} jusqu’à la réouverture des inscriptions.`
          : rallumes
            ? `${rallumes > 1 ? `Les ${rallumes} liens de paiement sont de nouveau actifs` : "Le lien de paiement est de nouveau actif"}.`
            : undefined,
      });
      router.refresh();
      return true;
    } catch (erreur) {
      setErreurServeur(echecAction("offres, inscriptions", erreur));
      return false;
    }
  }

  useFormulaireEtape({
    modifie: isDirty,
    occupe: isSubmitting,
    enregistrer: () => soumettre(form.handleSubmit, envoyer),
    abandonner: () => {
      effacerMessages();
      reset({ jour, heure, places });
    },
  });

  const decrit = (nom: (typeof CHAMPS)[number]) => (errors[nom] ? `inscriptions-aide inscriptions-${nom}-erreur` : "inscriptions-aide");

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-4 px-4 py-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        {/* « Sans date de fin » sous la date qu'il efface, pas à côté des places */}
        <div className="grid justify-items-start gap-1">
          <Field invalid={errors.jour ? true : undefined} className="w-[176px] gap-1.5">
            <FieldLabel>Fin des inscriptions</FieldLabel>
            <Controller
              control={form.control}
              name="jour"
              render={({ field }) => (
                <DatePicker
                  value={field.value || null}
                  onValueChange={(v) => {
                    effacerMessages();
                    field.onChange(v ?? "");
                  }}
                >
                  <InputGroup className="pr-1">
                    <DatePickerInput ref={field.ref} onBlur={field.onBlur} placeholder="jj/mm/aaaa" aria-describedby={decrit("jour")} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
              )}
            />
          </Field>
          {jourSaisi ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-2"
              onClick={() => {
                effacerMessages();
                form.setValue("jour", "", { shouldDirty: true });
                form.setValue("heure", "", { shouldDirty: true });
              }}
            >
              <CalendarX2 strokeWidth={1.75} aria-hidden="true" />
              Sans date de fin
            </Button>
          ) : null}
        </div>
        <Field invalid={errors.heure ? true : undefined} className="w-[112px] gap-1.5">
          <FieldLabel>Heure</FieldLabel>
          <Controller
            control={form.control}
            name="heure"
            render={({ field }) => (
              <TimeInput
                value={field.value || null}
                onValueChange={(v) => {
                  effacerMessages();
                  field.onChange(v ?? "");
                }}
                aria-describedby={decrit("heure")}
              />
            )}
          />
        </Field>
        <Field invalid={errors.places ? true : undefined} className="w-[112px] gap-1.5">
          <FieldLabel>Places</FieldLabel>
          <Controller
            control={form.control}
            name="places"
            render={({ field }) => (
              <NumberInput
                value={field.value.trim() ? placesSaisies(field.value) : null}
                onValueChange={(v) => {
                  effacerMessages();
                  field.onChange(v === null ? "" : String(v));
                }}
                min={1}
                max={PLACES_MAX}
              >
                <NumberInputGroup>
                  <NumberInputControl
                    ref={field.ref}
                    autoComplete="off"
                    placeholder="Illimitées"
                    aria-describedby={decrit("places")}
                    className="font-mono placeholder:font-sans"
                  />
                </NumberInputGroup>
              </NumberInput>
            )}
          />
        </Field>
      </div>
      {/* Erreurs sous la rangée de champs (trop étroits pour un message) : chaque champ les lit par aria-describedby */}
      {CHAMPS.map((champ) =>
        errors[champ] ? (
          <p key={champ} id={`inscriptions-${champ}-erreur`} className="texte-meta -mt-2 text-error">
            {errors[champ]?.message}
          </p>
        ) : null,
      )}
      <p id="inscriptions-aide" className="texte-meta text-ink-3">
        Heure de Paris{FINE}; sans heure, <span className="donnee">23:59</span>
      </p>

      {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      {avertissement ? (
        <Alert variant="attention">
          <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>{avertissement}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
