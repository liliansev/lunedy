"use client";

import { useState } from "react";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
} from "@/components/ui/combobox";

// Compte à qui une session peut être confiée (rôle FORMATEUR ou ADMIN, lib/qualiopi/sessions.ts, formateursChoix)
export type FormateurChoix = { id: string; nom: string; email: string; admin: boolean };
// Toute personne à choisir par son nom : un formateur, ou un stagiaire d'une salle de réunion
export type PersonneChoix = { id: string; nom: string; email?: string; admin?: boolean; detail?: string };

// Sans accents ni casse : « helene » trouve « Hélène ».
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Choix des formateurs d'une session : Combobox à puces de UI SDK, comme le sélecteur de groupes d'accès
// (components/selecteur-tags.tsx). Liste filtrée par nom ou adresse, flèches et Entrée pour choisir, retour arrière pour
// retirer le dernier. Sous chaque compte, son adresse, et « Équipe » pour un administrateur.
export function SelecteurFormateurs({
  formateurs,
  valeur,
  onChange,
  invalide,
  vide = "Aucun formateur ne correspond.",
}: {
  formateurs: PersonneChoix[];
  valeur: string[];
  onChange: (ids: string[]) => void;
  invalide?: boolean;
  vide?: string;
}) {
  const parId = new Map(formateurs.map((f) => [f.id, f]));
  const [saisie, setSaisie] = useState("");
  const choisis = valeur.filter((id) => parId.has(id));
  const requete = normaliser(saisie);
  const visibles = requete ? formateurs.filter((f) => normaliser(f.nom).includes(requete) || normaliser(f.email ?? "").includes(requete)) : formateurs;

  return (
    <Combobox
      multiple
      autoHighlight
      filter={false}
      value={choisis}
      onValueChange={(selection) => onChange(selection)}
      query={saisie}
      onQueryChange={(texte) => setSaisie(texte)}
      itemToLabel={(id) => parId.get(id)?.nom ?? id}
    >
      <ComboboxChips>
        <ComboboxValue>
          {(etat) =>
            (etat.value as string[]).map((id) => {
              const f = parId.get(id);
              return f ? (
                <ComboboxChip key={id} value={id} className="h-7 gap-1 border-0 bg-surface-2 pl-2.5 text-sm dark:bg-hover">
                  {f.nom}
                </ComboboxChip>
              ) : null;
            })
          }
        </ComboboxValue>
        <ComboboxInput className="min-w-[min(100%,11rem)]" placeholder={choisis.length ? "Ajouter…" : "Tapez un nom…"} aria-invalid={invalide || undefined} />
      </ComboboxChips>
      <ComboboxContent>
        <ComboboxEmpty>{vide}</ComboboxEmpty>
        <ComboboxList>
          {visibles.map((f) => (
            <ComboboxItem key={f.id} value={f.id} label={f.nom} className="items-start py-2">
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm text-ink">{f.nom}</span>
                {f.email ? (
                  <span className="texte-meta truncate text-ink-3">
                    {f.email}
                    {f.admin ? " · Équipe" : ""}
                  </span>
                ) : null}
                {f.detail ? <span className="texte-meta text-ink-3">{f.detail}</span> : null}
              </span>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
