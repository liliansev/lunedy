"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Columns2, Eye, PenLine, TriangleAlert, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerVitrine } from "@/app/(admin)/admin/offres/actions";
import { Button, Input } from "@/components/admin/controles";
import { DateInput } from "@/components/ui/date-input";
import { periodeProgramme } from "@/components/admin/offres/affichage";
import { soumettre, useFormulaireEtape } from "@/components/admin/offres/etapes";
import { ControleSegmente } from "@/components/controle-segmente";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { NOM_OFFRE_MAX } from "@/lib/validations/offres";
import { ACCROCHE_MAX, normaliserSlug, PRESENTATION_MAX, SLUG_MAX, slugVitrine, type VitrineEntree, vitrineSchema } from "@/lib/validations/vitrines";

type Vue = "ecrire" | "cote" | "apercu";

// Largeur de l'éditeur sous laquelle « Côte à côte » n'a plus la place (deux colonnes de 400 px) : « Écrire » par défaut,
// « Côte à côte » n'est plus proposé (seuil du contrôle segmenté, mesuré sur le même conteneur, le formulaire).
const COTE_A_COTE_MIN = 800;

// Jour saisi (AAAA-MM-JJ) en date, à midi UTC : le même jour à Paris, pour l'aperçu des dates du programme.
const jourEnDate = (jour: string) => (/^\d{4}-\d{2}-\d{2}$/.test(jour) ? new Date(`${jour}T12:00:00Z`) : null);

