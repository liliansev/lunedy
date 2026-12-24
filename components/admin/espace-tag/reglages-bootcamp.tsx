"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarX2, Columns2, Eye, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { basculerReglageBootcamp, enregistrerReglagesBootcamp } from "@/app/(admin)/admin/groupes/[id]/actions";
import { Button, Textarea } from "@/components/admin/controles";
import { ControleSegmente } from "@/components/controle-segmente";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Alert } from "@/components/ui/alert";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { TimeInput } from "@/components/ui/time-input";
import { toastAnnulable } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre, guillemets, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { CONSIGNE_SUJET_MAX, type ReglagesBootcampEntree, reglagesBootcampSchema, THEME_MAX } from "@/lib/validations/bootcamp";

type Vue = "ecrire" | "cote" | "apercu";
type Interrupteur = "suiviPresence" | "themesLives" | "sujetProjet";

// Ce que chaque réglage change pour les élèves, en une ligne sous l'interrupteur (2026-11-13, à la place de paragraphes
// de trois lignes) ; `fait` et `defait` : le toast de la bascule.
const INTERRUPTEURS: { nom: Interrupteur; libelle: string; effet: string; fait: string; defait: string }[] = [
  {
    nom: "suiviPresence",
    libelle: "Suivre la présence aux lives",
    fait: "Présence aux lives suivie",
    defait: "Présence aux lives plus suivie",
    effet: `Noté au clic sur ${guillemets("Rejoindre")}, corrigé à la main`,
  },
  {
    nom: "themesLives",
    libelle: "Thèmes des lives proposés par les élèves",
    fait: "Thèmes des lives ouverts aux élèves",
    defait: "Thèmes des lives fermés aux élèves",
    effet: `Sous chaque live à venir, ${THEME_MAX}${INSECABLE}caractères au plus`,
  },
  {
    nom: "sujetProjet",
    libelle: "Demander un sujet de projet",
    fait: "Sujet de projet demandé aux élèves",
    defait: "Sujet de projet plus demandé",
    effet: `Validé par vous, un e-mail à chaque décision`,
  },
];

