"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { Button, Input } from "@/components/admin/controles";
import { type PersonneChoix, SelecteurFormateurs } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { guillemets } from "@/lib/typographie";
import { SALLES_MAX, type SalleCreneauInput, type SalleLiveInput } from "@/lib/validations/salles";

// Enregistrement refusé à cause d'une salle : le curseur va au premier champ à corriger, une fois l'erreur affichée (les
// salles sont souvent sous le pli de la fenêtre).
export const allerALaSalleInvalide = (erreurs: { salles?: unknown }) => {
  if (erreurs.salles) setTimeout(() => document.querySelector<HTMLElement>('[data-salles] [aria-invalid="true"]')?.focus(), 50);
};

const SANS_FORMATEUR = "aucun";

type ErreursSalle = { libelle?: { message?: string }; url?: { message?: string } } | undefined;

// Salles de réunion d'un live ou d'un créneau : un nom et un lien chacune, et pour un créneau (`formateurs`,
// `stagiaires`) qui l'anime et qui y est attendu. L'ordre est celui de l'ajout. Rien n'est enregistré avant le formulaire
// qui les contient.
export function EditeurSalles<T extends SalleLiveInput | SalleCreneauInput>({
  salles,
  onChange,
  nouvelle,
  erreurs,
  aide,
  formateurs = [],
  stagiaires = [],
}: {
  salles: T[];
  onChange: (salles: T[]) => void;
  // Salle vide, `n` : son rang
  nouvelle: (n: number) => T;
  erreurs?: { [index: number]: ErreursSalle };
  aide: string;
  formateurs?: PersonneChoix[];
  stagiaires?: PersonneChoix[];
}) {
  const base = useId();
  const changer = (index: number, champs: Partial<SalleCreneauInput>) => onChange(salles.map((s, i) => (i === index ? { ...s, ...champs } : s)));
  const choixFormateurs = [{ value: SANS_FORMATEUR, label: "Personne en particulier" }, ...formateurs.map((f) => ({ value: f.id, label: f.nom }))];

  return (
    <FieldSet className="gap-2.5" data-salles="">
      <FieldLegend variant="label">Salles de réunion</FieldLegend>
      {salles.length ? (
        <ul className="grid gap-2.5">
          {salles.map((salle, index) => (
            <li key={salle.id ?? `nouvelle-${index}`} className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-line p-3 dark:border-line-strong">
              <div className="flex items-end gap-2">
                <Field invalid={erreurs?.[index]?.libelle ? true : undefined} className="min-w-0 flex-1 gap-1.5">
                  <FieldLabel>Nom de la salle</FieldLabel>
                  <Input autoComplete="off" value={salle.libelle} onChange={(e) => changer(index, { libelle: e.target.value })} />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="relative cible-tactile"
                  aria-label={`Retirer la salle ${guillemets(salle.libelle || String(index + 1))}`}
                  onClick={() => onChange(salles.filter((_, i) => i !== index))}
                >
                  <Trash2 strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
              {erreurs?.[index]?.libelle ? (
                <Field invalid className="-mt-1.5">
                  <FieldError match>{erreurs[index]?.libelle?.message}</FieldError>
                </Field>
              ) : null}
              <Field invalid={erreurs?.[index]?.url ? true : undefined} className="gap-1.5">
                <FieldLabel>Lien de la réunion</FieldLabel>
                <Input
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Collez le lien Meet, Zoom ou Teams"
                  value={salle.url}
                  onChange={(e) => changer(index, { url: e.target.value })}
                />
                <FieldError match>{erreurs?.[index]?.url?.message}</FieldError>
              </Field>
              {"formateurId" in salle && formateurs.length ? (
                <Field className="gap-1.5">
                  <FieldLabel>Animée par</FieldLabel>
                  <Select
                    items={choixFormateurs}
                    value={salle.formateurId || SANS_FORMATEUR}
                    onValueChange={(v) => changer(index, { formateurId: !v || v === SANS_FORMATEUR ? "" : v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-80">
                      {choixFormateurs.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                          {f.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              {"inscriptions" in salle && stagiaires.length ? (
                <Field className="gap-1.5">
                  <FieldLabel>Stagiaires attendus</FieldLabel>
                  <SelecteurFormateurs
                    formateurs={stagiaires}
                    valeur={salle.inscriptions}
                    onChange={(inscriptions) => changer(index, { inscriptions })}
                    vide="Aucun stagiaire ne correspond."
                  />
                  {salle.inscriptions.length ? null : <FieldDescription>Sans choix, ouverte à tous</FieldDescription>}
                </Field>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p id={`${base}-aide`} className="texte-meta text-ink-3">
          {aide}
        </p>
      )}
      {salles.length < SALLES_MAX ? (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          aria-describedby={salles.length ? undefined : `${base}-aide`}
          onClick={() => onChange([...salles, nouvelle(salles.length + 1)])}
        >
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter une salle
        </Button>
      ) : null}
    </FieldSet>
  );
}
