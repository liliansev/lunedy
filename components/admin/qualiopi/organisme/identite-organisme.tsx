"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { z } from "zod";
import { enregistrerOrganisme } from "@/app/(admin)/admin/reglages/qualiopi-actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { Alert } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE } from "@/lib/typographie";
import { LIBELLES_MENTION_TVA, MENTIONS_TVA, type Organisme, organismeSchema } from "@/lib/validations/qualiopi";

type Entree = z.input<typeof organismeSchema>;
type Sortie = z.output<typeof organismeSchema>;
type Champ = Exclude<keyof Entree, "referentPedagogique" | "referentAdministratif" | "referentHandicap" | "mentionTva">;
type Referent = "referentPedagogique" | "referentAdministratif" | "referentHandicap";

const vide = (v: string | null | undefined) => v ?? "";

const versFormulaire = (o: Organisme): Entree => ({
  raisonSociale: o.raisonSociale,
  siret: vide(o.siret),
  nda: vide(o.nda),
  adresse: vide(o.adresse),
  codePostal: vide(o.codePostal),
  ville: vide(o.ville),
  representantNom: vide(o.representantNom),
  representantQualite: vide(o.representantQualite),
  certificatQualiopi: vide(o.certificatQualiopi),
  referentPedagogique: { nom: vide(o.referentPedagogique?.nom), email: vide(o.referentPedagogique?.email) },
  referentAdministratif: { nom: vide(o.referentAdministratif?.nom), email: vide(o.referentAdministratif?.email) },
  referentHandicap: { nom: vide(o.referentHandicap?.nom), email: vide(o.referentHandicap?.email) },
  telephone: vide(o.telephone),
  email: vide(o.email),
  mentionTva: o.mentionTva ?? "",
  conditionsReglement: vide(o.conditionsReglement),
  mediateur: vide(o.mediateur),
});

const CHOIX_TVA = [{ value: "", label: "Non renseignée" }, ...MENTIONS_TVA.map((m) => ({ value: m, label: LIBELLES_MENTION_TVA[m] }))];

const REFERENTS: { cle: Referent; libelle: string; de: string }[] = [
  { cle: "referentPedagogique", libelle: "Référent pédagogique", de: "du référent pédagogique" },
  { cle: "referentAdministratif", libelle: "Référent administratif", de: "du référent administratif" },
  { cle: "referentHandicap", libelle: "Référent handicap", de: "du référent handicap" },
];

