"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { enregistrerFiche } from "@/app/(admin)/admin/formations/qualiopi-actions";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { Input, Textarea } from "@/components/admin/controles";
import { champsManquantsFiche } from "@/components/admin/qualiopi/fiche/champs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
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

// Une section au gabarit des réglages de la formation (titre à gauche dès 860 px, carte à droite)
function Section({ id, titre, children }: { id: string; titre: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-3 @min-[860px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @min-[860px]:gap-8">
      <div className="grid content-start gap-1 @min-[860px]:pt-4">
        <h2 id={id} className="titre-section">
          {titre}
        </h2>
      </div>
      <Card className="min-w-0 gap-0 py-0 dark:border-line-strong">{children}</Card>
    </section>
  );
}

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

  const texte = (nom: ChampTexte, libelle: string, options: { exemple?: string; description?: string; lignes?: number } = {}) => (
    <Field invalid={errors[nom] ? true : undefined} className="gap-1.5">
      <FieldLabel>{libelle}</FieldLabel>
      <Textarea rows={options.lignes ?? 2} className="min-h-10" {...form.register(nom, { onBlur: enregistrerSiModifie })} />
      {options.description ? <FieldDescription>{options.description}</FieldDescription> : null}
      {options.exemple && !valeurs[nom] ? <FieldExemple>{options.exemple}</FieldExemple> : null}
      <FieldError match>{errors[nom]?.message}</FieldError>
    </Field>
  );

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-carte">
      <Section id="fiche-publication" titre="Fiche Qualiopi">
        <div className="grid gap-3 px-5 py-4">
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
      </Section>

      <Section id="fiche-objectifs" titre="Objectifs et public">
        <div className="grid gap-5 px-5 py-5">
          {texte("objectifs", "Objectifs", {
            lignes: 4,
            description: "Opérationnels et évaluables, en liste (Markdown accepté)",
            exemple: "Conduire un entretien de recrutement structuré",
          })}
          {texte("publicVise", "Public visé", { exemple: "Indépendants et salariés de TPE" })}
          {texte("prerequis", "Prérequis", { exemple: "Aucun, sinon savoir utiliser un tableur" })}
          {texte("accessibilite", "Accessibilité aux personnes en situation de handicap", {
            lignes: 3,
            description: "Adaptations possibles et contact du référent handicap",
          })}
        </div>
      </Section>

      <Section id="fiche-deroulement" titre="Déroulement">
        <div className="grid gap-5 px-5 py-5">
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
          {texte("methodes", "Méthodes mobilisées", { lignes: 3, exemple: "Vidéos, exercices pratiques, classes virtuelles" })}
          {texte("modalitesEvaluation", "Modalités d’évaluation", { lignes: 3, exemple: "Quiz par module, projet final corrigé" })}
        </div>
      </Section>

      <Section id="fiche-certification" titre="Certification">
        <div className="grid gap-5 px-5 py-5">
          <Field invalid={errors.certification ? true : undefined} className="gap-1.5">
            <FieldLabel>Certification visée</FieldLabel>
            <Input autoComplete="off" {...form.register("certification", { onBlur: enregistrerSiModifie })} />
            <FieldDescription>Formation certifiante seulement{FINE}: intitulé, code RNCP ou RS, certificateur</FieldDescription>
            <FieldError match>{errors.certification?.message}</FieldError>
          </Field>
          {texte("debouches", "Débouchés et suites de parcours", { lignes: 3 })}
        </div>
      </Section>
    </form>
  );
}
