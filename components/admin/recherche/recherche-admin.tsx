"use client";

import { CalendarCheck, FileText, LibraryBig, LogIn, RotateCcw, Search, ShoppingBag, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { registerShortcut, useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import { rechercherDansAdmin } from "@/components/admin/recherche/actions";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList } from "@/components/ui/command";
import { Dialog, DialogCloseIcon, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { echecAction } from "@/lib/action-echouee";
import type { Fonctions } from "@/lib/fonctions-base";
import { chercherPages, pagesAdmin, pagesCourantes } from "@/lib/pages-admin";
import type { GenreAdmin, ResultatAdmin } from "@/lib/recherche-admin";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { LONGUEUR_MAX, LONGUEUR_MIN } from "@/lib/recherche-bornes";

// Recherche de l'administration (⌘K ou Ctrl+K, ou le bouton) : pages, sessions, élèves, formations, leçons, offres. Champ
// vide, elle propose les pages courantes ; les pages se filtrent sur place, le reste vient du serveur. Même mécanique que
// la palette de l'élève (components/eleve/recherche/ouvrir-recherche.tsx) : action serveur 200 ms après la frappe,
// réponses périmées ignorées, flèches, Entrée, Échap. Deux apparences : `barre`, bouton large sous le logo de la barre
// latérale noire ; `icone`, bouton icône de la barre haute du téléphone (le tiroir n'en a pas : une navigation depuis la
// palette ne le refermerait pas).
// Conflit avec le ⌘K « Lien » de l'éditeur Markdown, tranché ainsi : dans le champ de l'éditeur, ⌘K fait un lien (il
// marque la touche comme traitée, et la palette ignore une touche déjà traitée) ; partout ailleurs, ⌘K ouvre la recherche.

type Apparence = "barre" | "icone";
const ATTENTE_MS = 200;

// La barre latérale et la barre haute du téléphone ont chacune leur bouton, montés ensemble : un seul ⌘K est déclaré
// (raccourcis partagés de UI SDK), qui ouvre la palette dont le bouton se voit. Palette ouverte, la fenêtre a le sien
// (`layer`), qui la referme : les raccourcis de la page se taisent sous une fenêtre modale.
type Instance = { declencheur: RefObject<HTMLElement | null>; ouvert: () => boolean; basculer: () => void };
const instances = new Set<Instance>();
let retirerRaccourci: (() => void) | null = null;

function visible(element: HTMLElement | null) {
  if (!element) return false;
  return typeof element.checkVisibility === "function" ? element.checkVisibility() : element.offsetParent !== null;
}

const ouverte = () => [...instances].find((i) => i.ouvert());

function surRaccourci() {
  const liste = [...instances];
  const cible = ouverte() ?? liste.findLast((i) => visible(i.declencheur.current)) ?? liste.at(-1);
  cible?.basculer();
}

function useRaccourciRecherche(instance: Instance) {
  useEffect(() => {
    instances.add(instance);
    retirerRaccourci ??= registerShortcut("mod+k", surRaccourci, { description: "Rechercher" });
    return () => {
      instances.delete(instance);
      if (instances.size) return;
      retirerRaccourci?.();
      retirerRaccourci = null;
    };
  }, [instance]);
}

export function RechercheAdmin({ apparence = "barre", fonctions, className }: { apparence?: Apparence; fonctions: Fonctions; className?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const declencheur = useRef<HTMLButtonElement>(null);
  const contenu = useRef<HTMLDivElement>(null);
  const etatOuvert = useRef(false);
  useEffect(() => {
    etatOuvert.current = ouvert;
  }, [ouvert]);
  const [instance] = useState<Instance>(() => ({ declencheur, ouvert: () => etatOuvert.current, basculer: () => setOuvert((o) => !o) }));
  useRaccourciRecherche(instance);
  useShortcut(ouvert ? "mod+k" : null, () => setOuvert(false), { layer: contenu });
  const raccourci = useShortcutHint("mod+k");

  return (
    <Dialog open={ouvert} onOpenChange={setOuvert}>
      {apparence === "barre" ? (
        <DialogTrigger
          ref={declencheur}
          aria-label="Rechercher une page, une session, un élève ou une formation"
          aria-keyshortcuts={raccourci.ariaKeyshortcuts}
          render={
            <Button
              variant="outline"
              className={cn(
                "h-[30px] w-full justify-start gap-2 rounded-md px-2 text-[0.8125rem] font-normal text-ink-3 hover:translate-y-0 hover:text-ink-2 aria-expanded:text-ink-2 pointer-coarse:h-11",
                className,
              )}
            />
          }
        >
          <Search className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">Rechercher</span>
          <kbd
            aria-hidden="true"
            className="rounded-chip border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-xs font-medium tracking-[0.02em] text-ink-3"
          >
            {raccourci.text}
          </kbd>
        </DialogTrigger>
      ) : (
        <DialogTrigger
          ref={declencheur}
          aria-label="Rechercher une page, une session, un élève ou une formation"
          aria-keyshortcuts={raccourci.ariaKeyshortcuts}
          render={<Button variant="ghost" size="icon" className={cn("size-11 text-ink", className)} />}
        >
          <Search className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
        </DialogTrigger>
      )}
      <DialogContent
        ref={contenu}
        className="top-[max(12px,8dvh)] h-[min(520px,calc(100dvh-max(12px,8dvh)-12px))] w-[min(640px,calc(100%-24px))] translate-y-0 grid-rows-[minmax(0,1fr)] min-[880px]:top-[14dvh]"
      >
        <DialogTitle className="sr-only">Rechercher dans l’administration</DialogTitle>
        <DialogDescription className="sr-only">
          Tapez au moins {LONGUEUR_MIN} caractères{FINE}: une page, une session, un élève, une formation, une leçon ou une offre. Flèches pour choisir, Entrée
          pour ouvrir, Échap pour fermer.
        </DialogDescription>
        {/* Démontée à la fermeture : la palette repart vide à chaque ouverture. */}
        {ouvert ? <Palette fonctions={fonctions} fermer={() => setOuvert(false)} /> : null}
        {/* Croix au téléphone seulement (pas de touche Échap), à droite du champ ; après lui dans le document. */}
        <DialogCloseIcon className="top-3 right-2 sm:hidden" />
      </DialogContent>
    </Dialog>
  );
}

type Reponse = { q: string; essai: number; resultats: ResultatAdmin[]; total: number } | { q: string; essai: number; erreur: string; session: boolean };

const TITRES: Record<GenreAdmin, string> = { session: "Sessions", formation: "Formations", lecon: "Leçons", eleve: "Élèves", offre: "Offres" };
const REESSAYER = "reessayer";
const CONNEXION = "se-reconnecter";

const ICONE_GENRE = { page: FileText, session: CalendarCheck, formation: LibraryBig, eleve: UserRound, offre: ShoppingBag, lecon: LibraryBig };

function IconeResultat({ genre, typeLecon }: { genre: GenreAdmin | "page"; typeLecon?: ResultatAdmin["typeLecon"] }) {
  const Icone = genre === "lecon" && typeLecon ? ICONE_TYPE[typeLecon] : ICONE_GENRE[genre];
  return (
    <span className="mt-0.5 grid size-7 flex-none place-items-center rounded-md border border-line bg-surface text-ink-2" aria-hidden="true">
      <Icone className="size-[15px]" strokeWidth={1.75} />
    </span>
  );
}

function Palette({ fonctions, fermer }: { fonctions: Fonctions; fermer: () => void }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState("");
  const [essai, setEssai] = useState(0);
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [selection, setSelection] = useState("");
  const numero = useRef(0);
  const q = saisie.trim().slice(0, LONGUEUR_MAX);
  const assez = q.length >= LONGUEUR_MIN;
  const toutes = useMemo(() => pagesAdmin(fonctions), [fonctions]);
  const pages = q ? chercherPages(toutes, q) : pagesCourantes(toutes);

  useEffect(() => {
    const n = ++numero.current;
    if (q.length < LONGUEUR_MIN) return;
    const minuteur = setTimeout(() => {
      rechercherDansAdmin({ q })
        .then((r) => {
          if (n !== numero.current) return;
          if (!r.ok) {
            setReponse({ q, essai, erreur: r.erreur, session: r.session === true });
            return setSelection(r.session ? CONNEXION : REESSAYER);
          }
          setReponse({ q, essai, ...r.donnees });
          setSelection(chercherPages(toutes, q)[0]?.href ?? r.donnees.resultats[0]?.cle ?? "");
        })
        .catch((erreur: unknown) => {
          const message = echecAction("recherche de l’administration", erreur);
          if (n !== numero.current) return;
          setReponse({ q, essai, erreur: message, session: false });
          setSelection(REESSAYER);
        });
    }, ATTENTE_MS);
    return () => clearTimeout(minuteur);
  }, [q, essai, toutes]);

  const aJour = assez && reponse?.q === q && reponse.essai === essai;
  const enCours = assez && !aJour;
  const echec = aJour && "erreur" in reponse ? reponse : null;
  const affichee = assez && reponse && !("erreur" in reponse) ? reponse : null;
  const groupes = (["session", "eleve", "formation", "lecon", "offre"] as const)
    .map((genre) => ({ genre, resultats: affichee?.resultats.filter((r) => r.genre === genre) ?? [] }))
    .filter((g) => g.resultats.length);

  function ouvrir(href: string) {
    fermer();
    router.push(href);
  }

  const annonce = !assez
    ? ""
    : enCours
      ? "Recherche en cours"
      : echec
        ? echec.erreur
        : affichee
          ? affichee.total + pages.length
            ? `${affichee.total + pages.length} résultat${affichee.total + pages.length > 1 ? "s" : ""}`
            : "Aucun résultat"
          : "";

  return (
    <Command
      filter={false}
      loop
      value={selection || null}
      onValueChange={(v) => setSelection(v ?? "")}
      query={saisie}
      onQueryChange={setSaisie}
      status={enCours ? "loading" : undefined}
      announcement={() => null}
      className="rounded-none bg-transparent p-2 max-sm:[&_[data-slot=command-input-wrapper]]:mr-10"
    >
      <CommandInput
        ref={champ}
        aria-label="Recherche dans l’administration"
        maxLength={LONGUEUR_MAX}
        placeholder="Page, session, élève, formation…"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
      <CommandEmpty className="px-2 py-6 text-center">
        {(etat) =>
          !etat.empty ? null : !assez ? (
            <span className="text-ink-3">
              Tapez au moins {LONGUEUR_MIN} caractères{FINE}: une page, une session, un nom ou une adresse d’élève, un titre
            </span>
          ) : enCours ? (
            <span className="inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Recherche…
            </span>
          ) : (
            <span className="grid gap-1">
              <span className="font-medium text-ink">Aucun résultat pour {guillemets(q.length > 40 ? `${q.slice(0, 39)}…` : q)}</span>
              <span className="text-ink-3">Essayez un autre mot, ou moins de mots</span>
            </span>
          )
        }
      </CommandEmpty>
      <CommandList className={cn("max-h-none min-h-0 flex-1 transition-opacity duration-150", enCours && affichee && "opacity-60")}>
        {echec ? (
          <>
            <div role="presentation" className="px-2 pt-5 pb-3 text-center text-error">
              {echec.erreur}
            </div>
            <CommandGroup>
              {echec.session ? (
                <CommandItem value={CONNEXION} onSelect={() => ouvrir(`/connexion?suite=${encodeURIComponent("/admin")}`)} className="rounded-[10px] px-2.5">
                  <CommandItemIcon>
                    <LogIn strokeWidth={1.75} aria-hidden="true" />
                  </CommandItemIcon>
                  <span className="flex-1">Se reconnecter</span>
                </CommandItem>
              ) : (
                <CommandItem
                  value={REESSAYER}
                  onSelect={() => {
                    setSelection("");
                    setEssai((e) => e + 1);
                    champ.current?.focus();
                  }}
                  className="rounded-[10px] px-2.5"
                >
                  <CommandItemIcon>
                    <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                  </CommandItemIcon>
                  <span className="flex-1">Réessayer</span>
                </CommandItem>
              )}
            </CommandGroup>
          </>
        ) : (
          <>
            {pages.length ? (
              <CommandGroup>
                <CommandGroupLabel>{q ? "Pages" : "Aller à"}</CommandGroupLabel>
                {pages.map((p) => (
                  <CommandItem key={p.href} value={p.href} onSelect={() => ouvrir(p.href)} className="gap-3 rounded-[10px] px-2.5 py-1.5">
                    <IconeResultat genre="page" />
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{p.titre}</span>
                    {p.section && p.section !== p.titre ? <span className="texte-meta flex-none text-ink-3">{p.section}</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {groupes.map((g) => (
              <CommandGroup key={g.genre}>
                <CommandGroupLabel>{TITRES[g.genre]}</CommandGroupLabel>
                {g.resultats.map((r) => (
                  <CommandItem key={r.cle} value={r.cle} onSelect={() => ouvrir(r.href)} className="items-start gap-3 rounded-[10px] px-2.5 py-2">
                    <IconeResultat genre={r.genre} typeLecon={r.typeLecon} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-ink">{r.titre}</span>
                        {r.brouillon && r.genre === "lecon" ? <Badge variant="neutre">Brouillon</Badge> : null}
                      </span>
                      {r.detail ? (
                        <span className={cn("texte-meta truncate text-ink-3", r.genre === "eleve" && "donnee text-xs")}>
                          {r.genre === "lecon" && r.typeLecon ? `${LIBELLE_TYPE[r.typeLecon]} · ` : ""}
                          {r.detail}
                        </span>
                      ) : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </>
        )}
      </CommandList>
      <div aria-hidden="true" className="texte-meta mt-1 flex items-center gap-4 border-t border-line px-2 pt-2.5 pb-0.5 text-ink-3 pointer-coarse:hidden">
        <span className="inline-flex items-center gap-1.5">
          <Touche>↑</Touche>
          <Touche>↓</Touche>
          choisir
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Touche>Entrée</Touche>
          ouvrir
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Touche>Échap</Touche>
          fermer
        </span>
      </div>
    </Command>
  );
}

function Touche({ children }: { children: string }) {
  return <kbd className="rounded-chip border border-line bg-surface-2 px-1.5 py-px font-mono text-xs text-ink-2">{children}</kbd>;
}
