import { Search } from "lucide-react";
import Form from "next/form";
import { BoutonRechercher } from "@/components/eleve/recherche/bouton-rechercher";
import { LONGUEUR_MAX } from "@/lib/recherche-bornes";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

// Champ en tête de la page /recherche : formulaire GET (?q=…), navigation côté client par next/form, et sans JavaScript
// un formulaire ordinaire. `key` : le champ reprend la valeur de l'adresse quand elle change (palette, retour arrière).
export function ChampRecherche({ valeur }: { valeur: string }) {
  return (
    // Une seule ligne à toutes les largeurs : au téléphone, « Rechercher » devient un bouton icône (Entrée suffit).
    <Form action="/recherche" role="search" className="flex items-center gap-2.5">
      <InputGroup className="min-w-0 flex-1">
        <InputGroupInput
          key={valeur}
          name="q"
          type="search"
          defaultValue={valeur}
          maxLength={LONGUEUR_MAX}
          autoFocus={!valeur}
          autoComplete="off"
          enterKeyHint="search"
          spellCheck={false}
          aria-label="Rechercher dans vos formations"
          placeholder="Rechercher dans vos formations"
          className="[&::-webkit-search-cancel-button]:appearance-none"
        />
        <InputGroupAddon>
          <Search className="size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        </InputGroupAddon>
      </InputGroup>
      <BoutonRechercher />
    </Form>
  );
}
