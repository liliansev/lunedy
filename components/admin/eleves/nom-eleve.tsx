"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { renommerEleve } from "@/app/(admin)/admin/actions";
import { Button, Input } from "@/components/admin/controles";

const ERREUR_RESEAU = "Le nom n’a pas été enregistré. Vérifiez votre connexion puis réessayez.";

// Nom de l'élève en tête de sa fiche, corrigeable sur place (E-55 : un nom tiré de l'adresse, « Jdupont »).
// Au repos, le titre et un crayon (au survol sur ordinateur, toujours au doigt) ; en édition, le champ, Entrée enregistre,
// Échap annule. L'affichage change tout de suite ; un refus du serveur remet l'ancien nom.
export function NomEleve({ id, nom }: { id: string; nom: string }) {
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [optimiste, setOptimiste] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const crayon = useRef<HTMLButtonElement>(null);
  const retourFocus = useRef(false);
  // Le nom enregistré est revenu du serveur : l'affichage optimiste n'a plus lieu d'être.
  if (optimiste !== null && optimiste === nom) setOptimiste(null);
  const affiche = optimiste ?? nom;

  // En quittant l'édition, le focus revient au crayon (pas au début de la page).
  useEffect(() => {
    if (!edition && retourFocus.current) {
      retourFocus.current = false;
      crayon.current?.focus();
    }
  }, [edition]);

  function fermer() {
    retourFocus.current = true;
    setEdition(false);
  }

  async function enregistrer(valeur: string) {
    const nouveau = valeur.trim();
    if (!nouveau || nouveau === affiche) return fermer();
    setEnCours(true);
    setOptimiste(nouveau);
    fermer();
    try {
      const r = await renommerEleve({ userId: id, nom: nouveau });
      if (!r.ok) {
        setOptimiste(null);
        toast.error(r.erreur);
        return;
      }
      router.refresh();
    } catch (erreur) {
      console.error(erreur);
      setOptimiste(null);
      toast.error(ERREUR_RESEAU);
    } finally {
      setEnCours(false);
    }
  }

  if (edition) {
    return (
      <form
        className="flex min-w-0 flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrer(String(new FormData(e.currentTarget).get("nom") ?? "")).catch(console.error);
        }}
      >
        <label htmlFor="nom-eleve" className="sr-only">
          Nom de l’élève
        </label>
        <Input
          id="nom-eleve"
          name="nom"
          defaultValue={affiche}
          autoFocus
          autoComplete="off"
          maxLength={120}
          className="h-9 min-w-0 flex-[1_1_220px] text-base font-semibold"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              fermer();
            }
          }}
        />
        <Button type="submit" size="sm">
          Enregistrer
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={fermer}>
          Annuler
        </Button>
      </form>
    );
  }

  return (
    <div className="group/nom flex min-w-0 items-start gap-1">
      <h1 className="titre-page min-w-0 break-words" aria-busy={enCours || undefined}>
        {affiche}
      </h1>
      <Button
        ref={crayon}
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Modifier le nom"
        className="-mt-0.5 flex-none text-ink-3 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/nom:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:focus-visible:opacity-100"
        onClick={() => setEdition(true)}
      >
        <Pencil className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </div>
  );
}
