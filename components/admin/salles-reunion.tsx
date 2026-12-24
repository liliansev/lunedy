"use client";

import { ChevronDown, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { Button, Input } from "@/components/admin/controles";
import { alerteSansSalle } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import { type PersonneChoix, SelecteurFormateurs } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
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
  // Les salles déjà enregistrées s'ouvrent au clic : la fenêtre reste courte, et chacune se reconnaît à son nom
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set());
  const resume = (salle: T) => {
    const nombre = "inscriptions" in salle ? salle.inscriptions.length : 0;
    const anime = "formateurId" in salle ? formateurs.find((f) => f.id === salle.formateurId)?.nom : null;
    const ouvert = stagiaires.length ? (nombre ? `${nombre} stagiaire${nombre > 1 ? "s" : ""}` : "ouverte à tous") : null;
    return [anime, ouvert].filter(Boolean).join(", ") || salle.url;
  };
  const sansSalle = alerteSansSalle(
    salles.map((s) => ({ stagiaires: "inscriptions" in s ? s.inscriptions : [] })),
    stagiaires,
  );
  const changer = (index: number, champs: Partial<SalleCreneauInput>) => onChange(salles.map((s, i) => (i === index ? { ...s, ...champs } : s)));
  const choixFormateurs = [{ value: SANS_FORMATEUR, label: "Personne en particulier" }, ...formateurs.map((f) => ({ value: f.id, label: f.nom }))];

  return (
    <FieldSet className="gap-2.5" data-salles="">
      <FieldLegend variant="label">Salles de réunion</FieldLegend>
      {salles.length ? (
        <ul className="grid gap-2.5">
          {salles.map((salle, index) => {
            const cle = salle.id ?? `nouvelle-${index}`;
            const ouverte = !salle.id || ouvertes.has(cle) || Boolean(erreurs?.[index]);
            return (
              <li key={cle} className="min-w-0 rounded-lg border border-line dark:border-line-strong">
                {salle.id ? (
                  <button
                    type="button"
                    aria-expanded={ouverte}
                    className="anneau-dedans flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-hover"
                    onClick={() => {
                      const suite = new Set(ouvertes);
                      if (!suite.delete(cle)) suite.add(cle);
                      setOuvertes(suite);
                    }}
                  >
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-sm font-medium text-ink">{salle.libelle || "Salle sans nom"}</span>
                      <span className="texte-meta truncate text-ink-3">{resume(salle)}</span>
                    </span>
                    <ChevronDown
                      className={cn("size-4 flex-none text-ink-3 transition-transform duration-150", ouverte && "rotate-180")}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                ) : null}
                {ouverte ? (
                  <div className={cn("grid min-w-0 grid-cols-1 gap-3 p-3", salle.id && "pt-1")}>
                    <Field invalid={erreurs?.[index]?.libelle ? true : undefined} className="min-w-0 gap-1.5">
                      <FieldLabel>Nom de la salle</FieldLabel>
                      <div className="flex items-center gap-2">
                        <Input
                          autoComplete="off"
                          className="min-w-0 flex-1"
                          value={salle.libelle}
                          onChange={(e) => changer(index, { libelle: e.target.value })}
                        />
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
                      <FieldError match>{erreurs?.[index]?.libelle?.message}</FieldError>
                    </Field>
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
                          formateurs={stagiaires.map((st) => {
                            const ailleurs = salles.find((s, i) => i !== index && "inscriptions" in s && s.inscriptions.includes(st.id));
                            return ailleurs ? { ...st, detail: `Déjà dans ${ailleurs.libelle}` } : st;
                          })}
                          valeur={salle.inscriptions}
                          onChange={(inscriptions) => changer(index, { inscriptions })}
                          vide="Aucun stagiaire ne correspond."
                        />
                        {salle.inscriptions.length ? null : <FieldDescription>Sans choix, ouverte à tous</FieldDescription>}
                      </Field>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p id={`${base}-aide`} className="texte-meta text-ink-3">
          {aide}
        </p>
      )}
      {sansSalle.map((texte) => (
        <p key={texte} role="status" className="texte-meta flex items-start gap-1.5 font-medium text-warn-text">
          <TriangleAlert className="mt-0.5 size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
          {texte}
        </p>
      ))}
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