// Vitrine d'une offre : son nom public (titre de la page, produit Stripe, admin) et la page /offres/<adresse> du
// catalogue des élèves. L'adresse, tirée du nom à la création, ne change que si l'admin la retouche (un lien collé
// ailleurs mènerait sinon nulle part) ; tant que la vitrine n'est pas publiée, « Reprendre le nom » la recalcule.
// Présentation en Markdown, avec l'aperçu au rendu des leçons (components/lecon/contenu-markdown.tsx), comme la page
// d'aide des réglages : saisie en Inter (de la prose), « Écrire » par défaut quand l'éditeur est trop étroit pour
// « Côte à côte » (téléphone). Enregistré par le pied de l'étape (« Enregistrer », « Continuer », ⌘S). La
// publication dans le catalogue a son étape (Publication) : `publiee` (l'état enregistré) sert seulement à prévenir
// qu'une adresse publiée va changer et à dire, après l'enregistrement, si les élèves la voient.
export function FormulaireVitrine({ offreId, valeurs, publiee }: { offreId: string; valeurs: VitrineEntree; publiee: boolean }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  // Choix de l'admin ; sans choix, « Côte à côte » si la place le permet, sinon « Écrire »
  const [vueChoisie, setVue] = useState<Vue | null>(null);
  const [etroit, setEtroit] = useState(false);
  const editeur = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = editeur.current;
    if (!el) return;
    const observateur = new ResizeObserver(() => {
      // Étape cachée (hidden) : pas de largeur, on garde la dernière mesure
      if (el.clientWidth) setEtroit(el.clientWidth < COTE_A_COTE_MIN);
    });
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);
  const vue: Vue = vueChoisie === "cote" && etroit ? "ecrire" : (vueChoisie ?? (etroit ? "ecrire" : "cote"));
  const [adresseEnregistree, setAdresseEnregistree] = useState(valeurs.slug);
  const form = useForm<VitrineEntree>({ resolver: zodResolver(vitrineSchema), defaultValues: valeurs });
  const { errors, isSubmitting, isDirty, isSubmitted } = form.formState;
  const [nom, slug, presentation, accroche, debut, fin] = useWatch({
    control: form.control,
    name: ["nom", "slug", "presentation", "accroche", "debut", "fin"],
  });
  // Ce que la vitrine annoncera, d'après les dates saisies (« Du 3 au 7 nov. 2026 »)
  const periode = periodeProgramme(jourEnDate(debut), jourEnDate(fin));
  const apercu = useDeferredValue(presentation);
  const proposee = slugVitrine(nom);
  // Adresse d'une vitrine déjà publiée changée : l'ancienne ne mènera plus à la page.
  const ancienneAdresse = publiee && slug !== adresseEnregistree ? adresseEnregistree : null;
  // Accroche saisie avant le plafond : l'erreur s'affiche dès l'ouverture (comme le sous-titre d'une formation), pas au
  // premier « Continuer » ; l'étape est déjà « à corriger » dans la navigation (bilan.ts).
  const accrocheInitiale = valeurs.accroche;
  const { trigger } = form;
  useEffect(() => {
    if (accrocheInitiale.trim().length > ACCROCHE_MAX) trigger("accroche").catch(console.error);
  }, [accrocheInitiale, trigger]);

  // Vrai si la vitrine est enregistrée (Continuer passe alors à l'étape suivante).
  async function envoyer(v: VitrineEntree) {
    setErreurServeur(null);
    try {
      const r = await enregistrerVitrine({ offreId, vitrine: v });
      if (!r.ok) {
        if (r.champ === "slug" || r.champ === "nom") form.setError(r.champ, { message: r.erreur }, { shouldFocus: true });
        else setErreurServeur(r.erreur);
        return false;
      }
      form.reset(v);
      setAdresseEnregistree(r.donnees.slug);
      toast.success(
        publiee
          ? `Vitrine enregistrée${FINE}: les élèves la voient dans le catalogue.`
          : `Vitrine enregistrée, en brouillon${FINE}: publiez-la à l’étape Publication.`,
      );
      // Nom changé, mais le produit Stripe garde l'ancien (page de paiement, factures).
      if (r.donnees.avertissement) toast.warning(r.donnees.avertissement, { duration: 12_000 });
      router.refresh();
      return true;
    } catch (erreur) {
      setErreurServeur(echecAction("offres, vitrine", erreur));
      return false;
    }
  }

  useFormulaireEtape({
    modifie: isDirty,
    occupe: isSubmitting,
    enregistrer: () => soumettre(form.handleSubmit, envoyer),
    abandonner: () => {
      setErreurServeur(null);
      form.reset();
    },
  });

  const erreur = (nom: keyof VitrineEntree) => <FieldError match>{errors[nom]?.message}</FieldError>;
  const invalide = (nom: keyof VitrineEntree) => (errors[nom] ? true : undefined);

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="@container grid">
      <div className="grid gap-5 px-4 py-4">
        <Field invalid={invalide("nom")} className="gap-1.5">
          <FieldLabel>Nom de l’offre</FieldLabel>
          <Input autoComplete="off" maxLength={NOM_OFFRE_MAX} {...form.register("nom")} />
          <FieldDescription>Titre de la vitrine et de la facture</FieldDescription>
          {erreur("nom")}
        </Field>

        <Field invalid={invalide("slug")} className="gap-1.5">
          <FieldLabel>Adresse</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            <Controller
              control={form.control}
              name="slug"
              render={({ field }) => (
                <InputGroup className="min-w-0 flex-[1_1_16rem]">
                  <InputGroupAddon className="font-mono text-[0.8125rem] font-normal">/offres/</InputGroupAddon>
                  <InputGroupInput
                    ref={field.ref}
                    name={field.name}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(e) => field.onChange(normaliserSlug(e.target.value))}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={SLUG_MAX}
                    className="pl-0 font-mono text-[0.875rem] [font-variant-ligatures:none] pointer-coarse:text-base"
                  />
                </InputGroup>
              )}
            />
            {!publiee && proposee && slug !== proposee ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => form.setValue("slug", proposee, { shouldDirty: true, shouldValidate: isSubmitted })}
              >
                <Undo2 strokeWidth={1.75} aria-hidden="true" />
                Reprendre le nom
              </Button>
            ) : null}
          </div>
          <FieldDescription>Minuscules, chiffres et tirets</FieldDescription>
          {erreur("slug")}
          {ancienneAdresse ? (
            <Alert variant="attention">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>
                La vitrine est publiée{FINE}: une fois enregistrée, l’ancienne adresse <span className="donnee">/offres/{ancienneAdresse}</span> ne mènera plus
                à cette page. Mettez à jour les liens déjà partagés.
              </AlertDescription>
            </Alert>
          ) : null}
        </Field>

        <Field invalid={invalide("accroche")} className="gap-1.5">
          <FieldLabel>Accroche</FieldLabel>
          {/* Deux lignes au plus sous le titre de la vitrine. Une accroche plus longue, saisie avant ce plafond, reste dans le champ :
              l'enregistrement la refuse avec son erreur, sans rien couper. */}
          <Input autoComplete="off" maxLength={ACCROCHE_MAX} {...form.register("accroche")} />
          {/* Le compteur seul : au-delà de la limite, l'erreur du champ dit déjà « 90 caractères au plus » (2026-11-13). */}
          <FieldDescription>
            Deux lignes au plus ·{" "}
            <span className={cn("donnee text-xs", accroche.trim().length > ACCROCHE_MAX && "text-error")}>{accroche.trim().length}</span>
            {FINE}/{FINE}
            <span className="donnee text-xs">{ACCROCHE_MAX}</span>
          </FieldDescription>
          {accroche.trim() ? null : <FieldExemple>Cinq jours pour construire vos premiers scénarios.</FieldExemple>}
          {erreur("accroche")}
        </Field>

        <div className="grid gap-1.5">
          <div className="grid gap-3 @min-[520px]:grid-cols-2">
            {(["debut", "fin"] as const).map((nom) => (
              <Field key={nom} invalid={invalide(nom)} className="gap-1.5">
                <FieldLabel>{nom === "debut" ? "Début du programme" : "Fin du programme"}</FieldLabel>
                <Controller
                  control={form.control}
                  name={nom}
                  render={({ field }) => (
                    <DateInput
                      value={field.value || null}
                      onValueChange={(v) => field.onChange(v ?? "")}
                      onBlur={field.onBlur}
                      aria-describedby="vitrine-dates-aide"
                    />
                  )}
                />
                {erreur(nom)}
              </Field>
            ))}
          </div>
          <FieldDescription id="vitrine-dates-aide" aria-live="polite">
            {periode ? (
              <>
                Annoncées «{FINE}
                <span className="text-ink-2">{periode}</span>
                {FINE}»
              </>
            ) : (
              `Facultatives${FINE}; les horaires sont ceux des lives`
            )}
          </FieldDescription>
        </div>
      </div>

      {/* Présentation : même éditeur que la page d'aide (Écrire, Côte à côte, Aperçu), sur toute la largeur de la carte */}
      <div ref={editeur} className="grid border-t border-line" role="group" aria-labelledby="vitrine-presentation-titre">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-1.5">
          <label id="vitrine-presentation-titre" htmlFor="vitrine-presentation" className="px-1 text-sm font-medium">
            Présentation
          </label>
          <ControleSegmente
            etiquette="Affichage de l’éditeur de la présentation"
            valeur={vue}
            onChange={(v) => setVue(v as Vue)}
            elements={[
              { valeur: "ecrire", libelle: "Écrire", icone: <PenLine strokeWidth={1.75} aria-hidden="true" /> },
              { valeur: "cote", libelle: "Côte à côte", icone: <Columns2 strokeWidth={1.75} aria-hidden="true" />, masquerSous: COTE_A_COTE_MIN },
              { valeur: "apercu", libelle: "Aperçu", icone: <Eye strokeWidth={1.75} aria-hidden="true" /> },
            ]}
          />
        </div>
        <div className={cn("grid min-h-[280px]", vue === "cote" && "@min-[800px]:grid-cols-2")}>
          <div className={cn(vue === "apercu" && "hidden")}>
            <Textarea
              id="vitrine-presentation"
              autoResize={false}
              spellCheck
              maxLength={PRESENTATION_MAX}
              aria-invalid={errors.presentation ? true : undefined}
              aria-describedby={errors.presentation ? "vitrine-presentation-aide vitrine-presentation-erreur" : "vitrine-presentation-aide"}
              placeholder="Présentation en Markdown"
              className="block size-full min-h-[280px] resize-y rounded-none border-0 bg-surface px-bloc py-[18px] leading-[1.55] shadow-none hover:border-0 focus:shadow-[inset_0_0_0_2px_var(--primary)] aria-invalid:focus:shadow-[inset_0_0_0_2px_var(--error)]"
              {...form.register("presentation")}
            />
          </div>
          <div
            className={cn(
              "grid min-w-0 content-start gap-3 border-line bg-background px-bloc py-[18px]",
              vue === "ecrire" && "hidden",
              vue === "cote" && "border-t @min-[800px]:border-t-0 @min-[800px]:border-l",
            )}
          >
            <span className="surtitre">Aperçu</span>
            {apercu.trim() ? (
              <ContenuMarkdown source={apercu} />
            ) : (
              <p className="texte-meta text-ink-3">Rien à afficher{FINE}: écrivez la présentation à gauche.</p>
            )}
          </div>
        </div>
        {/* Une ligne (2026-11-13) : le compte, puis ce qui n'est pas à écrire (le contenu de l'offre s'affiche seul) */}
        <p id="vitrine-presentation-aide" className="texte-meta flex flex-wrap gap-x-1 border-t border-line px-4 py-2.5 text-ink-3">
          <span>
            <span className="donnee text-xs">{formaterNombre(presentation.length)}</span> caractère{presentation.length > 1 ? "s" : ""} ·
          </span>
          <span>le contenu de l’offre s’affiche seul</span>
        </p>
        {errors.presentation?.message ? (
          <div className="px-4 pb-3">
            <p id="vitrine-presentation-erreur" className="texte-meta text-error">
              {errors.presentation.message}
            </p>
          </div>
        ) : null}
      </div>

      {erreurServeur ? (
        <div className="border-t border-line px-4 py-4">
          <Alert variant="erreur">{erreurServeur}</Alert>
        </div>
      ) : null}
    </form>
  );
}
