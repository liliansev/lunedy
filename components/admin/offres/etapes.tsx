"use client";

import { ArrowLeft, ArrowRight, Check, ChevronDown, LibraryBig, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, type MouseEvent, type ReactNode, type RefObject, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FieldValues, UseFormHandleSubmit } from "react-hook-form";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { toast } from "@ui-sdk/react/toast";
import { Button, buttonVariants } from "@/components/admin/controles";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import {
  type CleSuivi,
  type CleVue,
  ETAPES,
  type EtatEtape,
  type InfoEtape,
  type InfoSuivi,
  LIBELLE_ETAT,
  lireVue,
  SUIVIS,
  titreVue,
} from "@/components/admin/offres/etapes-definition";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Drawer, DrawerBody, DrawerCloseIcon, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { FINE, formaterNombre, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Configuration d'une offre en étapes (page /admin/offres/<id>). Toutes les étapes sont rendues par le serveur dans la
// page ; ce shell montre celle choisie (les autres restent montées, cachées : un formulaire garde sa saisie) et tient
// l'adresse à jour avec history.pushState (?etape=<clé>) et l'événement popstate, sans aller-retour serveur à chaque
// clic. Après un enregistrement, l'actualisation habituelle (revalidatePath, router.refresh) recalcule les états.
//
// Chaque formulaire d'une étape se déclare par useFormulaireEtape ; une action qui tourne sans formulaire (retrait d'une
// formule, interrupteur de publication) par useOccupationEtape. Le shell en tire :
// - un seul chemin pour enregistrer : « Enregistrer » dans le pied quand l'étape est modifiée (ou ⌘S / Ctrl+S), et
//   « Continuer » qui enregistre d'abord l'étape modifiée et ne passe à la suivante qu'en cas de succès (sinon, le focus
//   va au premier champ en erreur) ;
// - un formulaire dont l'enregistrement a un effet réel hors de la page (une formule créée dans Stripe, avec un lien de
//   paiement qui encaisse) le déclare (`effet`) : pas de bouton « Enregistrer » dans le pied (le formulaire a son bouton
//   explicite), et « Continuer » ou un départ demandent une confirmation qui nomme cet effet ;
// - quitter une étape modifiée (navigation, « Précédent », lien d'étape) ou la page (tout lien interne, y compris la
//   barre latérale) demande confirmation : Rester, Abandonner, ou Enregistrer puis partir ;
// - tant qu'une action ou un enregistrement tourne, on ne change pas d'étape (boutons et liens désactivés, retour du
//   navigateur annulé) ;
// - l'en-tête (menu « … ») est rendu dans le shell : ses fenêtres préviennent qu'une saisie sera perdue (useSaisieEnCours).

// Ce qu'un formulaire d'étape expose au shell : a-t-il des changements, une action tourne-t-elle (envoi en cours),
// l'enregistrer (vrai si c'est fait), les abandonner (retour aux valeurs enregistrées) ; `effet` : ce que
// l'enregistrement fait réellement, à confirmer avant de partir (« Mettre en vente la formule « 49 € en une fois » ? »).
export type EffetEnregistrement = { titre: string; phrase: string; bouton: string };
export type ApiFormulaire = {
  modifie: boolean;
  occupe?: boolean;
  effet?: EffetEnregistrement | null;
  enregistrer: () => Promise<boolean>;
  abandonner: () => void;
};

// Inscription des formulaires (stable : ne change jamais, les formulaires ne se réinscrivent pas)
type Registre = {
  inscrire: (id: string, vue: CleVue, api: RefObject<ApiFormulaire>) => () => void;
  signaler: (id: string, vue: CleVue, etat: { modifie: boolean; occupe: boolean; effet: boolean }) => void;
};
// Navigation entre étapes, avec confirmation (stable)
type Navigation = { aller: (vue: CleVue) => void };
// Ce qui est en cours sur la page : étapes modifiées (dans l'ordre des étapes) et action qui tourne
export type SaisieEnCours = { modifiees: CleVue[]; occupe: boolean };

const ContexteRegistre = createContext<Registre | null>(null);
const ContexteNavigation = createContext<Navigation | null>(null);
const ContexteSaisie = createContext<SaisieEnCours>({ modifiees: [], occupe: false });
// Étape qui contient le composant (un formulaire se déclare pour elle)
const ContexteVue = createContext<CleVue | null>(null);

const ORDRE: CleVue[] = [...ETAPES.map((e) => e.cle), ...SUIVIS.map((s) => s.cle)];
const DEJA_ENREGISTRE = async () => true;
const RIEN = () => {};

// Déclare le formulaire de l'étape qui le contient. Sans shell autour (formulaire utilisé ailleurs), ne fait rien.
export function useFormulaireEtape(api: ApiFormulaire) {
  const registre = useContext(ContexteRegistre);
  const vue = useContext(ContexteVue);
  const id = useId();
  const courant = useRef(api);
  useEffect(() => {
    courant.current = api;
  });
  useEffect(() => (registre && vue ? registre.inscrire(id, vue, courant) : undefined), [registre, vue, id]);
  const occupe = api.occupe ?? false;
  const effet = Boolean(api.effet);
  useEffect(() => {
    if (registre && vue) registre.signaler(id, vue, { modifie: api.modifie, occupe, effet });
  }, [registre, vue, id, api.modifie, occupe, effet]);
}

// Une action qui tourne dans l'étape sans formulaire à enregistrer (retirer une formule, publier la vitrine) : le
// shell ne change pas d'étape tant qu'elle n'a pas répondu.
export function useOccupationEtape(occupe: boolean) {
  useFormulaireEtape({ modifie: false, occupe, enregistrer: DEJA_ENREGISTRE, abandonner: RIEN });
}

// Étapes modifiées et action en cours, pour prévenir ailleurs dans la page (fenêtres d'archivage et de suppression).
export function useSaisieEnCours() {
  return useContext(ContexteSaisie);
}

// Enregistrement d'un formulaire React Hook Form pour le shell : validation (les erreurs s'affichent sous les champs),
// puis `envoyer`, qui rend vrai si c'est enregistré.
export function soumettre<T extends FieldValues>(handleSubmit: UseFormHandleSubmit<T>, envoyer: (valeurs: T) => Promise<boolean>) {
  return new Promise<boolean>((fin) => {
    handleSubmit(
      async (valeurs) => fin(await envoyer(valeurs)),
      () => fin(false),
    )().catch((erreur: unknown) => {
      console.error("[offres] enregistrement d'une étape", erreur);
      toast.error("L’enregistrement n’a pas abouti. Réessayez dans un instant.");
      fin(false);
    });
  });
}

// Premier champ en erreur (aria-invalid), à défaut le message d'erreur du formulaire, amené dans la vue ; null sinon.
function premiereErreur(racine: HTMLElement | null | undefined) {
  if (!racine) return null;
  const champ = racine.querySelector<HTMLElement>('[aria-invalid="true"]');
  const cible = champ ?? racine.querySelector<HTMLElement>('[role="alert"], [data-slot="alert"][data-variant="erreur"]');
  if (!cible) return null;
  if (!champ && !cible.hasAttribute("tabindex")) cible.tabIndex = -1;
  cible.scrollIntoView({ block: "center" });
  return cible;
}

// Après un échec : défile jusqu'au premier champ en erreur et y met le focus. Vrai si quelque chose a pris le focus.
export function focaliserPremiereErreur(racine: HTMLElement | null | undefined) {
  const cible = premiereErreur(racine);
  cible?.focus({ preventScroll: true });
  return cible !== null;
}

// Même chose, une fois rendus les messages que l'échec vient de poser (deux images plus tard).
export function focaliserErreurBientot(racine: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() => requestAnimationFrame(() => focaliserPremiereErreur(racine())));
}

