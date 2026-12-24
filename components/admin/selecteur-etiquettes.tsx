"use client";

import { Plus } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { creerTagAction } from "@/app/(admin)/admin/tags/actions";
import { Etiquette } from "@/components/etiquette";
import { VARIABLE_TAG } from "@/components/tag";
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
import { guillemets } from "@/lib/typographie";
import type { EtiquetteChoix } from "@/lib/validations/etiquettes";

// Tags (étiquettes) connus d'une page de l'admin, partagés par ses sélecteurs (fiche élève, liste des élèves, « Donner un
// accès ») ; un tag créé à la volée s'y ajoute aussitôt, avant même le rafraîchissement de la page.
type ContexteEtiquettes = { etiquettes: EtiquetteChoix[]; creer: (nom: string) => Promise<EtiquetteChoix | null> };
const Contexte = createContext<ContexteEtiquettes | null>(null);

// Création à la volée : le tag naît avec la prochaine teinte libre (lib/etiquettes.ts) ; un refus (nom pris à la casse
// près…) est dit dans un toast.
async function creerTag(nom: string): Promise<EtiquetteChoix | null> {
  try {
    const r = await creerTagAction({ nom });
    if (!r.ok) {
      toast.error(r.erreur);
      return null;
    }
    toast.success(`Tag ${guillemets(r.donnees.nom)} créé.`);
    return { id: r.donnees.id, nom: r.donnees.nom, couleur: r.donnees.couleur, archive: false, emailAuAjout: false, agitAuRetrait: false };
  } catch (erreur) {
    console.error(erreur);
    toast.error("Le tag n’a pas été créé. Vérifiez votre connexion puis réessayez.");
    return null;
  }
}

export function FournisseurEtiquettes({ etiquettes, children }: { etiquettes: EtiquetteChoix[]; children: ReactNode }) {
  const [crees, setCrees] = useState<EtiquetteChoix[]>([]);
  const liste = [...etiquettes, ...crees.filter((c) => !etiquettes.some((e) => e.id === c.id))];
  async function creer(nom: string) {
    const cree = await creerTag(nom);
    if (cree) setCrees((avant) => [...avant, cree]);
    return cree;
  }
  return <Contexte.Provider value={{ etiquettes: liste, creer }}>{children}</Contexte.Provider>;
}

// Null hors d'un FournisseurEtiquettes : les fenêtres qui l'utilisent n'affichent alors pas leur champ de tags.
export const useEtiquettes = () => useContext(Contexte);

// Sans accents ni casse : « eleve » trouve « Élève ».
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Sélecteur de tags (étiquettes), sur le modèle du sélecteur de groupes d'accès (components/selecteur-tags.tsx) : Combobox
// à puces de UI SDK, boîte avec les tags choisis (pastilles à croix) et le champ, liste filtrée à chaque frappe, flèches et
// Entrée, retour arrière pour retirer le dernier. `creer` : « Créer le tag « … » » quand rien ne correspond, le tag créé
// est aussitôt choisi. `exclure` : tags à ne pas proposer (déjà posés sur l'élève). Un tag archivé ne se propose plus.
// Dans un Field, le FieldLabel le nomme et FieldDescription, FieldError le décrivent : ni `id` ni `decritPar`.
export function SelecteurEtiquettes({
  etiquettes: toutes,
  valeur,
  onChange,
  id,
  invalide,
  decritPar,
  placeholder = "Chercher ou créer un tag",
  creer,
  exclure = [],
  desactive,
  seul = false,
  "aria-label": nom,
}: {
  etiquettes: EtiquetteChoix[];
  valeur: string[];
  onChange: (ids: string[]) => void;
  // Hors d'un Field seulement : identifiant du champ (<label htmlFor>) et de son aide (aria-describedby)
  id?: string;
  invalide?: boolean;
  decritPar?: string;
  placeholder?: string;
  creer?: (nom: string) => Promise<EtiquetteChoix | null>;
  exclure?: string[];
  desactive?: boolean;
  // Un seul choix possible : la liste se referme dès qu'il est fait, sans cacher ce qui suit (« Enregistrer »)
  seul?: boolean;
  "aria-label"?: string;
}) {
  const etiquettes = toutes.filter((e) => (!e.archive || valeur.includes(e.id)) && !exclure.includes(e.id));
  const parId = new Map(toutes.map((e) => [e.id, e]));
  const [saisie, setSaisie] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const choisies = valeur.filter((v) => parId.has(v));
  const requete = normaliser(saisie);
  const visibles = requete ? etiquettes.filter((e) => normaliser(e.nom).includes(requete)) : etiquettes;
  const nomNouveau = saisie.trim().replace(/\s+/g, " ");
  const creable = Boolean(creer && nomNouveau && nomNouveau.length <= 40 && !toutes.some((e) => normaliser(e.nom) === requete));

  return (
    <Combobox
      multiple
      autoHighlight
      filter={false}
      value={choisies}
      open={ouvert}
      onOpenChange={setOuvert}
      onValueChange={(selection) => {
        onChange(selection);
        if (seul && selection.length) setOuvert(false);
      }}
      query={saisie}
      onQueryChange={(texte) => setSaisie(texte)}
      itemToLabel={(cle) => parId.get(cle)?.nom ?? cle}
      disabled={desactive}
    >
      <ComboboxChips>
        <ComboboxValue>
          {(etat) =>
            (etat.value as string[]).map((cle) => {
              const e = parId.get(cle);
              return e ? (
                // La puce prend la pilule du tag (cernée et écrite dans sa teinte, components/etiquette.tsx), croix comprise
                <ComboboxChip
                  key={cle}
                  value={cle}
                  style={{ "--tag": VARIABLE_TAG[e.couleur] } as React.CSSProperties}
                  className="filet-tag texte-tag h-7 gap-1 bg-surface pl-2.5 [&_button]:text-current"
                >
                  {e.nom}
                </ComboboxChip>
              ) : null;
            })
          }
        </ComboboxValue>
        <ComboboxInput
          id={id}
          className="min-w-[min(100%,11rem)]"
          placeholder={placeholder}
          aria-label={nom}
          aria-invalid={invalide || undefined}
          aria-describedby={decritPar}
          onKeyDown={(e) => {
            // Rien ne correspond ni ne se crée : Entrée ne fait rien (elle n'envoie pas le formulaire autour).
            if (e.key === "Enter" && nomNouveau && !visibles.length && !creable) e.preventDefault();
          }}
        />
      </ComboboxChips>
      <ComboboxContent>
        <ComboboxEmpty className={creable ? "data-[empty]:hidden" : undefined}>Aucun tag ne correspond</ComboboxEmpty>
        <ComboboxList>
          {visibles.map((e) => (
            <ComboboxItem key={e.id} value={e.id} label={e.nom} className="py-2">
              <Etiquette nom={e.nom} couleur={e.couleur} />
            </ComboboxItem>
          ))}
          {creer && creable ? (
            <ComboboxCreate
              onCreate={async () => {
                const cree = await creer(nomNouveau);
                // Refus déjà dit dans un toast : le texte reste dans le champ.
                if (!cree) throw new Error("Le tag n’a pas été créé.");
                setSaisie("");
                onChange([...valeur, cree.id]);
              }}
            >
              {(etat) => (
                <>
                  <Plus className="text-accent-text" strokeWidth={1.75} aria-hidden="true" />
                  {etat.pending ? `Création de ${guillemets(nomNouveau)}…` : `Créer le tag ${guillemets(nomNouveau)}`}
                </>
              )}
            </ComboboxCreate>
          ) : null}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
