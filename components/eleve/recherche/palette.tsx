"use client";

import { ArrowRight, LogIn, RotateCcw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { rechercherDansLesFormations } from "@/app/(eleve)/recherche/actions";
import { ContenuResultat, IconeResultat } from "@/components/eleve/recherche/resultat";
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { echecAction } from "@/lib/action-echouee";
import type { ResultatRecherche } from "@/lib/recherche";
import { LONGUEUR_MAX, LONGUEUR_MIN } from "@/lib/recherche-bornes";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Contenu de la fenêtre de recherche de l'élève : interroge l'action serveur 200 ms après la frappe, ignore les réponses
// périmées, se parcourt au clavier (flèches, Entrée, Échap) et ouvre le résultat ; « Voir tous les résultats » mène à
// /recherche. Après un échec : « Réessayer », ou Entrée pour la page /recherche (qui ne passe pas par l'action) ; session
// expirée : « Se reconnecter ». Chargé à la demande par components/eleve/recherche/ouvrir-recherche.tsx, qui porte le
// bouton, le raccourci et la fenêtre.

const ATTENTE_MS = 200;
const TOUS = "voir-tous-les-resultats";

// `essai` : numéro de la tentative pour cette saisie (« Réessayer » en relance une). `session` : la session a expiré.
type Reponse = { q: string; essai: number; resultats: ResultatRecherche[]; total: number } | { q: string; essai: number; erreur: string; session: boolean };

// Éléments de la liste après un échec
const PAGE = "ouvrir-la-page-de-recherche";
const REESSAYER = "reessayer";
const CONNEXION = "se-reconnecter";

export function Palette({ fermer }: { fermer: () => void }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState("");
  const [essai, setEssai] = useState(0);
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [selection, setSelection] = useState("");
  const numero = useRef(0);
  const q = saisie.trim().slice(0, LONGUEUR_MAX);
  const assez = q.length >= LONGUEUR_MIN;

  // Une recherche 200 ms après la dernière frappe (ou « Réessayer ») ; seule la plus récente s'affiche (les réponses
  // périmées sont ignorées). Après un échec, la page de recherche est l'élément choisi : Entrée l'ouvre.
  useEffect(() => {
    const n = ++numero.current;
    if (q.length < LONGUEUR_MIN) return;
    const minuteur = setTimeout(() => {
      rechercherDansLesFormations({ q })
        .then((r) => {
          if (n !== numero.current) return;
          if (!r.ok) {
            setReponse({ q, essai, erreur: r.erreur, session: r.session === true });
            return setSelection(r.session ? CONNEXION : PAGE);
          }
          setReponse({ q, essai, ...r.donnees });
          setSelection(r.donnees.resultats[0]?.cle ?? "");
        })
        .catch((erreur: unknown) => {
          // Action introuvable (onglet ouvert avant un déploiement), coupure réseau : le message dit de recharger.
          const message = echecAction("palette de recherche", erreur);
          if (n !== numero.current) return;
          setReponse({ q, essai, erreur: message, session: false });
          setSelection(PAGE);
        });
    }, ATTENTE_MS);
    return () => clearTimeout(minuteur);
  }, [q, essai]);

  const aJour = assez && reponse?.q === q && reponse.essai === essai;
  const enCours = assez && !aJour;
  const echec = aJour && "erreur" in reponse ? reponse : null;
  // Pendant la frappe, les résultats précédents restent affichés (atténués) plutôt que de clignoter.
  const affichee = assez && reponse && !("erreur" in reponse) ? reponse : null;
  const pageComplete = `/recherche?q=${encodeURIComponent(q)}`;
  // Session expirée : la connexion, puis retour sur la page de recherche avec la même saisie.
  const connexion = `/connexion?suite=${encodeURIComponent(pageComplete)}`;

  function ouvrir(href: string) {
    fermer();
    router.push(href);
  }

  function reessayer() {
    setSelection("");
    setEssai((e) => e + 1);
    champ.current?.focus();
  }

  const annonce = !assez
    ? ""
    : enCours
      ? "Recherche en cours"
      : echec
        ? echec.erreur
        : affichee
          ? affichee.total
            ? `${affichee.total} résultat${affichee.total > 1 ? "s" : ""}`
            : "Aucun résultat"
          : "";

  return (
    // Motif Command : le champ sans cadre (la fenêtre en est déjà un), posé sur un filet ; l'élément choisi sur voile
    // jaune, sans trait d'encre (la sélection d'une liste dans tout le système), au clavier comme à la souris.
    <Command
      filter={false}
      loop
      value={selection || null}
      onValueChange={(valeur) => setSelection(valeur ?? "")}
      query={saisie}
      onQueryChange={(texte) => setSaisie(texte)}
      announcement={() => null}
      className="rounded-none bg-transparent p-2 max-sm:[&_[data-slot=command-input-wrapper]]:pr-10 [&_[data-slot=command-input-wrapper]]:mb-1.5 [&_[data-slot=command-input-wrapper]]:h-11 [&_[data-slot=command-input-wrapper]]:rounded-none [&_[data-slot=command-input-wrapper]]:border-0 [&_[data-slot=command-input-wrapper]]:border-b [&_[data-slot=command-input-wrapper]]:border-line! [&_[data-slot=command-input-wrapper]]:bg-transparent [&_[data-slot=command-input-wrapper]]:pb-1.5 [&_[data-slot=command-input-wrapper]]:shadow-none! [&_[data-slot=command-item][data-highlighted]]:bg-choisi [&_[data-slot=command-item][data-highlighted]]:shadow-none!"
    >
      <CommandInput
        aria-label="Rechercher dans vos formations"
        ref={champ}
        maxLength={LONGUEUR_MAX}
        placeholder="Rechercher dans vos formations"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          // Entrée avant la réponse : la page complète, plutôt qu'un résultat de la recherche précédente. Après un
          // échec : la page complète (ou la connexion), sauf si « Réessayer » est choisi.
          if (enCours || (echec && selection !== REESSAYER)) {
            e.preventDefault();
            ouvrir(echec?.session ? connexion : pageComplete);
          }
        }}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
      <CommandEmpty className="px-2 py-6 text-center">
        {(etat) =>
          !etat.empty ? null : !assez ? (
            <span className="text-ink-3">
              Tapez au moins {LONGUEUR_MIN} caractères{FINE}: un titre, un mot du cours, un chapitre de vidéo
            </span>
          ) : enCours ? (
            <span className="inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Recherche…
            </span>
          ) : (
            <span className="grid gap-1">
              <span className="font-semibold text-ink">Aucun résultat pour {guillemets(q.length > 40 ? `${q.slice(0, 39)}…` : q)}</span>
              <span className="text-ink-3">Essayez un autre mot, ou moins de mots</span>
            </span>
          )
        }
      </CommandEmpty>
      <CommandList
        aria-busy={enCours || undefined}
        className={cn("max-h-none min-h-0 flex-1 transition-opacity duration-150", enCours && affichee && "opacity-60")}
      >
        {echec ? (
          <>
            <div role="presentation" className="px-2 pt-5 pb-3 text-center text-error">
              {echec.erreur}
            </div>
            <CommandGroup>
              {echec.session ? (
                <CommandItem value={CONNEXION} onSelect={() => ouvrir(connexion)} className="rounded-[10px] px-2.5">
                  <CommandItemIcon>
                    <LogIn strokeWidth={1.75} />
                  </CommandItemIcon>
                  <span className="flex-1">Se reconnecter</span>
                  <ArrowRight strokeWidth={1.75} aria-hidden="true" />
                </CommandItem>
              ) : (
                <>
                  <CommandItem value={PAGE} onSelect={() => ouvrir(pageComplete)} className="rounded-[10px] px-2.5">
                    <CommandItemIcon>
                      <Search strokeWidth={1.75} />
                    </CommandItemIcon>
                    <span className="flex-1">Ouvrir la page de recherche</span>
                    <ArrowRight strokeWidth={1.75} aria-hidden="true" />
                  </CommandItem>
                  <CommandItem value={REESSAYER} onSelect={reessayer} className="rounded-[10px] px-2.5">
                    <CommandItemIcon>
                      <RotateCcw strokeWidth={1.75} />
                    </CommandItemIcon>
                    <span className="flex-1">Réessayer</span>
                  </CommandItem>
                </>
              )}
            </CommandGroup>
          </>
        ) : affichee?.resultats.length ? (
          <>
            <CommandGroup>
              <CommandGroupLabel>Résultats</CommandGroupLabel>
              {affichee.resultats.map((r) => (
                <CommandItem key={r.cle} value={r.cle} onSelect={() => ouvrir(r.href)} className="items-start gap-3 rounded-[10px] px-2.5 py-2">
                  <CommandItemIcon>
                    <IconeResultat resultat={r} compact />
                  </CommandItemIcon>
                  <ContenuResultat resultat={r} compact />
                </CommandItem>
              ))}
            </CommandGroup>
            {/* « Voir tous les résultats » seulement quand la palette n'en montre qu'une partie. */}
            {affichee.total > affichee.resultats.length ? (
              <CommandGroup>
                <CommandItem value={TOUS} onSelect={() => ouvrir(`/recherche?q=${encodeURIComponent(affichee.q)}`)} className="rounded-[10px] px-2.5">
                  <CommandItemIcon>
                    <Search strokeWidth={1.75} />
                  </CommandItemIcon>
                  <span className="flex-1">
                    Voir tous les résultats <span className="donnee ml-0.5 text-ink-3">{affichee.total}</span>
                  </span>
                  <ArrowRight strokeWidth={1.75} aria-hidden="true" />
                </CommandItem>
              </CommandGroup>
            ) : null}
          </>
        ) : null}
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
