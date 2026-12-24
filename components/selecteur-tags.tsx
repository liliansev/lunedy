"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Tag, VARIABLE_TAG } from "@/components/tag";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
} from "@/components/ui/combobox";
import type { CouleurTag } from "@/generated/prisma/enums";
import { guillemets } from "@/lib/typographie";

// Groupe d'accès proposé (modèle `Tag`, nom historique) : `cle` l'identifie (valeur du formulaire), `ouvre` liste les formations qu'il ouvre (affichées sous lui),
// `archive` le retire des choix (Tag.archiveLe) tant qu'il n'est pas déjà choisi. Compatible avec TagAcces
// (components/admin/donner-acces.tsx), que fournit tagsAcces() de lib/eleves.ts, marqué par marquerArchives (lib/tags.ts).
export type TagSelectionnable = { cle: string; nom: string; couleur: CouleurTag; ouvre?: string[]; archive?: boolean };

// Sans accents ni casse : « eleve » trouve « Élève ».
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const enumeration = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}` : (mots[0] ?? ""));

// Sélecteur de groupes d'accès : Combobox à puces de UI SDK. Boîte de 42 px minimum avec les groupes choisis (puces de
// 28 px et leur croix) et le champ ; liste filtrée à chaque frappe (par nom de groupe ou par formation ouverte),
// flèches et Entrée pour choisir, retour arrière pour retirer le dernier. Chaque option montre, sous le groupe, les
// formations qu'il ouvre. `onCreer` (facultatif) ajoute « Créer le groupe « … » » quand aucun nom ne correspond
// exactement : au parent de créer le groupe puis de l'ajouter à `tags` et à `valeur`. Dans un Field, le FieldLabel
// nomme le champ et FieldDescription, FieldError le décrivent : ni `id` ni `decritPar`. Usage : <Field
// invalid={errors.tags ? true : undefined}><FieldLabel>Groupes d’accès qui voient ce live</FieldLabel> <SelecteurTags
// tags={tags} valeur={field.value} onChange={field.onChange} /></Field>
export function SelecteurTags({
  tags: tousLesTags,
  valeur,
  onChange,
  id,
  invalide,
  decritPar,
  placeholder = "Tapez pour chercher…",
  vide = "Aucun groupe ne correspond.",
  onCreer,
  desactive,
  seul = false,
  "aria-label": nom,
}: {
  tags: TagSelectionnable[];
  // Clés des tags choisis, dans l'ordre du choix
  valeur: string[];
  onChange: (cles: string[]) => void;
  // Hors d'un Field seulement : identifiant du champ (<label htmlFor>) et de son aide (aria-describedby)
  id?: string;
  invalide?: boolean;
  decritPar?: string;
  placeholder?: string;
  vide?: string;
  onCreer?: (nom: string) => void;
  desactive?: boolean;
  // Un seul choix possible : la liste se referme dès qu'il est fait, sans cacher ce qui suit (« Enregistrer »)
  seul?: boolean;
  "aria-label"?: string;
}) {
  // Un tag archivé ne se propose plus ; déjà choisi (un live qui l'a pour public), il reste, et se retire comme les autres.
  const tags = tousLesTags.filter((t) => !t.archive || valeur.includes(t.cle));
  const parCle = new Map(tags.map((t) => [t.cle, t]));
  const [saisie, setSaisie] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const choisis = valeur.filter((cle) => parCle.has(cle));
  const requete = normaliser(saisie);
  const visibles = requete ? tags.filter((t) => normaliser(t.nom).includes(requete) || t.ouvre?.some((f) => normaliser(f).includes(requete))) : tags;
  const creable = Boolean(onCreer && saisie.trim() && !tags.some((t) => normaliser(t.nom) === requete));

  return (
    <Combobox
      multiple
      autoHighlight
      filter={false}
      value={choisis}
      open={ouvert}
      onOpenChange={setOuvert}
      onValueChange={(selection) => {
        onChange(selection);
        if (seul && selection.length) setOuvert(false);
      }}
      query={saisie}
      onQueryChange={(texte) => setSaisie(texte)}
      itemToLabel={(cle) => parCle.get(cle)?.nom ?? cle}
      disabled={desactive}
    >
      <ComboboxChips>
        <ComboboxValue>
          {(etat) =>
            (etat.value as string[]).map((cle) => {
              const t = parCle.get(cle);
              return t ? (
                // La puce prend la pilule du groupe (voile et texte de sa teinte, components/tag.tsx), croix comprise
                <ComboboxChip
                  key={cle}
                  value={cle}
                  style={{ "--tag": VARIABLE_TAG[t.couleur] } as React.CSSProperties}
                  className="fond-tag texte-tag h-7 gap-1 border-0 pl-2.5 [&_button]:text-current"
                >
                  {t.nom}
                </ComboboxChip>
              ) : null;
            })
          }
        </ComboboxValue>
        <ComboboxInput
          id={id}
          // Assez large pour tout le texte indicatif (« Ajouter un groupe ») : sinon le champ passe à la ligne plutôt que
          // de le couper au téléphone.
          className="min-w-[min(100%,11rem)]"
          placeholder={placeholder}
          aria-label={nom}
          aria-invalid={invalide || undefined}
          aria-describedby={decritPar}
        />
      </ComboboxChips>
      <ComboboxContent>
        <ComboboxEmpty className={creable ? "data-[empty]:hidden" : undefined}>{vide}</ComboboxEmpty>
        <ComboboxList>
          {visibles.map((t) => (
            <ComboboxItem key={t.cle} value={t.cle} label={t.nom} className="items-start py-2">
              <span className="grid min-w-0 justify-items-start gap-1">
                <Tag nom={t.nom} couleur={t.couleur} />
                {t.ouvre ? <span className="texte-meta leading-snug text-ink-3">{t.ouvre.length ? enumeration(t.ouvre) : "Aucune formation"}</span> : null}
              </span>
            </ComboboxItem>
          ))}
          {onCreer ? (
            <ComboboxCreate
              onCreate={(texte) => {
                onCreer(texte.trim());
                setSaisie("");
              }}
            >
              {(etat) => (
                <>
                  <Plus className="text-accent-text" strokeWidth={1.75} aria-hidden="true" />
                  Créer le groupe {guillemets(etat.query.trim())}
                </>
              )}
            </ComboboxCreate>
          ) : null}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
