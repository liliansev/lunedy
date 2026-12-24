"use client";

import { Search, X } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { useListeEleves } from "@/components/admin/eleves/nouveaux";
import { Input } from "@/components/admin/controles";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { adresseEleves, type FiltreEleves } from "@/lib/validations/eleves";
import { avecTri, TRI_PAR_DEFAUT, type TriEleves } from "@/components/admin/eleves/tri";

const DELAI = 250;

// Recherche par nom ou e-mail, filtrée pendant la frappe. Sans JavaScript, le formulaire GET fait le même travail avec Entrée.
// Dans la liste, la transition est partagée : les lignes restent affichées, atténuées, le temps du nouveau rendu (F-45).
// - Le champ suit l'adresse hors frappe en cours : un clic sur « Élèves » (adresse remise à zéro) le vide (R-ADM-3).
// - Une frappe en attente lit le filtre et le tag courants, et un clic sur un lien (filtre, tag, ligne) l'abandonne :
//   le champ reprend la recherche de l'adresse, et le choix fait juste après n'est plus écrasé (R-ADM-7).
// - La croix n'existe que si le champ a du texte (:placeholder-shown), sans état à resynchroniser (InputClear d'UI SDK
//   n'est pas encore habillé dans components/ui/input.tsx).
// Le tri de la liste (`?tri=`) est gardé d'une recherche à l'autre.
export function RechercheEleves({
  q,
  filtre,
  tag,
  etiquette = "",
  concerne = "",
  tri = TRI_PAR_DEFAUT,
  className,
}: {
  q: string;
  filtre: FiltreEleves;
  tag: string;
  etiquette?: string;
  concerne?: string;
  tri?: TriEleves;
  className?: string;
}) {
  const router = useRouter();
  const liste = useListeEleves();
  const [enCoursLocal, demarrerLocal] = useTransition();
  const enCours = liste?.enCours ?? enCoursLocal;
  const demarrer = liste?.demarrer ?? demarrerLocal;
  const champ = useRef<HTMLInputElement>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const courant = useRef({ q, filtre, tag, etiquette, concerne, tri });

  useEffect(() => {
    courant.current = { q, filtre, tag, etiquette, concerne, tri };
  }, [q, filtre, tag, etiquette, concerne, tri]);

  // Hors frappe en cours : sans le focus, ou avec le focus mais sans frappe en attente (retour arrière du navigateur).
  useEffect(() => {
    const el = champ.current;
    if (el && (document.activeElement !== el || (minuterie.current === undefined && el.value.trim() !== q))) el.value = q;
  }, [q]);

  useEffect(() => {
    const annuler = (e: MouseEvent) => {
      if (minuterie.current !== undefined && (e.target as Element | null)?.closest?.("a[href]")) {
        clearTimeout(minuterie.current);
        minuterie.current = undefined;
        if (champ.current) champ.current.value = courant.current.q;
      }
    };
    document.addEventListener("click", annuler, true);
    return () => {
      document.removeEventListener("click", annuler, true);
      clearTimeout(minuterie.current);
    };
  }, []);

  function chercher(valeur: string, delai = DELAI) {
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => {
      minuterie.current = undefined;
      const { filtre: filtreCourant, tag: tagCourant, etiquette: etiquetteCourante, tri: triCourant } = courant.current;
      const adresse = adresseEleves({
        q: valeur.trim(),
        filtre: filtreCourant,
        tag: tagCourant,
        etiquette: etiquetteCourante,
        concerne: courant.current.concerne,
      });
      demarrer(() => router.replace(avecTri(adresse, triCourant), { scroll: false }));
    }, delai);
  }

  function effacer() {
    if (champ.current) champ.current.value = "";
    chercher("", 0);
    champ.current?.focus();
  }

  return (
    <Form action="/admin/eleves" role="search" className={cn("relative min-w-0 flex-[1_1_15rem]", className)}>
      <label htmlFor="recherche-eleves" className="sr-only">
        Rechercher un élève
      </label>
      <span className="pointer-events-none absolute top-1/2 left-3 grid size-4 -translate-y-1/2 place-items-center text-ink-3" aria-hidden="true">
        {enCours ? <Spinner /> : <Search className="size-4" strokeWidth={1.75} />}
      </span>
      <Input
        ref={champ}
        id="recherche-eleves"
        name="q"
        type="search"
        defaultValue={q}
        placeholder="Nom ou e-mail"
        autoComplete="off"
        spellCheck={false}
        className="peer h-9 pr-10 placeholder-shown:pr-2 pl-[38px] @min-[560px]:pointer-fine:h-[38px] [&::-webkit-search-cancel-button]:appearance-none"
        onValueChange={(valeur) => chercher(valeur)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && e.currentTarget.value) effacer();
        }}
      />
      {filtre !== "tous" ? <input type="hidden" name="filtre" value={filtre} /> : null}
      {tag ? <input type="hidden" name="tag" value={tag} /> : null}
      {etiquette ? <input type="hidden" name="etiquette" value={etiquette} /> : null}
      {concerne ? <input type="hidden" name="concerne" value={concerne} /> : null}
      {tri !== TRI_PAR_DEFAUT ? <input type="hidden" name="tri" value={tri} /> : null}
      <button
        type="button"
        onClick={effacer}
        aria-label="Effacer la recherche"
        className="absolute top-1/2 right-1.5 hidden size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 transition-colors peer-[:not(:placeholder-shown)]:grid after:absolute after:-inset-2 hover:bg-hover hover:text-ink"
      >
        <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </Form>
  );
}
