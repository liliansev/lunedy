"use client";

import { Check, CircleDot, LogOut, Send, TriangleAlert, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button } from "@/components/admin/controles";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";
import type { DonneesToast } from "@/components/ui/toast";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

type Resultat = { ok: true; donnees: unknown } | { ok: false; erreur: string };
type Options = { rafraichir?: boolean; cle?: string };
type Suivre = <R extends Resultat>(action: () => Promise<R>, options?: Options) => Promise<R | null>;

// Un éditeur de contenu inscrit dans le brouillon de modification d'une leçon publiée (use-sauvegarde-auto.ts).
export type EditeurInscrit = { nom: string; publier: () => Promise<boolean>; abandonner: () => void };

type Contexte = {
  suivre: Suivre;
  // Une modification tapée mais pas encore envoyée (éditeur Markdown, pendant la temporisation) ; en publication
  // différée, une modification pas encore publiée
  signalerAttente: (cle: string, enAttente: boolean) => void;
  enCours: boolean;
  enAttente: boolean;
  enErreur: boolean;
  aEnregistre: boolean;
  // Leçon publiée : ses contenus ne partent plus à la frappe, ils attendent « Publier les changements »
  differe: boolean;
  inscrire: (cle: string, editeur: EditeurInscrit) => () => void;
  publierChangements: () => Promise<void>;
  abandonnerChangements: () => void;
  // Saisie incomplète d'un éditeur en différé (question sans bonne réponse…) : la publication attend qu'elle soit complète
  signalerProbleme: (cle: string, probleme: string | null) => void;
  probleme: string | null;
  // Une modification ni publiée ni gardée dans le navigateur (stockage plein ou bloqué) : la navigation interne est
  // retenue tant qu'elle existe. `retenirNavigation` rend vrai quand le départ attend une confirmation (touches J et K).
  signalerNonGarde: (cle: string, nonGarde: boolean) => void;
  retenirNavigation: (adresse: string) => boolean;
};

const Contexte = createContext<Contexte | null>(null);

function modifier(ensemble: ReadonlySet<string>, cle: string, present: boolean) {
  if (ensemble.has(cle) === present) return ensemble;
  const copie = new Set(ensemble);
  if (present) copie.add(cle);
  else copie.delete(cle);
  return copie;
}

