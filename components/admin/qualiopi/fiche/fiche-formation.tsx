"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, Info, TriangleAlert } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { enregistrerFiche } from "@/app/(admin)/admin/formations/qualiopi-actions";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { Input, Textarea } from "@/components/admin/controles";
import { champsManquantsFiche } from "@/components/admin/qualiopi/fiche/champs";
import { SectionPliable } from "@/components/admin/reglages/pliable";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldContent, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import { confirmerEnregistrement } from "@/lib/formulaire-suivi";
import { FINE, INSECABLE } from "@/lib/typographie";
import { type FicheFormation, ficheFormationSchema, MODALITES_PEDAGOGIQUES } from "@/lib/validations/qualiopi";

type Entree = z.input<typeof ficheFormationSchema>;
type Sortie = z.output<typeof ficheFormationSchema>;
type ChampTexte = Exclude<keyof Entree, "publique" | "dureeHeures" | "modalite">;

const LIBELLES_MODALITE: Record<(typeof MODALITES_PEDAGOGIQUES)[number], string> = {
  distanciel: "À distance",
  presentiel: "En présentiel",
  mixte: "Mixte",
};

const versFormulaire = (f: FicheFormation): Entree => ({
  publique: f.publique,
  objectifs: f.objectifs ?? "",
  prerequis: f.prerequis ?? "",
  publicVise: f.publicVise ?? "",
  dureeHeures: f.dureeHeures ?? null,
  modalite: f.modalite ?? null,
  delaiAcces: f.delaiAcces ?? "",
  tarif: f.tarif ?? "",
  methodes: f.methodes ?? "",
  modalitesEvaluation: f.modalitesEvaluation ?? "",
  accessibilite: f.accessibilite ?? "",
  certification: f.certification ?? "",
  debouches: f.debouches ?? "",
});