// Réglages du bootcamp d'un groupe d'accès : trois interrupteurs enregistrés dès la bascule (comme « Mon compte »), avec
// « Annuler » dans le toast pendant 10 s ; puis, pour le sujet de projet, la consigne en Markdown (Écrire, Côte à côte,
// Aperçu, comme la présentation d'une vitrine) et une date limite facultative en heure de Paris, qui gardent leur bouton
// « Enregistrer ». La consigne et la date restent gardées quand le sujet est coupé ; une consigne en cours de saisie
// n'est pas effacée par la bascule d'un interrupteur.
// `lives` faux (fonction coupée dans les réglages) : seuls les réglages sans lien avec les lives restent (sujet de projet).
export function ReglagesBootcamp({ tagId, valeurs, lives = true }: { tagId: string; valeurs: ReglagesBootcampEntree; lives?: boolean }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [vue, setVue] = useState<Vue>("cote");
  const form = useForm<ReglagesBootcampEntree>({ resolver: zodResolver(reglagesBootcampSchema), defaultValues: valeurs });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [sujetProjet, consigne, jourLimite] = useWatch({ control: form.control, name: ["sujetProjet", "consigneSujet", "sujetAvantJour"] });
  const apercu = useDeferredValue(consigne);

  const [, demarrer] = useTransition();

  // Valeurs enregistrées changées (page rafraîchie après un enregistrement) : le formulaire en repart, sans perdre ce
  // qui est en cours de saisie (consigne, date).
  const { reset } = form;
  const { suiviPresence, themesLives, sujetProjet: sujetEnregistre, consigneSujet, sujetAvantJour, sujetAvantHeure } = valeurs;
  useEffect(
    () => reset({ suiviPresence, themesLives, sujetProjet: sujetEnregistre, consigneSujet, sujetAvantJour, sujetAvantHeure }, { keepDirtyValues: true }),
    [reset, suiviPresence, themesLives, sujetEnregistre, consigneSujet, sujetAvantJour, sujetAvantHeure],
  );

  // Bascule : la valeur change tout de suite (sans compter comme une modification à enregistrer), le serveur suit ; un
  // refus la remet. `annulation` : le retour en arrière demandé par le toast, sans nouveau toast annulable.
  function basculer(nom: Interrupteur, actif: boolean, annulation = false) {
    const { fait, defait } = INTERRUPTEURS.find((i) => i.nom === nom)!;
    setErreurServeur(null);
    form.resetField(nom, { defaultValue: actif });
    demarrer(async () => {
      try {
        const r = await basculerReglageBootcamp({ tagId, interrupteur: nom, actif });
        if (!r.ok) {
          form.resetField(nom, { defaultValue: !actif });
          return void toast.error(r.erreur);
        }
        const message = `${actif ? fait : defait}${FINE}: les élèves le voient dans leur espace.`;
        if (annulation) toast.success(message);
        else toastAnnulable(message, () => basculer(nom, !actif, true));
        router.refresh();
      } catch (erreur) {
        form.resetField(nom, { defaultValue: !actif });
        toast.error(echecAction("groupe d’accès, réglage du bootcamp", erreur));
      }
    });
  }

  async function envoyer(v: ReglagesBootcampEntree) {
    setErreurServeur(null);
    try {
      const r = await enregistrerReglagesBootcamp({ tagId, reglages: v });
      if (!r.ok) return setErreurServeur(r.erreur);
      form.reset(v);
      toast.success(`Réglages enregistrés${FINE}: les élèves voient le changement dans leur espace.`);
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction("groupe d’accès, réglages du bootcamp", erreur));
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="@container grid">
      <ul className="grid">
        {INTERRUPTEURS.filter(({ nom }) => lives || nom === "sujetProjet").map(({ nom, libelle, effet }) => (
          <li key={nom} className="border-b border-line px-4 py-3.5 last:border-b-0">
            <Controller
              control={form.control}
              name={nom}
              render={({ field }) => (
                <Field orientation="horizontal" className="items-start gap-3">
                  <Switch checked={field.value} onCheckedChange={(coche) => basculer(nom, coche)} className="mt-0.5" />
                  <FieldContent className="grid gap-0.5">
                    <FieldLabel className="text-sm font-medium">{libelle}</FieldLabel>
                    <FieldDescription>{effet}</FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          </li>
        ))}
      </ul>

      {sujetProjet ? (
        <div className="grid border-y border-line">
          {/* Consigne : même éditeur que la présentation d'une vitrine, sur toute la largeur de la carte */}
          <Field invalid={errors.consigneSujet ? true : undefined} className="grid gap-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-1.5">
              <FieldLabel className="px-1 text-sm font-medium">Consigne du sujet de projet</FieldLabel>
              <ControleSegmente
                etiquette="Affichage de l’éditeur de la consigne"
                valeur={vue}
                onChange={(v) => setVue(v as Vue)}
                elements={[
                  { valeur: "ecrire", libelle: "Écrire", icone: <PenLine strokeWidth={1.75} aria-hidden="true" /> },
                  { valeur: "cote", libelle: "Côte à côte", icone: <Columns2 strokeWidth={1.75} aria-hidden="true" /> },
                  { valeur: "apercu", libelle: "Aperçu", icone: <Eye strokeWidth={1.75} aria-hidden="true" /> },
                ]}
              />
            </div>
            <div className={cn("grid min-h-[220px]", vue === "cote" && "@min-[760px]:grid-cols-2")}>
              <div className={cn(vue === "apercu" && "hidden")}>
                <Textarea
                  autoResize={false}
                  spellCheck
                  maxLength={CONSIGNE_SUJET_MAX}
                  placeholder={`Décrivez le projet que vous voulez automatiser pendant le bootcamp${FINE}:\n\n- l’outil ou le processus de départ\n- ce que le scénario doit faire\n- le résultat attendu à la fin`}
                  // Éditeur posé à fond perdu dans la carte : ni contour, ni ombre, ni coins ; anneau rentré au focus.
                  className="block size-full min-h-[220px] resize-y rounded-none border-0 bg-surface px-bloc py-[18px] font-mono text-base leading-[1.75] shadow-none hover:border-0 focus:border-0 focus:shadow-none focus-visible:shadow-[inset_0_0_0_2px_var(--primary)] @min-[760px]:text-[0.875rem] pointer-coarse:text-base"
                  {...form.register("consigneSujet", { onChange: () => setErreurServeur(null) })}
                />
              </div>
              <div
                className={cn(
                  "grid min-w-0 content-start gap-3 border-line bg-background px-bloc py-[18px]",
                  vue === "ecrire" && "hidden",
                  vue === "cote" && "border-t @min-[760px]:border-t-0 @min-[760px]:border-l",
                )}
              >
                <span className="surtitre">Aperçu</span>
                {apercu.trim() ? (
                  <ContenuMarkdown source={apercu} />
                ) : (
                  <p className="texte-meta text-ink-3">Rien à afficher{FINE}: écrivez la consigne à gauche</p>
                )}
              </div>
            </div>
            <FieldDescription className="max-w-none! border-t border-line px-4 py-2.5">
              Facultative, au-dessus du champ du sujet <span className="donnee text-xs">{formaterNombre(consigne.length)}</span>
              {FINE}/{FINE}
              <span className="donnee text-xs">{formaterNombre(CONSIGNE_SUJET_MAX)}</span>
            </FieldDescription>
            <FieldError match className="px-4 pb-3">
              {errors.consigneSujet?.message}
            </FieldError>
          </Field>

          {/* La légende, cachée, nomme le groupe ; l'aide sous les champs le décrit. */}
          <FieldSet className="gap-1.5 border-t border-line px-4 py-4">
            <FieldLegend className="sr-only">Date limite du sujet de projet</FieldLegend>
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
              <Field invalid={errors.sujetAvantJour ? true : undefined} className="w-[164px] gap-1.5">
                <FieldLabel>Date limite</FieldLabel>
                <Controller
                  control={form.control}
                  name="sujetAvantJour"
                  render={({ field }) => (
                    <DatePicker
                      timeZone="Europe/Paris"
                      value={field.value || null}
                      onValueChange={(v) => {
                        setErreurServeur(null);
                        field.onChange(typeof v === "string" ? v : "");
                      }}
                    >
                      <InputGroup className="pr-1">
                        <DatePickerInput onBlur={field.onBlur} />
                        <DatePickerTrigger />
                      </InputGroup>
                      <DatePickerContent />
                    </DatePicker>
                  )}
                />
                <FieldError match>{errors.sujetAvantJour?.message}</FieldError>
              </Field>
              <Field invalid={errors.sujetAvantHeure ? true : undefined} className="w-[112px] gap-1.5">
                <FieldLabel>Heure</FieldLabel>
                <Controller
                  control={form.control}
                  name="sujetAvantHeure"
                  render={({ field }) => (
                    <TimeInput
                      value={field.value || null}
                      onValueChange={(v) => {
                        setErreurServeur(null);
                        field.onChange(v ?? "");
                      }}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                <FieldError match>{errors.sujetAvantHeure?.message}</FieldError>
              </Field>
              {jourLimite ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-[30px]"
                  onClick={() => {
                    form.setValue("sujetAvantJour", "", { shouldDirty: true });
                    form.setValue("sujetAvantHeure", "", { shouldDirty: true });
                  }}
                >
                  <CalendarX2 strokeWidth={1.75} aria-hidden="true" />
                  Sans date limite
                </Button>
              ) : null}
            </div>
            <FieldDescription>
              Facultative, heure de Paris{FINE}; sans heure, 23{INSECABLE}h{INSECABLE}59
            </FieldDescription>
          </FieldSet>
        </div>
      ) : null}

      {/* Seuls la consigne et la date s'enregistrent par un bouton : les interrupteurs le sont à la bascule. */}
      {sujetProjet || erreurServeur ? (
        <div className="grid gap-3 px-4 py-4">
          {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
          {sujetProjet ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
                Enregistrer la consigne et la date
              </Button>
              {isDirty ? <span className="texte-meta text-ink-3">Modifications non enregistrées.</span> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