// Enregistrement automatique du constructeur. Une modification de contenu passe par `suivre` avec une clé
// (la ressource modifiée) : son erreur reste affichée tant que cette ressource n'a pas été enregistrée,
// même si d'autres modifications réussissent entre-temps. Une action sans clé (publier, déplacer) n'a que sa notification.
// `differe` : la leçon est publiée ; ses contenus (texte, questions, étapes, consigne, chapitres) restent un brouillon de
// modification, gardé dans le navigateur, jusqu'à « Publier les changements » (comme la page d'aide). Les titres et les
// réglages (statut, déplacement) s'appliquent toujours aussitôt.
export function SuiviEnregistrement({ children, differe = false }: { children: ReactNode; differe?: boolean }) {
  const router = useRouter();
  const [enVol, setEnVol] = useState(0);
  const [erreurs, setErreurs] = useState<ReadonlySet<string>>(new Set());
  const [attentes, setAttentes] = useState<ReadonlySet<string>>(new Set());
  const [aEnregistre, setAEnregistre] = useState(false);
  const [problemes, setProblemes] = useState<ReadonlyMap<string, string>>(new Map());
  const [nonGardes, setNonGardes] = useState<ReadonlySet<string>>(new Set());
  const [depart, setDepart] = useState<string | null>(null);
  const inscrits = useRef(new Map<string, EditeurInscrit>());
  const attentesCourantes = useRef(attentes);
  useLayoutEffect(() => {
    attentesCourantes.current = attentes;
  }, [attentes]);

  const suivre = useCallback<Suivre>(
    async (action, { rafraichir = true, cle } = {}) => {
      setEnVol((n) => n + 1);
      try {
        const resultat = await action();
        if (!resultat.ok) {
          toast.error(resultat.erreur);
          if (cle) setErreurs((e) => modifier(e, cle, true));
        } else {
          if (cle) setErreurs((e) => modifier(e, cle, false));
          setAEnregistre(true);
          if (rafraichir) router.refresh();
        }
        return resultat;
      } catch (erreur) {
        console.error(erreur);
        toast.error("La modification n’a pas été enregistrée. Vérifiez votre connexion puis réessayez.");
        if (cle) setErreurs((e) => modifier(e, cle, true));
        return null;
      } finally {
        setEnVol((n) => n - 1);
      }
    },
    [router],
  );

  const signalerAttente = useCallback((cle: string, enAttente: boolean) => setAttentes((a) => modifier(a, cle, enAttente)), []);
  const inscrire = useCallback((cle: string, editeur: EditeurInscrit) => {
    inscrits.current.set(cle, editeur);
    return () => {
      if (inscrits.current.get(cle) === editeur) inscrits.current.delete(cle);
    };
  }, []);
  const enAttenteDe = useCallback(
    () => [...attentesCourantes.current].map((cle) => inscrits.current.get(cle)).filter((e): e is EditeurInscrit => Boolean(e)),
    [],
  );
  const signalerProbleme = useCallback(
    (cle: string, probleme: string | null) =>
      setProblemes((avant) => {
        if ((avant.get(cle) ?? null) === probleme) return avant;
        const copie = new Map(avant);
        if (probleme) copie.set(cle, probleme);
        else copie.delete(cle);
        return copie;
      }),
    [],
  );
  const probleme = [...problemes].find(([cle]) => attentes.has(cle))?.[1] ?? null;
  // Un éditeur après l'autre (description puis chapitres, introduction puis questions), arrêt au premier refus : on sait
  // toujours ce qui est en ligne. Le refus a son propre message (suivre) ; si une partie était déjà partie, un second
  // message dit ce qui est en ligne et ce qui reste en brouillon.
  const publierChangements = useCallback(async () => {
    const editeurs = enAttenteDe();
    if (!editeurs.length) return;
    const publies: string[] = [];
    for (const [i, editeur] of editeurs.entries()) {
      if (await editeur.publier()) {
        publies.push(editeur.nom);
        continue;
      }
      if (publies.length) {
        toast.warning("Publication en partie seulement.", {
          description: `En ligne${FINE}: ${publies.join(", ")}. Restent en brouillon${FINE}: ${editeurs
            .slice(i)
            .map((e) => e.nom)
            .join(", ")}.`,
          duration: 15_000,
          data: { fermeture: true } satisfies DonneesToast,
        });
        router.refresh();
      }
      return;
    }
    toast.success(`Changements publiés${FINE}: les élèves les voient déjà.`);
    router.refresh();
  }, [router, enAttenteDe]);
  const abandonnerChangements = useCallback(() => {
    for (const e of enAttenteDe()) e.abandonner();
    toast(`Modifications abandonnées${FINE}: la version en ligne est revenue.`);
  }, [enAttenteDe]);

  // Modification ni publiée ni gardée (le navigateur a refusé de l'écrire) : un lien interne (fil d'Ariane, leçons
  // voisines, barre latérale) est retenu et passe par une confirmation, comme les étapes d'une offre (écouteur du
  // document en capture, avant le routeur de Next). Passent : nouvel onglet, touches de modification, autre site.
  const signalerNonGarde = useCallback((cle: string, nonGarde: boolean) => setNonGardes((n) => modifier(n, cle, nonGarde)), []);
  const aRetenir = nonGardes.size > 0;
  const aRetenirCourant = useRef(aRetenir);
  useLayoutEffect(() => {
    aRetenirCourant.current = aRetenir;
  }, [aRetenir]);
  const retenirNavigation = useCallback((adresse: string) => {
    if (!aRetenirCourant.current) return false;
    setDepart(adresse);
    return true;
  }, []);
  useEffect(() => {
    if (!aRetenir) return;
    function surClic(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const lien = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(lien instanceof HTMLAnchorElement)) return;
      if ((lien.target && lien.target !== "_self") || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      e.preventDefault();
      e.stopPropagation();
      setDepart(`${url.pathname}${url.search}${url.hash}`);
    }
    document.addEventListener("click", surClic, true);
    return () => document.removeEventListener("click", surClic, true);
  }, [aRetenir]);

  const valeur = useMemo<Contexte>(
    () => ({
      suivre,
      signalerAttente,
      enCours: enVol > 0,
      enAttente: attentes.size > 0,
      enErreur: erreurs.size > 0,
      aEnregistre,
      differe,
      inscrire,
      publierChangements,
      abandonnerChangements,
      signalerProbleme,
      probleme,
      signalerNonGarde,
      retenirNavigation,
    }),
    [
      suivre,
      signalerAttente,
      enVol,
      attentes,
      erreurs,
      aEnregistre,
      differe,
      inscrire,
      publierChangements,
      abandonnerChangements,
      signalerProbleme,
      probleme,
      signalerNonGarde,
      retenirNavigation,
    ],
  );
  return (
    <Contexte value={valeur}>
      {children}
      <AlertDialog open={depart !== null} onOpenChange={(ouvert) => (ouvert ? undefined : setDepart(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>Quitter sans publier{FINE}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Vos modifications ne sont pas publiées, et votre navigateur n’a pas pu les garder pour plus tard{FINE}: en quittant cette page, elles sont
              perdues. Publiez-les d’abord, ou copiez votre texte.
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Rester sur la page</AlertDialogClose>
            <AlertDialogClose
              value="confirm"
              action={() => {
                if (depart) router.push(depart);
              }}
              render={<Button variant="destructive" />}
            >
              <LogOut strokeWidth={1.75} aria-hidden="true" />
              Quitter sans publier
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Contexte>
  );
}

export function useEnregistrement() {
  const contexte = use(Contexte);
  if (!contexte) throw new Error("useEnregistrement doit être utilisé dans <SuiviEnregistrement>.");
  return contexte;
}

// Indicateur d'enregistrement (en-tête collant du constructeur et de l'éditeur) : un état réel, jamais une phrase de
// principe (2026-11-13, à la place de « Enregistrement automatique » et « Publication à la demande ») : au repos, «
// Enregistré » en encre 3 (tout ce qui est à l'écran est en base) ; après une modification, coche verte et « Enregistré
// ». Une leçon publiée qui attend montre « Annuler les modifications » et « Publier les changements »
// (ActionsBrouillon). Au téléphone, l'icône seule. Pour les lecteurs d'écran, une région `status` polie n'annonce que
// les issues (« Enregistré », « Non enregistré », « Modifications non publiées ») : pas chaque pause de frappe.
export function IndicateurEnregistrement({ className }: { className?: string }) {
  const { enCours, enAttente, enErreur, aEnregistre, differe } = useEnregistrement();
  const [icone, texte] = enErreur
    ? [<TriangleAlert key="e" className="size-3.5 text-error" strokeWidth={1.75} aria-hidden="true" />, "Non enregistré"]
    : enCours
      ? [<Spinner key="c" />, differe ? "Publication…" : "Enregistrement…"]
      : enAttente
        ? [
            <CircleDot key="a" className={cn("size-3.5", differe && "text-warn")} strokeWidth={1.75} aria-hidden="true" />,
            differe ? "Modifications non publiées" : "Modification en attente",
          ]
        : aEnregistre
          ? [<Check key="o" className="size-3.5 text-success" strokeWidth={2.25} aria-hidden="true" />, differe ? "Publié" : "Enregistré"]
          : [<Check key="r" className="size-3.5" strokeWidth={1.75} aria-hidden="true" />, "Enregistré"];
  const annonce = enErreur ? "Non enregistré" : enCours ? "" : enAttente ? (differe ? "Modifications non publiées" : "") : aEnregistre ? texte : "";
  // Brouillon de modification en attente : « Annuler les modifications » et « Publier les changements » le disent déjà à
  // l'écran ; l'indicateur ne garde que son annonce.
  if (differe && enAttente && !enErreur && !enCours)
    return (
      <span role="status" aria-live="polite" className="sr-only">
        {annonce}
      </span>
    );
  // Au téléphone, rien n'est enregistré ni en erreur : pas de coche seule sans mot. L'indicateur sort du flux et ne
  // garde que son annonce ; l'attente, la roue et l'erreur restent visibles.
  const auRepos = !enErreur && !enCours && !enAttente;
  return (
    <span className={cn("texte-meta inline-flex min-w-0 items-center gap-1.5 text-ink-3", className, auRepos && "@max-[560px]:sr-only")}>
      <span className="inline-flex size-4 flex-none items-center justify-center" title={texte}>
        {icone}
      </span>
      <span aria-hidden="true" className="truncate @max-[560px]:sr-only">
        {texte}
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {annonce}
      </span>
    </span>
  );
}

// Brouillon de modification d'une leçon publiée : « Annuler les modifications » et « Publier les changements », dans
// l'en-tête collant, seulement quand quelque chose attend. Une saisie incomplète (question sans bonne réponse…) bloque
// la publication et le dit.
export function ActionsBrouillon() {
  const { differe, enAttente, enCours, publierChangements, abandonnerChangements, probleme } = useEnregistrement();
  const [publication, setPublication] = useState(false);
  if (!differe || !enAttente) return null;
  const bloque = probleme;
  return (
    <span className="flex items-center gap-1.5">
      <Button type="button" variant="ghost" size="sm" disabled={publication} onClick={abandonnerChangements} className="@max-[560px]:size-8 @max-[560px]:px-0">
        <Undo2 strokeWidth={1.75} aria-hidden="true" />
        <span className="@max-[560px]:sr-only">Annuler les modifications</span>
      </Button>
      <Button
        type="button"
        size="sm"
        chargement={publication || enCours}
        disabled={Boolean(bloque)}
        title={bloque ? `Pas encore publiable${FINE}: ${bloque}` : undefined}
        aria-describedby={bloque ? "brouillon-bloque" : undefined}
        onClick={async () => {
          setPublication(true);
          try {
            await publierChangements();
          } finally {
            setPublication(false);
          }
        }}
      >
        <Send strokeWidth={1.75} aria-hidden="true" />
        Publier les changements
      </Button>
      {bloque ? (
        <span id="brouillon-bloque" className="sr-only">
          Pas encore publiable{FINE}: {bloque}
        </span>
      ) : null}
    </span>
  );
}