// Lien vers une autre étape (récapitulatif, « Voir le contenu ») : même chemin que la navigation, confirmation comprise.
// Garde une vraie adresse : ouvert dans un nouvel onglet, il mène à l'étape.
export function LienVersEtape({
  vers,
  className,
  children,
  "aria-label": etiquette,
}: {
  vers: CleVue;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const navigation = useContext(ContexteNavigation);
  const { occupe } = useContext(ContexteSaisie);
  return (
    <a
      href={`?etape=${vers}`}
      aria-label={etiquette}
      aria-disabled={occupe || undefined}
      className={cn(className, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}
      onClick={(e) => suivreLien(e, navigation, vers)}
    >
      {children}
    </a>
  );
}

function suivreLien(e: MouseEvent<HTMLAnchorElement>, navigation: Navigation | null, vers: CleVue) {
  // Clic du milieu, touches de modification : le navigateur ouvre l'adresse ailleurs, comme pour tout lien.
  if (!navigation || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigation.aller(vers);
}

// Contenu d'une vue : la phrase sous son titre, une action à droite du titre, puis son contenu.
export type PanneauVue = { description: ReactNode; action?: ReactNode; contenu: ReactNode };

// Où mène la fenêtre de confirmation : une autre étape, ou une autre page (lien interne intercepté) ; `effet` : ce que
// l'enregistrement de l'étape quittée fait réellement (la fenêtre le nomme)
type Depart = ({ vers: "etape"; vue: CleVue } | { vers: "page"; adresse: string }) & { effet?: EffetEnregistrement | null };
type EtatFormulaire = { vue: CleVue; modifie: boolean; occupe: boolean; effet: boolean };

export function EtapesOffre({
  entete,
  etapes,
  suivis,
  initiale,
  parDefaut,
  panneaux,
  lectureSeule = false,
}: {
  // En-tête de la page (titre, menu « … », bandeau d'archive), rendu dans le shell pour que ses fenêtres sachent ce
  // qui n'est pas enregistré
  entete: ReactNode;
  etapes: InfoEtape[];
  suivis: InfoSuivi[];
  // Vue rendue par le serveur (?etape, sinon la première étape à faire)
  initiale: CleVue;
  // Vue d'une entrée d'historique sans ?etape
  parDefaut: CleVue;
  panneaux: Record<CleVue, PanneauVue>;
  // Offre archivée : rien à enregistrer, le pied n'a que des liens secondaires
  lectureSeule?: boolean;
}) {
  const router = useRouter();
  const [vue, setVue] = useState<CleVue>(initiale);
  const [etats, setEtats] = useState<ReadonlyMap<string, EtatFormulaire>>(() => new Map());
  const [listeOuverte, setListeOuverte] = useState(false);
  const [depart, setDepart] = useState<Depart | null>(null);
  const [enregistrement, setEnregistrement] = useState<"continuer" | "enregistrer" | "fenetre" | null>(null);

  const formulaires = useRef(new Map<string, { vue: CleVue; api: RefObject<ApiFormulaire> }>());
  const sections = useRef(new Map<CleVue, HTMLElement>());
  const vueCourante = useRef(vue);
  const vueParDefaut = useRef(parDefaut);
  // Vrai pendant un enregistrement lancé par le shell (Continuer, fenêtre) : lu sans attendre un rendu
  const enCours = useRef(false);
  // Chemin de la page : un retour du navigateur vers une autre page ne concerne pas le shell
  const chemin = useRef<string | null>(null);
  // Après un changement de vue, le focus va au conteneur de l'étape (une seule fois, pas au premier rendu).
  const focusApres = useRef(false);
  // Vue affichée à l'ouverture d'une fenêtre (liste des étapes, confirmation) : à sa fermeture, si l'étape a changé
  // entre-temps, le focus va à la nouvelle étape plutôt qu'à ce qui avait ouvert la fenêtre.
  const vueAvantListe = useRef<CleVue | null>(null);
  const vueAvantConfirmation = useRef<CleVue | null>(null);
  // Ce qui a ouvert la confirmation (lien, bouton), où le focus revient quand rien n'a changé
  const ouvreurConfirmation = useRef<HTMLElement | null>(null);
  const boutonListe = useRef<HTMLButtonElement>(null);
  // Enregistrement refusé depuis la fenêtre : à sa fermeture, le focus va au premier champ en erreur.
  const erreurApresFenetre = useRef(false);
  useEffect(() => {
    vueCourante.current = vue;
    vueParDefaut.current = parDefaut;
  });

  // Lectures sans attendre un rendu (au clic) : ce que les formulaires ont déclaré à leur dernier rendu
  function apis(vues?: CleVue[]) {
    return [...formulaires.current.values()].filter((f) => !vues || vues.includes(f.vue)).map((f) => ({ vue: f.vue, api: f.api.current }));
  }
  const occupeMaintenant = () => enCours.current || apis().some(({ api }) => api.occupe);
  const modifieMaintenant = (v: CleVue) => apis([v]).some(({ api }) => api.modifie);
  // Effet réel de l'enregistrement d'une étape modifiée (formule créée dans Stripe), à confirmer avant de partir
  const effetMaintenant = (vues: CleVue[]) => apis(vues).find(({ api }) => api.modifie && api.effet)?.api.effet ?? null;

  function afficher(cible: CleVue) {
    focusApres.current = true;
    setVue(cible);
    const url = new URL(window.location.href);
    url.searchParams.set("etape", cible);
    window.history.pushState(null, "", `${url.pathname}${url.search}`);
  }

  // Les fonctions du contexte passent par cette référence : le contexte reste stable, elles voient l'état courant.
  function demanderDepart(d: Depart) {
    ouvreurConfirmation.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDepart(d);
  }

  const actions = useRef({ afficher, occupeMaintenant, modifieMaintenant, effetMaintenant });
  useEffect(() => {
    actions.current = { afficher, occupeMaintenant, modifieMaintenant, effetMaintenant };
  });

  const registre = useMemo<Registre>(
    () => ({
      inscrire(id, cle, api) {
        formulaires.current.set(id, { vue: cle, api });
        return () => {
          formulaires.current.delete(id);
          setEtats((avant) => {
            if (!avant.has(id)) return avant;
            const apres = new Map(avant);
            apres.delete(id);
            return apres;
          });
        };
      },
      signaler(id, cle, { modifie, occupe, effet }) {
        setEtats((avant) => {
          const deja = avant.get(id);
          if (deja && deja.vue === cle && deja.modifie === modifie && deja.occupe === occupe && deja.effet === effet) return avant;
          if (!deja && !modifie && !occupe) return avant;
          const apres = new Map(avant);
          apres.set(id, { vue: cle, modifie, occupe, effet });
          return apres;
        });
      },
    }),
    [],
  );

  const navigation = useMemo<Navigation>(
    () => ({
      aller(cible) {
        const { afficher: montrer, occupeMaintenant: occupe, modifieMaintenant: modifie, effetMaintenant: effet } = actions.current;
        // Une action ou un enregistrement tourne : on reste sur l'étape jusqu'à sa réponse.
        if (occupe()) return;
        setListeOuverte(false);
        if (cible === vueCourante.current) return;
        if (modifie(vueCourante.current)) {
          vueAvantConfirmation.current = vueCourante.current;
          return demanderDepart({ vers: "etape", vue: cible, effet: effet([vueCourante.current]) });
        }
        montrer(cible);
      },
    }),
    [],
  );

  const etatsListe = [...etats.values()];
  const modifiees = ORDRE.filter((v) => etatsListe.some((e) => e.vue === v && e.modifie));
  // Étapes modifiées dont l'enregistrement a un effet réel (pas de « Enregistrer » dans leur pied)
  const aEffet = ORDRE.filter((v) => etatsListe.some((e) => e.vue === v && e.modifie && e.effet));
  const occupe = enregistrement !== null || etatsListe.some((e) => e.occupe);
  const modifiesCle = modifiees.join(" ");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const saisie = useMemo<SaisieEnCours>(() => ({ modifiees, occupe }), [modifiesCle, occupe]);

  // L'adresse dit toujours l'étape affichée : une entrée d'historique sans ?etape (ou avec une étape inconnue) la reçoit.
  useEffect(() => {
    chemin.current = window.location.pathname;
    const url = new URL(window.location.href);
    if (url.searchParams.get("etape") === initiale) return;
    url.searchParams.set("etape", initiale);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    // Au montage seulement : ensuite, c'est le shell qui écrit l'adresse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Retour et avancer du navigateur : l'étape de l'entrée d'historique, sans confirmation (une saisie non enregistrée
  // reste dans son formulaire, qui demeure monté). Pendant un enregistrement ou une action, l'adresse revient sur
  // l'étape affichée et rien ne change (pas de saut tardif vers l'ancienne cible).
  useEffect(() => {
    function surRetour() {
      if (window.location.pathname !== chemin.current) return;
      if (actions.current.occupeMaintenant()) {
        const url = new URL(window.location.href);
        url.searchParams.set("etape", vueCourante.current);
        window.history.pushState(null, "", `${url.pathname}${url.search}`);
        return;
      }
      const cible = lireVue(new URLSearchParams(window.location.search).get("etape")) ?? vueParDefaut.current;
      setListeOuverte(false);
      setDepart(null);
      if (cible === vueCourante.current) return;
      focusApres.current = true;
      setVue(cible);
    }
    window.addEventListener("popstate", surRetour);
    return () => window.removeEventListener("popstate", surRetour);
  }, []);

  useEffect(() => {
    if (!focusApres.current) return;
    focusApres.current = false;
    const section = sections.current.get(vue);
    if (!section) return;
    // Haut de l'étape hors de la vue (on a cliqué « Continuer » en bas d'une longue étape) : on y remonte.
    if (section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
    section.focus({ preventScroll: true });
  }, [vue]);

  // Une saisie non enregistrée : fermer l'onglet ou recharger fait demander le navigateur ; un lien interne (« Offres »,
  // barre latérale, groupe d'accès, formation…) est retenu et passe par la fenêtre de confirmation. Passent : nouvel
  // onglet ou fenêtre, touches de modification, autre site, téléchargement, liens d'étape et ancres de cette page.
  const pageModifiee = modifiees.length > 0;
  useEffect(() => {
    if (!pageModifiee) return;
    const avant = (e: BeforeUnloadEvent) => e.preventDefault();
    function surClic(e: globalThis.MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const lien = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(lien instanceof HTMLAnchorElement)) return;
      if ((lien.target && lien.target !== "_self") || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const ici = url.pathname === window.location.pathname;
      if (ici && (url.searchParams.has("etape") || url.search === window.location.search)) return;
      // Avant le routeur de Next (écouteur du document, phase de capture) : ni lui ni le navigateur ne partent.
      e.preventDefault();
      e.stopPropagation();
      if (actions.current.occupeMaintenant()) return;
      setListeOuverte(false);
      vueAvantConfirmation.current = vueCourante.current;
      demanderDepart({ vers: "page", adresse: `${url.pathname}${url.search}${url.hash}`, effet: actions.current.effetMaintenant(ORDRE) });
    }
    window.addEventListener("beforeunload", avant);
    document.addEventListener("click", surClic, true);
    return () => {
      window.removeEventListener("beforeunload", avant);
      document.removeEventListener("click", surClic, true);
    };
  }, [pageModifiee]);

  // Enregistre les étapes modifiées parmi `vues` ; rend null si tout est enregistré, sinon l'étape qui a refusé.
  async function enregistrer(vues: CleVue[]) {
    for (const v of ORDRE.filter((o) => vues.includes(o))) {
      for (const { api } of apis([v])) {
        if (!api.modifie) continue;
        try {
          if (!(await api.enregistrer())) return v;
        } catch (erreur) {
          console.error("[offres] enregistrement d'une étape", erreur);
          toast.error("L’enregistrement n’a pas abouti. Réessayez dans un instant.");
          return v;
        }
      }
    }
    return null;
  }

  function commencer(quoi: "continuer" | "enregistrer" | "fenetre") {
    enCours.current = true;
    setEnregistrement(quoi);
  }
  function finir() {
    enCours.current = false;
    setEnregistrement(null);
  }

  async function continuer(suivante: CleVue) {
    if (occupeMaintenant()) return;
    // L'enregistrement aurait un effet réel (formule créée dans Stripe) : il se confirme d'abord, effet nommé.
    const effet = effetMaintenant([vue]);
    if (effet) {
      vueAvantConfirmation.current = vue;
      return demanderDepart({ vers: "etape", vue: suivante, effet });
    }
    commencer("continuer");
    const refus = await enregistrer([vue]);
    finir();
    if (refus) return focaliserErreurBientot(() => sections.current.get(vue));
    setDepart(null);
    afficher(suivante);
  }

  // « Enregistrer » du pied (ou ⌘S / Ctrl+S) : l'étape affichée, sans la quitter. Jamais pour un formulaire à effet
  // réel, qui a son propre bouton.
  async function enregistrerEtape() {
    if (occupeMaintenant() || !modifieMaintenant(vue) || effetMaintenant([vue])) return;
    commencer("enregistrer");
    const refus = await enregistrer([vue]);
    finir();
    if (refus) focaliserErreurBientot(() => sections.current.get(vue));
  }
  const enregistrerRef = useRef(enregistrerEtape);
  useEffect(() => {
    enregistrerRef.current = enregistrerEtape;
  });

  // ⌘S / Ctrl+S enregistre l'étape affichée, champs compris (le navigateur n'enregistre pas la page)
  useShortcut(
    lectureSeule ? null : "mod+s",
    () => void enregistrerRef.current().catch((erreur: unknown) => console.error("[offres] enregistrement au clavier", erreur)),
    { description: "Enregistrer l’étape" },
  );

  // Étapes concernées par la fenêtre : l'étape quittée, ou toutes les étapes modifiées quand on quitte la page
  const concernees = (d: Depart) => (d.vers === "etape" ? [vue] : modifiees);

  async function enregistrerPuisPartir() {
    if (!depart || enCours.current) return;
    commencer("fenetre");
    const refus = await enregistrer(concernees(depart));
    finir();
    const cible = depart;
    setDepart(null);
    if (refus) {
      // La fenêtre se ferme sur l'étape refusée, le focus va à son premier champ en erreur.
      erreurApresFenetre.current = true;
      if (refus !== vue) afficher(refus);
      return;
    }
    if (cible.vers === "etape") afficher(cible.vue);
    else router.push(cible.adresse);
  }

  function abandonnerPuisPartir() {
    if (!depart || enCours.current) return;
    for (const { api } of apis(concernees(depart))) if (api.modifie) api.abandonner();
    const cible = depart;
    setDepart(null);
    if (cible.vers === "etape") afficher(cible.vue);
    else router.push(cible.adresse);
  }

  // Une fenêtre (liste des étapes, confirmation) qui se ferme sur un changement d'étape rend le focus à l'étape ; sur un
  // enregistrement refusé, au premier champ en erreur ; sinon, à ce qui l'avait ouverte (`ouvreur`).
  function focusFinal(vueAvant: RefObject<CleVue | null>, ouvreur: HTMLElement | null): HTMLElement | null {
    const avant = vueAvant.current;
    vueAvant.current = null;
    const section = sections.current.get(vueCourante.current) ?? null;
    if (erreurApresFenetre.current) {
      erreurApresFenetre.current = false;
      const erreur = premiereErreur(section);
      if (erreur) return erreur;
    }
    if (avant === null || avant === vueCourante.current || !section) return ouvreur?.isConnected ? ouvreur : section;
    return section;
  }

  const index = ETAPES.findIndex((e) => e.cle === vue);
  const infoCourante = etapes.find((e) => e.cle === vue);
  const vues: CleVue[] = [...etapes.map((e) => e.cle), ...suivis.map((s) => s.cle)];
  const titresDepart = depart ? concernees(depart).map((v) => guillemets(titreVue(v))) : [];
  const effetDepart = depart?.effet ?? null;
  const destinationDepart = depart?.vers === "etape" ? titreVue(depart.vue) : null;

  return (
    <ContexteRegistre.Provider value={registre}>
      <ContexteNavigation.Provider value={navigation}>
        <ContexteSaisie.Provider value={saisie}>
          {entete}
          <div className="grid gap-5 @min-[860px]:grid-cols-[228px_minmax(0,1fr)] @min-[860px]:items-start @min-[860px]:gap-8">
            {/* Téléphone et fenêtres étroites : une barre compacte qui ouvre la liste des étapes (feuille du bas) */}
            <Drawer
              open={listeOuverte}
              onOpenChange={(ouverte) => {
                if (ouverte) vueAvantListe.current = vue;
                setListeOuverte(ouverte);
              }}
            >
              <DrawerTrigger
                ref={boutonListe}
                render={<Button variant="outline" className="h-11 w-full justify-start gap-3 px-3 font-normal @min-[860px]:hidden" />}
                aria-label={`${infoCourante ? `Étape ${index + 1} sur ${ETAPES.length}${FINE}: ${infoCourante.titre}` : `Suivre${FINE}: ${titreVue(vue)}`}, ouvrir la liste des étapes`}
              >
                {infoCourante ? <NoeudEtape etat={infoCourante.etat} numero={index + 1} courant /> : <IconeSuivi cle={vue as CleSuivi} />}
                <span className="min-w-0 flex-1 truncate text-left text-ink-2">
                  {infoCourante ? (
                    <>
                      Étape <span className="donnee text-[0.8125rem] text-ink-2">{index + 1}</span> sur{" "}
                      <span className="donnee text-[0.8125rem] text-ink-2">{ETAPES.length}</span> ·{" "}
                      <span className="font-semibold text-ink">{infoCourante.titre}</span>
                    </>
                  ) : (
                    <>
                      Suivre · <span className="font-semibold text-ink">{titreVue(vue)}</span>
                    </>
                  )}
                </span>
                <ChevronDown className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              </DrawerTrigger>
              <DrawerContent finalFocus={() => focusFinal(vueAvantListe, boutonListe.current)} className="gap-0">
                <DrawerHeader>
                  <DrawerTitle className="titre-carte">Étapes de l’offre</DrawerTitle>
                  <DrawerDescription className="texte-meta text-ink-3">Vous pouvez vous arrêter à tout moment.</DrawerDescription>
                </DrawerHeader>
                <DrawerBody className="px-2 pb-[max(16px,env(safe-area-inset-bottom))]">
                  <Navigation etapes={etapes} suivis={suivis} vue={vue} />
                </DrawerBody>
                <DrawerCloseIcon />
              </DrawerContent>
            </Drawer>

            {/* Large : rail vertical, collant */}
            <div className="hidden @min-[860px]:sticky @min-[860px]:top-6 @min-[860px]:block">
              <Navigation etapes={etapes} suivis={suivis} vue={vue} />
            </div>

            <div className="min-w-0">
              {vues.map((cle) => {
                const panneau = panneaux[cle];
                const position = ETAPES.findIndex((e) => e.cle === cle);
                return (
                  <ContexteVue.Provider key={cle} value={cle}>
                    <section
                      ref={(element) => {
                        if (element) sections.current.set(cle, element);
                        else sections.current.delete(cle);
                      }}
                      id={`etape-${cle}`}
                      tabIndex={-1}
                      aria-labelledby={`etape-${cle}-titre`}
                      hidden={cle !== vue}
                      className="grid scroll-mt-[76px] gap-4 outline-none min-[880px]:scroll-mt-6"
                    >
                      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                        <div className="grid min-w-0 gap-1">
                          {/* Plus de surtitre « Étape N sur 6 » (2026-11-13) : la liste des étapes dit la position. Au
                              téléphone, la barre des étapes dit la position et le titre juste au-dessus : le titre reste
                              pour les lecteurs d'écran (il nomme la section) */}
                          <h2 id={`etape-${cle}-titre`} className="titre-section @max-[860px]:sr-only">
                            {titreVue(cle)}
                          </h2>
                          <div className="texte-meta max-w-texte text-pretty text-ink-3">{panneau.description}</div>
                        </div>
                        {panneau.action ? <div className="flex flex-wrap items-center gap-2">{panneau.action}</div> : null}
                      </div>
                      {panneau.contenu}
                      {position >= 0 ? (
                        <PiedEtape
                          precedente={ETAPES[position - 1]?.cle ?? null}
                          suivante={ETAPES[position + 1]?.cle ?? null}
                          modifie={modifiees.includes(cle)}
                          effet={aEffet.includes(cle)}
                          chargement={cle === vue && (enregistrement === "continuer" || enregistrement === "enregistrer") ? enregistrement : null}
                          occupe={occupe}
                          lectureSeule={lectureSeule}
                          secondaire={["a-corriger", ...(cle === "publication" ? ["a-faire"] : [])].includes(etapes.find((e) => e.cle === cle)?.etat ?? "")}
                          onPrecedent={(precedente) => navigation.aller(precedente)}
                          onContinuer={continuer}
                          onEnregistrer={() => void enregistrerEtape().catch((erreur: unknown) => console.error("[offres] enregistrement d'une étape", erreur))}
                        />
                      ) : null}
                    </section>
                  </ContexteVue.Provider>
                );
              })}
            </div>
          </div>

          <AlertDialog
            open={depart !== null}
            onOpenChange={(ouvert, details) => {
              if (ouvert) return;
              if (enCours.current) return details.cancel();
              setDepart(null);
            }}
          >
            <AlertDialogContent finalFocus={() => focusFinal(vueAvantConfirmation, ouvreurConfirmation.current)}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {effetDepart
                    ? effetDepart.titre
                    : depart?.vers === "page"
                      ? `Quitter la page sans enregistrer${FINE}?`
                      : `Quitter ${guillemets(titreVue(vue))} sans enregistrer${FINE}?`}
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  {effetDepart
                    ? `${effetDepart.phrase} Sinon, effacez la saisie${destinationDepart ? ` pour aller à ${guillemets(destinationDepart)}` : " avant de partir"}.`
                    : depart?.vers === "page"
                      ? `${titresDepart.length > 1 ? `Les modifications des étapes ${titresDepart.join(", ")}` : `Les modifications de l’étape ${titresDepart[0] ?? ""}`} ne sont pas enregistrées. Enregistrez-les avant de partir, ou abandonnez-les.`
                      : `Les modifications de cette étape ne sont pas enregistrées. Enregistrez-les avant d’aller à ${guillemets(destinationDepart ?? "")}, ou abandonnez-les.`}
                </AlertDialogDescription>
              </AlertDialogBody>
              <AlertDialogFooter>
                <AlertDialogClose render={<Button variant="ghost" />} disabled={enregistrement !== null}>
                  Rester
                </AlertDialogClose>
                <Button variant="outline" disabled={occupe} onClick={abandonnerPuisPartir}>
                  {effetDepart ? "Effacer la saisie" : "Abandonner"}
                </Button>
                <Button chargement={enregistrement === "fenetre"} disabled={occupe && enregistrement !== "fenetre"} onClick={enregistrerPuisPartir}>
                  {/* Formulaire à effet : le bouton nomme l'effet seul (le titre et la phrase disent où l'on va ensuite) */}
                  {effetDepart ? effetDepart.bouton : depart?.vers === "page" ? "Enregistrer et partir" : "Enregistrer"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </ContexteSaisie.Provider>
      </ContexteNavigation.Provider>
    </ContexteRegistre.Provider>
  );
}

// Bas d'une étape : « Précédent » à gauche ; à droite « Enregistrer » quand l'étape est modifiée (sauf formulaire à effet
// réel, qui a son propre bouton), puis « Continuer » (qui enregistre d'abord), ou « Terminer » à la dernière étape (retour
// à la liste des offres). Offre archivée : des liens secondaires seulement, rien n'est à enregistrer.
function PiedEtape({
  precedente,
  suivante,
  modifie,
  effet,
  chargement,
  occupe,
  lectureSeule,
  secondaire,
  onPrecedent,
  onContinuer,
  onEnregistrer,
}: {
  precedente: CleVue | null;
  suivante: CleVue | null;
  modifie: boolean;
  effet: boolean;
  chargement: "continuer" | "enregistrer" | null;
  occupe: boolean;
  lectureSeule: boolean;
  // L'étape a encore quelque chose à régler : « Continuer » passe au second plan
  secondaire: boolean;
  onPrecedent: (vue: CleVue) => void;
  onContinuer: (vue: CleVue) => void;
  onEnregistrer: () => void;
}) {
  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-4">
      {precedente ? (
        <Button variant="ghost" disabled={occupe} onClick={() => onPrecedent(precedente)}>
          <ArrowLeft strokeWidth={1.75} aria-hidden="true" />
          Précédent
          <span className="sr-only">{`${FINE}: ${titreVue(precedente)}`}</span>
        </Button>
      ) : (
        <span />
      )}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        {modifie && !effet && !lectureSeule ? (
          <AvecRaccourci libelle="Enregistrer l’étape" touches="mod+s">
            <Button variant="outline" chargement={chargement === "enregistrer"} disabled={occupe && chargement !== "enregistrer"} onClick={onEnregistrer}>
              Enregistrer
            </Button>
          </AvecRaccourci>
        ) : null}
        {suivante ? (
          <Button
            variant={lectureSeule || secondaire ? "outline" : "default"}
            chargement={chargement === "continuer"}
            disabled={occupe && chargement !== "continuer"}
            onClick={() => onContinuer(suivante)}
          >
            {lectureSeule ? "Étape suivante" : "Continuer"}
            <span className="sr-only">{`${FINE}: ${titreVue(suivante)}`}</span>
            {chargement === "continuer" ? null : <ArrowRight strokeWidth={1.75} aria-hidden="true" />}
          </Button>
        ) : (
          <Link
            href="/admin/offres"
            aria-disabled={occupe || undefined}
            onClick={(e) => {
              // Une action tourne encore (publication) : sa réponse s'affiche ici avant de partir.
              if (occupe) e.preventDefault();
            }}
            className={buttonVariants({ variant: lectureSeule || secondaire ? "outline" : "default" })}
          >
            {lectureSeule ? "Retour aux offres" : "Terminer"}
            {lectureSeule ? null : <Check strokeWidth={1.75} aria-hidden="true" />}
          </Link>
        )}
      </div>
    </div>
  );
}

// Rail des étapes (ordinateur) et liste de la feuille (téléphone) : étapes numérotées avec leur état, puis « Suivre ».
// Pendant une action ou un enregistrement, les liens restent lisibles mais inactifs (aria-disabled, sauf l'étape affichée).
function Navigation({ etapes, suivis, vue }: { etapes: InfoEtape[]; suivis: InfoSuivi[]; vue: CleVue }) {
  const navigation = useContext(ContexteNavigation);
  const { occupe } = useContext(ContexteSaisie);
  const idSuivre = useId();
  const lien =
    "group anneau-dedans relative flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 text-ink-2 transition-colors duration-150 ease-fil hover:bg-hover hover:text-ink active:bg-hover active:duration-0 aria-[current]:bg-accent-soft aria-[current]:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent";
  return (
    <nav aria-label="Étapes de l’offre" className="grid gap-4">
      <ol className="grid gap-0.5">
        {etapes.map((etape, i) => {
          const courant = etape.cle === vue;
          return (
            <li key={etape.cle}>
              <a
                href={`?etape=${etape.cle}`}
                aria-current={courant ? "step" : undefined}
                aria-disabled={occupe && !courant ? true : undefined}
                className={lien}
                onClick={(e) => suivreLien(e, navigation, etape.cle)}
              >
                <NoeudEtape etat={etape.etat} numero={i + 1} courant={courant} />
                <span className="grid min-w-0 flex-1 gap-px">
                  <span className="truncate text-[0.90625rem] leading-snug font-medium group-aria-[current]:font-semibold">
                    <span className="sr-only">{`Étape ${i + 1}${FINE}: `}</span>
                    {etape.titre}
                  </span>
                  <span className={cn("truncate text-xs leading-snug", etape.etat === "a-corriger" ? "text-warn-text" : "text-ink-3")}>
                    {/* Faite : la coche le dit déjà (le mot reste pour les lecteurs d'écran), le résumé a la place */}
                    {etape.etat === "lecture" ? (
                      etape.resume
                    ) : etape.etat === "faite" ? (
                      <>
                        <span className="sr-only">{`${LIBELLE_ETAT.faite} · `}</span>
                        {etape.resume}
                      </>
                    ) : (
                      `${LIBELLE_ETAT[etape.etat]} · ${etape.resume}`
                    )}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      <div className="grid gap-1">
        <p id={idSuivre} className="surtitre px-2.5">
          Suivre
        </p>
        <ul aria-labelledby={idSuivre} className="grid gap-0.5">
          {suivis.map((suivi) => (
            <li key={suivi.cle}>
              <a
                href={`?etape=${suivi.cle}`}
                aria-current={suivi.cle === vue ? "true" : undefined}
                aria-disabled={occupe && suivi.cle !== vue ? true : undefined}
                className={lien}
                onClick={(e) => suivreLien(e, navigation, suivi.cle)}
              >
                <IconeSuivi cle={suivi.cle} />
                <span className="min-w-0 flex-1 truncate text-[0.90625rem] font-medium group-aria-[current]:font-semibold">{suivi.titre}</span>
                <span className="text-xs font-medium text-ink-3 tabular-nums">
                  <span className="sr-only">, </span>
                  {formaterNombre(suivi.compte)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

// Nœud d'une étape (carré arrondi de 24 px, comme les nœuds du programme) : coche si elle est faite, son numéro si elle
// est à faire, « ! » si elle est à corriger, son numéro en pointillés si elle est facultative et vide (rien n'y manque).
// L'étape affichée passe en jaune cerclé d'encre ; son état reste dit par l'icône et par le mot sous le titre.
export function NoeudEtape({ etat, numero, courant = false }: { etat: EtatEtape; numero: number; courant?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-6 flex-none place-items-center rounded-[7px] border-[1.5px] text-xs leading-none font-semibold tabular-nums",
        etat === "faite" && "border-primary bg-primary text-primary-foreground",
        etat === "a-faire" && "border-control-line bg-surface text-ink-2",
        etat === "a-corriger" && "border-warn bg-warn/15 text-warn-text",
        etat === "facultative" && "border-dashed border-control-line bg-transparent text-ink-3",
        etat === "lecture" && "border-line bg-surface-2 text-ink-3",
        courant && "border-2 border-marque-trait bg-surface text-ink shadow-[0_0_0_3px_var(--focus-ring)]",
      )}
    >
      {etat === "faite" ? <Check className="size-3.5" strokeWidth={2.5} /> : etat === "a-corriger" ? "!" : numero}
    </span>
  );
}

function IconeSuivi({ cle }: { cle: CleSuivi }) {
  const Icone = cle === "contenu" ? LibraryBig : Users;
  return (
    <span aria-hidden="true" className="grid size-6 flex-none place-items-center text-ink-3 group-aria-[current]:text-ink">
      <Icone className="size-[17px]" strokeWidth={1.75} />
    </span>
  );
}