// Fiche Qualiopi d'une formation (indicateurs 1, 3, 5 et 6) : ce que montre sa page de programme publique. Enregistrée
// seule comme le reste du constructeur : en quittant un champ, en basculant la publication. La page publique n'existe
// que pour une formation publiée dont la fiche est publique.
export function FicheFormationQualiopi({ formationId, slug, publiee, fiche }: { formationId: string; slug: string; publiee: boolean; fiche: FicheFormation }) {
  const { suivre } = useEnregistrement();
  const form = useForm<Entree, unknown, Sortie>({ resolver: zodResolver(ficheFormationSchema), defaultValues: versFormulaire(fiche), mode: "onBlur" });
  const { errors, dirtyFields } = form.formState;
  const valeurs = useWatch({ control: form.control });
  const manquants = champsManquantsFiche(valeurs);
  const adresse = `/programme/${slug}`;

  async function envoyer(v: Sortie) {
    const envoyees = structuredClone(form.getValues());
    const r = await suivre(() => enregistrerFiche({ formationId, fiche: v }), { cle: `fiche:${formationId}` });
    if (r?.ok) confirmerEnregistrement(form, envoyees);
  }
  const enregistrerSiModifie = () => {
    if (Object.keys(dirtyFields).length) form.handleSubmit(envoyer)().catch(console.error);
  };
  const enregistrerMaintenant = () => form.handleSubmit(envoyer)().catch(console.error);

  // Bloc replié : ce qui manque encore pour l'indicateur 1, sinon complet
  const resume = (...cles: (keyof FicheFormation)[]) => {
    const vides = champsManquantsFiche(valeurs, cles);
    return vides.length ? <span className="text-warn-text">{`À compléter${FINE}: ${vides.join(", ")}`}</span> : "Complet";
  };
  const erreur = (...cles: (keyof Entree)[]) => cles.some((c) => errors[c]);

  const texte = (nom: ChampTexte, libelle: string, options: { exemple?: string; description?: string } = {}) => (
    <Field invalid={errors[nom] ? true : undefined} className="gap-1.5">
      <FieldLabel>{libelle}</FieldLabel>
      <Textarea rows={1} {...form.register(nom, { onBlur: enregistrerSiModifie })} />
      {options.description ? <FieldDescription>{options.description}</FieldDescription> : null}
      {options.exemple && !valeurs[nom] ? <FieldExemple>{options.exemple}</FieldExemple> : null}
      <FieldError match>{errors[nom]?.message}</FieldError>
    </Field>
  );

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-3 @min-[860px]:gap-carte">
      <SectionPliable id="fiche-publication" titre="Page publique" ouvertInitial>
        <div className="grid gap-3 px-4 py-4">
          <Controller
            control={form.control}
            name="publique"
            render={({ field }) => (
              <Field orientation="horizontal" className="items-start gap-3">
                <Switch
                  checked={Boolean(field.value)}
                  onCheckedChange={(coche) => {
                    field.onChange(coche);
                    enregistrerMaintenant();
                  }}
                  className="mt-0.5"
                />
                <FieldContent className="grid gap-0.5">
                  <FieldLabel className="text-sm font-medium">Page de programme publique</FieldLabel>
                  <FieldDescription>
                    Lisible sans compte, à l’adresse <span className="donnee text-ink-2">{adresse}</span>
                  </FieldDescription>
                </FieldContent>
              </Field>
            )}
          />
          {valeurs.publique && publiee ? (
            <a href={adresse} target="_blank" rel="noopener noreferrer" className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm">
              Voir la page publique
              <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          ) : null}
          {valeurs.publique && !publiee ? (
            <Alert variant="info">
              <Info strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>La page s’ouvrira quand la formation sera publiée.</AlertDescription>
            </Alert>
          ) : null}
          {valeurs.publique && manquants.length ? (
            <Alert variant="attention">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>
                Pour l’indicateur 1, il manque{FINE}: {manquants.join(", ")}.
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      </SectionPliable>

      <SectionPliable
        id="fiche-objectifs"
        titre="Objectifs et public"
        resume={resume("objectifs", "publicVise", "prerequis", "accessibilite")}
        force={erreur("objectifs", "publicVise", "prerequis", "accessibilite")}
      >
        <div className="grid gap-5 px-4 py-5">
          {texte("objectifs", "Objectifs", {
            description: "Opérationnels et évaluables, en liste (Markdown accepté)",
            exemple: "Conduire un entretien de recrutement structuré",
          })}
          {texte("publicVise", "Public visé", { exemple: "Indépendants et salariés de TPE" })}
          {texte("prerequis", "Prérequis", { exemple: "Aucun, sinon savoir utiliser un tableur" })}
          {texte("accessibilite", "Accessibilité aux personnes en situation de handicap", {
            description: "Adaptations possibles et contact du référent handicap",
          })}
        </div>
      </SectionPliable>

      <SectionPliable
        id="fiche-deroulement"
        titre="Déroulement"
        resume={resume("dureeHeures", "modalite", "delaiAcces", "tarif", "methodes", "modalitesEvaluation")}
        force={erreur("dureeHeures", "delaiAcces", "tarif", "methodes", "modalitesEvaluation")}
      >
        <div className="grid gap-5 px-4 py-5">
          <div className="grid gap-5 @min-[560px]:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
            <Field invalid={errors.dureeHeures ? true : undefined} className="gap-1.5">
              <FieldLabel>Durée en heures</FieldLabel>
              <Controller
                control={form.control}
                name="dureeHeures"
                render={({ field }) => (
                  <NumberInput min={0} max={10000} step={0.5} value={field.value ?? null} onValueChange={(v) => field.onChange(v)}>
                    <NumberInputGroup>
                      <NumberInputControl ref={field.ref} autoComplete="off" onBlur={enregistrerSiModifie} />
                    </NumberInputGroup>
                  </NumberInput>
                )}
              />
              <FieldError match>{errors.dureeHeures?.message}</FieldError>
            </Field>
            <FieldSet className="grid gap-2">
              <FieldLegend className="text-sm font-medium text-ink">Modalité</FieldLegend>
              <Controller
                control={form.control}
                name="modalite"
                render={({ field }) => (
                  <RadioGroup<(typeof MODALITES_PEDAGOGIQUES)[number]>
                    value={field.value ?? null}
                    onValueChange={(v) => {
                      if (!v) return;
                      field.onChange(v);
                      enregistrerMaintenant();
                    }}
                    className="flex flex-wrap gap-x-5 gap-y-1"
                  >
                    {MODALITES_PEDAGOGIQUES.map((m) => (
                      <label key={m} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                        <Radio value={m} />
                        {LIBELLES_MODALITE[m]}
                      </label>
                    ))}
                  </RadioGroup>
                )}
              />
            </FieldSet>
          </div>
          {texte("delaiAcces", "Délai d’accès", { exemple: `Accès aux contenus sous 48${INSECABLE}h après l’inscription` })}
          {texte("tarif", "Tarif", { exemple: `490${INSECABLE}€ TTC, finançable par le CPF` })}
          {texte("methodes", "Méthodes mobilisées", { exemple: "Vidéos, exercices pratiques, classes virtuelles" })}
          {texte("modalitesEvaluation", "Modalités d’évaluation", { exemple: "Quiz par module, projet final corrigé" })}
        </div>
      </SectionPliable>

      <SectionPliable
        id="fiche-certification"
        titre="Certification"
        resume={valeurs.certification || "Facultatif"}
        force={erreur("certification", "debouches")}
      >
        <div className="grid gap-5 px-4 py-5">
          <Field invalid={errors.certification ? true : undefined} className="gap-1.5">
            <FieldLabel>Certification visée</FieldLabel>
            <Input autoComplete="off" {...form.register("certification", { onBlur: enregistrerSiModifie })} />
            <FieldDescription>Formation certifiante seulement{FINE}: intitulé, code RNCP ou RS, certificateur</FieldDescription>
            <FieldError match>{errors.certification?.message}</FieldError>
          </Field>
          {texte("debouches", "Débouchés et suites de parcours", {})}
        </div>
      </SectionPliable>
    </form>
  );
}