// Identité de l'organisme de formation (Reglages.organisme) : mentions des certificats, conventions et pages publiques,
// référents dont le contact est donné aux stagiaires. Enregistrement explicite, « Enregistrer ».
export function IdentiteOrganisme({ organisme }: { organisme: Organisme }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<Entree, unknown, Sortie>({ resolver: zodResolver(organismeSchema), defaultValues: versFormulaire(organisme) });
  const { errors, isSubmitting, isDirty } = form.formState;
  // Un exemple ne s'affiche que sous un champ vide
  const valeurs = useWatch({ control: form.control });

  async function envoyer(v: Sortie) {
    setErreurServeur(null);
    try {
      const r = await enregistrerOrganisme(v);
      if (!r.ok) return setErreurServeur(r.erreur);
      form.reset(versFormulaire(v));
      toast.success(`Organisme enregistré${FINE}: les documents et les pages publiques le reprennent.`);
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction("réglages, organisme de formation", erreur));
    }
  }

  const champ = (nom: Champ, libelle: string, options: { exemple?: string; description?: string; className?: string; inputMode?: "numeric" } = {}) => (
    <Field invalid={errors[nom] ? true : undefined} className={options.className ?? "gap-1.5"}>
      <FieldLabel>{libelle}</FieldLabel>
      <Input autoComplete="off" inputMode={options.inputMode} spellCheck={options.inputMode ? false : undefined} {...form.register(nom)} />
      {options.description ? <FieldDescription>{options.description}</FieldDescription> : null}
      {options.exemple && !valeurs[nom] ? <FieldExemple>{options.exemple}</FieldExemple> : null}
      <FieldError match>{errors[nom]?.message}</FieldError>
    </Field>
  );

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-5 px-4 py-4">
      <div className="grid gap-4 @min-[640px]:grid-cols-2">
        {champ("raisonSociale", "Raison sociale", { className: "gap-1.5 @min-[640px]:col-span-2" })}
        {champ("siret", "SIRET", { inputMode: "numeric", description: "14 chiffres" })}
        {champ("nda", "Numéro de déclaration d’activité", { inputMode: "numeric", description: "11 chiffres, donnés par la DREETS" })}
        {champ("certificatQualiopi", "Certificat Qualiopi", {
          description: "Numéro du certificat et catégories d’actions certifiées",
          className: "gap-1.5 @min-[640px]:col-span-2",
        })}
      </div>

      <FieldSet className="grid gap-4 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Adresse</FieldLegend>
        {champ("adresse", "Rue")}
        <div className="grid gap-4 @min-[640px]:grid-cols-[minmax(0,9rem)_minmax(0,1fr)]">
          {champ("codePostal", "Code postal", { inputMode: "numeric" })}
          {champ("ville", "Ville")}
        </div>
      </FieldSet>

      <FieldSet className="grid gap-4 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Représentant légal</FieldLegend>
        <div className="grid gap-4 @min-[640px]:grid-cols-2">
          {champ("representantNom", "Nom")}
          {champ("representantQualite", "Qualité", { exemple: "Gérant" })}
        </div>
      </FieldSet>

      <FieldSet className="grid gap-4 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Contact</FieldLegend>
        <div className="grid gap-4 @min-[640px]:grid-cols-2">
          {champ("telephone", "Téléphone")}
          {champ("email", `Adresse ${EMAIL}`)}
        </div>
      </FieldSet>

      <FieldSet className="grid gap-4 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Conventions et contrats</FieldLegend>
        <Field className="gap-1.5">
          <FieldLabel>Mention de TVA</FieldLabel>
          <Controller
            control={form.control}
            name="mentionTva"
            render={({ field }) => (
              <Select items={CHOIX_TVA} value={field.value ?? ""} onValueChange={(v) => field.onChange(v ?? "")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHOIX_TVA.map((c) => (
                    <SelectItem key={c.value || "vide"} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldDescription>L’exonération demande l’attestation de la DREETS</FieldDescription>
        </Field>
        <Field invalid={errors.conditionsReglement ? true : undefined} className="gap-1.5">
          <FieldLabel>Conditions de règlement</FieldLabel>
          <Textarea rows={3} className="min-h-20" {...form.register("conditionsReglement")} />
          {valeurs.conditionsReglement ? null : <FieldExemple>Virement à 30 jours à réception de la facture</FieldExemple>}
          <FieldError match>{errors.conditionsReglement?.message}</FieldError>
        </Field>
        {champ("mediateur", "Médiateur de la consommation", { description: "Nom et site, cité dans les contrats des particuliers" })}
      </FieldSet>

      {/* Les trois référents dans un seul groupe, une ligne chacun : le rôle sert de libellé au nom */}
      <FieldSet className="grid gap-4 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Référents</FieldLegend>
        {REFERENTS.map((r) => (
          <div key={r.cle} className="grid gap-4 @min-[640px]:grid-cols-2">
            <Field invalid={errors[r.cle]?.nom ? true : undefined} className="gap-1.5">
              <FieldLabel>{r.libelle}</FieldLabel>
              <Input autoComplete="off" {...form.register(`${r.cle}.nom`)} />
              <FieldError match>{errors[r.cle]?.nom?.message}</FieldError>
            </Field>
            <Field invalid={errors[r.cle]?.email ? true : undefined} className="gap-1.5">
              <FieldLabel>
                Adresse {EMAIL}
                <span className="sr-only"> {r.de}</span>
              </FieldLabel>
              <Input type="email" autoComplete="off" spellCheck={false} {...form.register(`${r.cle}.email`)} />
              <FieldError match>{errors[r.cle]?.email?.message}</FieldError>
            </Field>
          </div>
        ))}
      </FieldSet>

      {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
        <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
          Enregistrer
        </Button>
        {isDirty ? <p className="texte-meta text-ink-3">Non enregistré</p> : null}
      </div>
    </form>
  );
}
