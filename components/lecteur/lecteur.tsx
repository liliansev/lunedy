"use client";

import { BookmarkPlus, CircleHelp, Maximize, Minimize, Pause, RefreshCw, RotateCcw, RotateCw, TriangleAlert, Volume2, VolumeX } from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LienContact, SiContact } from "@/components/contact";
import { POSTER_BAS, POSTER_DROITE, POSTER_GAUCHE } from "@/components/lecon/gabarit";
import { sceneClasses, SceneBoutonLecture, SceneTitre } from "@/components/scene";
import { annonceDeFin, dejaCelebre, FinLecture, noterCelebration, type Celebration, type SuiteLecon } from "@/components/lecteur/fin-lecture";
import { AideRaccourcis, MenuVitesse, NoteMarquePage, vitesseLisible, type Raccourci } from "@/components/lecteur/menus-lecteur";
import { Timeline, type Repere } from "@/components/lecteur/timeline";
import { signalerIncident } from "@/components/lecteur/incident-video";
import { useSourceHls } from "@/components/lecteur/use-source-hls";
import { Button } from "@/components/ui/button";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { moment } from "@/lib/temps";
import { indexChapitre } from "@/lib/lecon-bornes";
import type { Chapitre } from "@/lib/validations/chapitres";
import { FINE, INSECABLE } from "@/lib/typographie";

type Etat = "avant" | "chargement" | "lecture" | "pause" | "fin" | "erreur";

export type { Celebration, Repere, SuiteLecon };

// Ce que la leçon branche sur le bouton marque-page. `poser` pose un repère à cet instant et rend l'instant du repère
// sur lequel écrire (celui qu'il vient de poser, ou un repère sans note déjà là), null s'il n'y a rien à écrire (une
// note existe déjà à ce moment). `ecrire` y enregistre une note et rend le message d'un refus, sinon null.
export type MarquePage = {
  poser: (secondes: number) => number | null;
  ecrire: (secondes: number, texte: string) => Promise<string | null>;
};

const VITESSES = [1, 1.25, 1.5, 2, 0.75] as const;
const CLE_VITESSE = "lecteur:vitesse";
// Volume retenu d'une leçon à l'autre (0 à 1) ; le son coupé, lui, ne l'est pas.
const CLE_VOLUME = "lecteur:volume";
// Sous ce délai, une attente ne montre pas d'anneau.
const RETARD_ANNEAU = 300;
// Plein écran : les commandes s'effacent après 2,5 s sans mouvement pendant la lecture.
const RETARD_COMMANDES = 2500;
const TOUCHES_FRISE = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

function lireVitesse() {
  try {
    const v = Number(localStorage.getItem(CLE_VITESSE));
    return (VITESSES as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}
function lireVolume() {
  try {
    const brut = localStorage.getItem(CLE_VOLUME);
    const v = brut === null ? 1 : Number(brut);
    return Number.isFinite(v) && v > 0 && v <= 1 ? v : 1;
  } catch {
    return 1;
  }
}
function ecrireVolume(v: number) {
  try {
    localStorage.setItem(CLE_VOLUME, String(v));
  } catch {
    // Stockage indisponible : le volume n'est pas retenu.
  }
}
function ecrireVitesse(v: number) {
  try {
    localStorage.setItem(CLE_VITESSE, String(v));
  } catch {
    // Stockage indisponible (navigation privée stricte) : la vitesse n'est pas retenue.
  }
}

// API plein écran préfixées (Safari sur iPad et iPhone).
type DocumentWebkit = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type ElementWebkit = HTMLElement & { webkitRequestFullscreen?: () => void };
type VideoWebkit = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

// Bouton des commandes sur la scène : 40 px aux coins de 12 px, blanc, survol blanc à 8 %, enfoncé plein, 44 px au
// doigt.
const BOUTON =
  "size-10 rounded-controle text-on-canvas hover:bg-on-canvas/8 dark:hover:bg-on-canvas/13 hover:text-on-canvas active:bg-on-canvas/8 dark:active:bg-on-canvas/13 active:text-on-canvas aria-pressed:border-transparent aria-pressed:bg-on-canvas aria-pressed:text-canvas aria-pressed:hover:bg-on-canvas aria-pressed:hover:text-canvas pointer-coarse:size-11 [&_svg:not([class*='size-'])]:size-5";

// Lecteur vidéo maison : écran 16:9 sur la scène tramée, titre poster, bouton de lecture jaune, frise à chapitres et
// marque-pages, commandes sous l'image, sur la même scène. La reprise est muette : la vidéo part de `depart`, la frise
// et le compteur le montrent, sans pastille ni « Revoir depuis le début » ; la place dans la formation se lit dans le
// programme, pas sur l'image. `className` : coins et ombre du cadre (bande de la leçon, aperçu de l'admin), retirés en
// plein écran. États dessinés : avant lecture, chargement, lecture, pause, fin (FinLecture : leçon suivante et compte à
// rebours si `enchainement`, ou célébration de fin de module, montrée une fois), erreur. La page de leçon cache le
// titre poster sur une petite scène par `classeTitre` et écrit le titre sous le lecteur. Un seul bouton de lecture à la
// fois (2026-12-10, « 2 boutons lecture ») : le gros bouton jaune avant la lecture et en pause, le bouton Pause de la
// rangée seulement pendant la lecture. Clavier quand le focus est dans le lecteur (jamais sur toute la page) : Espace
// ou K lecture, J / L 10 s, ← → 5 s, M son, F plein écran, B marque-page (et sa note, NoteMarquePage), < > vitesse, ?
// l'aide qui les liste (bouton des commandes, pointeur fin seulement). La vitesse se choisit dans un menu. Erreur : un
// voile presque opaque, l'image figée ne brouille pas le message. Ne sauvegarde rien : la leçon (LecteurVideo) branche
// la reprise, la fin à 90 % et les notes sur `refVideo`.
export function Lecteur({
  leconId,
  titre,
  classeTitre,
  dureeSecondes,
  depart = 0,
  dejaVue = false,
  chapitres = [],
  marques = [],
  marquePage,
  suivante,
  programme,
  enchainement = false,
  celebration = null,
  refVideo,
  lancer = false,
  vignette = null,
  className,
}: {
  leconId: string;
  titre: string;
  // Classes du titre poster : la page de leçon le cache sur une petite scène, où son titre s'affiche sous le lecteur.
  classeTitre?: string;
  dureeSecondes: number | null;
  depart?: number;
  dejaVue?: boolean;
  chapitres?: readonly Chapitre[];
  marques?: readonly Repere[];
  marquePage?: MarquePage;
  suivante?: SuiteLecon | null;
  programme?: string;
  enchainement?: boolean;
  celebration?: Celebration | null;
  refVideo?: Ref<HTMLVideoElement | null>;
  lancer?: boolean;
  // Adresse de l'image d'avant lecture (vignette de la vidéo chez Vimeo). Chargée, elle remplace la trame nue sous le
  // titre poster ; absente ou en erreur, l'affiche reste celle de la scène.
  vignette?: string | null;
  className?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  // La leçon branche sa sauvegarde de position sur la même vidéo.
  useImperativeHandle(refVideo, () => video.current as HTMLVideoElement, []);
  const section = useRef<HTMLElement>(null);
  const boutonLecture = useRef<HTMLButtonElement>(null);
  const boutonImage = useRef<HTMLButtonElement>(null);
  // Pause demandée depuis le bouton de la rangée, qui disparaît : le focus revient au bouton jaune.
  const focusPause = useRef(false);
  const lienSuite = useRef<HTMLAnchorElement>(null);
  const boutonRevoir = useRef<HTMLButtonElement>(null);
  const position = useRef(depart);
  const dejaLancee = useRef(false);

  const [etat, setEtat] = useState<Etat>("avant");
  const [demarree, setDemarree] = useState(false);
  const [attente, setAttente] = useState(false);
  const [anneau, setAnneau] = useState(false);
  const [secondes, setSecondes] = useState(Math.floor(depart));
  const [glisseA, setGlisseA] = useState<number | null>(null);
  const [duree, setDuree] = useState(dureeSecondes ?? 0);
  const [vitesse, setVitesse] = useState(1);
  const [muet, setMuet] = useState(false);
  const [volume, setVolume] = useState(1);
  const [pleinEcran, setPleinEcran] = useState(false);
  const [commandes, setCommandes] = useState(true);
  const [tentative, setTentative] = useState(0);
  const [saut, setSaut] = useState<{ sens: -1 | 1; cle: number } | null>(null);
  const [annonce, setAnnonce] = useState("");
  // Menu de vitesse ou aide ouverts : en plein écran, les commandes ne s'effacent pas sous eux.
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [aide, setAide] = useState(false);
  // Note de marque-page ouverte : l'instant du repère, et si la vidéo jouait (elle reprend à la fermeture).
  const [note, setNote] = useState<{ secondes: number; reprendre: boolean } | null>(null);
  // Célébration retenue quand la vidéo s'est achevée (une fois par module ou formation, mémoire de l'appareil).
  const [celebrer, setCelebrer] = useState<Celebration | null>(null);
  const [vignettePrete, setVignettePrete] = useState(false);
  const [vignetteAbsente, setVignetteAbsente] = useState(false);

  // Fin de la vidéo : ce que l'écran de fin va montrer est fixé ici, et annoncé.
  const terminer = useEffectEvent(() => {
    const montrer = celebration && !dejaCelebre(celebration.cle) ? celebration : null;
    if (montrer) noterCelebration(montrer.cle);
    setCelebrer(montrer);
    setAnnonce(annonceDeFin(suivante ?? null, enchainement && !montrer, montrer, dejaVue));
  });

  useSourceHls({
    video,
    source: `/api/video/${leconId}/master.m3u8`,
    position: () => position.current,
    tentative,
    surErreur: () => setEtat("erreur"),
    surIncident: (incident) => signalerIncident(leconId, incident),
    // Lecture relancée par le lecteur et refusée par le navigateur : le bouton revient, comme dans `lire`.
    surRefus: () => setEtat((avant) => (avant === "chargement" ? (dejaLancee.current ? "pause" : "avant") : avant)),
  });

  // Événements de la vidéo : identiques sur le HLS natif et hls.js.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const surDuree = () => {
      if (el.duration && Number.isFinite(el.duration)) setDuree(el.duration);
    };
    const surTemps = () => {
      position.current = el.currentTime;
      setSecondes(Math.floor(el.currentTime));
    };
    const surCherche = () => {
      surTemps();
      if (!el.ended) setEtat((e) => (e === "fin" ? "pause" : e));
    };
    // Lecture demandée (bouton du lecteur, timecode d'une note ou d'un commentaire) : chargement jusqu'aux images.
    const surDemande = () => setEtat((e) => (e === "lecture" || e === "erreur" ? e : "chargement"));
    const surLecture = () => {
      dejaLancee.current = true;
      setEtat("lecture");
      setDemarree(true);
      setAttente(false);
    };
    const surPause = () => {
      if (!el.ended) setEtat((e) => (e === "erreur" ? e : dejaLancee.current ? "pause" : "avant"));
      setAttente(false);
    };
    const surFin = () => {
      terminer();
      setEtat("fin");
      setAttente(false);
    };
    const surAttente = () => setAttente(true);
    const surVitesse = () => setVitesse(el.playbackRate);
    const surVolume = () => {
      setMuet(el.muted || el.volume === 0);
      setVolume(el.volume);
    };
    const ecoutes: [string, () => void][] = [
      ["loadedmetadata", surDuree],
      ["durationchange", surDuree],
      ["timeupdate", surTemps],
      ["seeked", surCherche],
      ["play", surDemande],
      ["playing", surLecture],
      ["pause", surPause],
      ["ended", surFin],
      ["waiting", surAttente],
      ["ratechange", surVitesse],
      ["volumechange", surVolume],
    ];
    for (const [nom, f] of ecoutes) el.addEventListener(nom, f);
    // Retour sur une page gardée par Next (Activity) : la vidéo a été mise en pause pendant que les écouteurs étaient
    // retirés ; les commandes reprennent l'état réel de la vidéo, sans anneau de chargement figé (R-ELE-A).
    if (el.paused && !el.ended) surPause();
    // Vitesse retenue d'une leçon à l'autre ; le chargement d'une source remet playbackRate à defaultPlaybackRate.
    const v = lireVitesse();
    el.defaultPlaybackRate = v;
    el.playbackRate = v;
    el.volume = lireVolume();
    return () => {
      for (const [nom, f] of ecoutes) el.removeEventListener(nom, f);
    };
  }, [video]);

  // Plein écran du lecteur (pas de la vidéo seule, qui perdrait les commandes maison).
  useEffect(() => {
    const doc = document as DocumentWebkit;
    const suivre = () => {
      const dedans = (doc.fullscreenElement ?? doc.webkitFullscreenElement) === section.current;
      setPleinEcran(dedans);
    };
    document.addEventListener("fullscreenchange", suivre);
    document.addEventListener("webkitfullscreenchange", suivre);
    return () => {
      document.removeEventListener("fullscreenchange", suivre);
      document.removeEventListener("webkitfullscreenchange", suivre);
    };
  }, []);

  // L'anneau n'apparaît qu'après 300 ms d'attente.
  const enAttente = etat === "chargement" || (attente && etat === "lecture");
  useEffect(() => {
    if (!enAttente) return;
    const minuterie = setTimeout(() => setAnneau(true), RETARD_ANNEAU);
    return () => {
      clearTimeout(minuterie);
      setAnneau(false);
    };
  }, [enAttente]);

  // Aperçu de l'admin : la lecture part dès que la vidéo est prête. Le clic qui monte l'aperçu la demande déjà dans son
  // geste (`monterEtLire`) ; ceci n'est qu'un second essai, sans effet si la vidéo est déjà lancée.
  useEffect(() => {
    const el = video.current;
    if (!lancer || !el) return;
    const partir = () => el.play().catch(console.error);
    if (el.readyState >= 1) partir();
    else el.addEventListener("loadedmetadata", partir, { once: true });
    return () => el.removeEventListener("loadedmetadata", partir);
  }, [lancer, video]);

  // Un seul bouton de lecture à la fois : le focus clavier passe du bouton jaune au bouton Pause de la rangée à la
  // lecture, revient au bouton jaune à la pause, puis va sur la suite à la fin.
  useEffect(() => {
    const actif = document.activeElement;
    if (etat === "lecture" && actif instanceof HTMLElement && actif.dataset.lectureImage !== undefined) boutonLecture.current?.focus();
    if (etat === "pause" && focusPause.current) boutonImage.current?.focus({ preventScroll: true });
    focusPause.current = false;
    if (etat === "fin" && section.current?.contains(actif)) (lienSuite.current ?? boutonRevoir.current)?.focus();
  }, [etat]);

  // Plein écran : les commandes s'effacent pendant la lecture et reviennent au mouvement.
  const reveiller = useCallback(() => setCommandes(true), []);
  useEffect(() => {
    if (!pleinEcran || etat !== "lecture" || !commandes || glisseA !== null || menuOuvert || aide || note) return;
    const minuterie = setTimeout(() => {
      // Pas pendant qu'on navigue au clavier dans les commandes.
      // eslint-disable-next-line no-restricted-syntax -- sélecteur CSS, pas un texte d'interface
      if (section.current?.querySelector("[data-commandes] :focus-visible")) return;
      setCommandes(false);
    }, RETARD_COMMANDES);
    return () => clearTimeout(minuterie);
  }, [pleinEcran, etat, commandes, glisseA, menuOuvert, aide, note]);
  const commandesVisibles = commandes || !pleinEcran || etat !== "lecture";

  function lire() {
    const el = video.current;
    if (!el) return;
    if (etat === "fin" || el.ended) el.currentTime = 0;
    el.play().catch((e: unknown) => {
      // Lecture refusée par le navigateur ou interrompue par une pause : l'événement pause remet l'état.
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(e);
      setEtat((avant) => (avant === "chargement" ? (dejaLancee.current ? "pause" : "avant") : avant));
    });
  }

  function basculer() {
    const el = video.current;
    if (!el || etat === "erreur") return;
    if (el.paused || el.ended) lire();
    else el.pause();
  }

  function aller(t: number) {
    const el = video.current;
    if (!el) return;
    const d = el.duration && Number.isFinite(el.duration) ? el.duration : duree;
    const cible = Math.min(d || t, Math.max(0, t));
    el.currentTime = cible;
    position.current = cible;
    setSecondes(Math.floor(cible));
    if (etat === "fin" && cible < d - 0.5) setEtat("pause");
  }

  function decaler(delta: number) {
    const el = video.current;
    if (el) aller(el.currentTime + delta);
  }

  function poserVitesse(v: number) {
    const el = video.current;
    if (!el) return;
    el.defaultPlaybackRate = v;
    el.playbackRate = v;
    ecrireVitesse(v);
  }

  // Touches < et > : la vitesse voisine, de 0,75× à 2× (sans boucler).
  function changerVitesse(sens: 1 | -1) {
    const el = video.current;
    if (!el) return;
    const ordre = [...VITESSES].toSorted((a, b) => a - b);
    const i = Math.max(0, ordre.indexOf(el.playbackRate as (typeof VITESSES)[number]));
    poserVitesse(ordre[Math.min(ordre.length - 1, Math.max(0, i + sens))]!);
  }

  function basculerSon() {
    const el = video.current;
    if (!el) return;
    // Remettre le son d'un curseur descendu à zéro le remonte à mi-course, sinon rien ne s'entendrait.
    if (el.muted || el.volume === 0) {
      el.muted = false;
      if (el.volume === 0) poserVolume(0.5);
    } else el.muted = true;
  }

  // Volume de 0 à 1 ; le monter remet le son s'il était coupé. Retenu pour les leçons suivantes (sauf zéro : la
  // prochaine vidéo ne doit pas partir muette sans que l'élève comprenne pourquoi).
  function poserVolume(v: number) {
    const el = video.current;
    if (!el) return;
    const borne = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    el.volume = borne;
    if (borne > 0 && el.muted) el.muted = false;
    if (borne > 0) ecrireVolume(borne);
  }

  function changerVolume(sens: -1 | 1) {
    const el = video.current;
    if (!el) return;
    const depuis = el.muted ? 0 : el.volume;
    poserVolume(depuis + sens * 0.1);
    setAnnonce(`Volume${FINE}: ${Math.round(Math.min(1, Math.max(0, depuis + sens * 0.1)) * 100)}${INSECABLE}%`);
  }

  function basculerPleinEcran() {
    const doc = document as DocumentWebkit;
    const s = section.current as ElementWebkit | null;
    const v = video.current as VideoWebkit | null;
    if (doc.fullscreenElement ?? doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(console.error);
      else doc.webkitExitFullscreen?.();
      return;
    }
    if (s?.requestFullscreen) s.requestFullscreen().catch(console.error);
    else if (s?.webkitRequestFullscreen) s.webkitRequestFullscreen();
    // iPhone : seul le lecteur natif d'iOS passe en plein écran.
    else v?.webkitEnterFullscreen?.();
  }

  // Pose le marque-page et ouvre sa note ; la vidéo se met en pause pendant la saisie.
  function marquer() {
    const el = video.current;
    if (!el || !marquePage || note) return;
    const secondes = marquePage.poser(Math.round(el.currentTime));
    if (secondes === null) return;
    const jouait = !el.paused && !el.ended;
    if (jouait) el.pause();
    setNote({ secondes, reprendre: jouait });
  }

  // Fermeture de la note : la lecture reprend si elle jouait, sauf après un clic ailleurs (`reprendre` faux).
  function fermerNote(reprendre: boolean) {
    if (note?.reprendre && reprendre) lire();
    setNote(null);
  }

  async function ecrireNote(texte: string) {
    if (!note || !marquePage) return null;
    const refus = await marquePage.ecrire(note.secondes, texte);
    if (!refus) setAnnonce(`Note ajoutée à ${moment(note.secondes)}`);
    return refus;
  }

  function reessayer() {
    setEtat(demarree ? "pause" : "avant");
    setTentative((n) => n + 1);
  }

  // Clic sur l'image : lecture ou pause. Au doigt, un double appui recule ou avance de 10 s selon le côté.
  const appui = useRef<{ t: number; minuterie: ReturnType<typeof setTimeout> } | null>(null);
  const toucher = useRef(false);
  function surClicImage(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a") || etat === "fin" || etat === "erreur") return;
    if (!toucher.current) return basculer();
    const r = e.currentTarget.getBoundingClientRect();
    const sens = e.clientX - r.left < r.width / 2 ? -1 : 1;
    const maintenant = performance.now();
    if (appui.current && maintenant - appui.current.t < 300) {
      clearTimeout(appui.current.minuterie);
      appui.current = null;
      decaler(sens * 10);
      setSaut({ sens, cle: maintenant });
      return;
    }
    appui.current = {
      t: maintenant,
      minuterie: setTimeout(() => {
        appui.current = null;
        basculer();
      }, 300),
    };
  }
  useEffect(() => {
    if (!saut) return;
    const minuterie = setTimeout(() => setSaut(null), 600);
    return () => clearTimeout(minuterie);
  }, [saut]);

  function surTouche(e: KeyboardEvent<HTMLElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    reveiller();
    const cible = e.target as HTMLElement;
    // La poignée de la frise est un <input type="range"> : ses touches de déplacement sont à elle, les autres au lecteur.
    const champ = cible.closest("input:not([type=range]), textarea, select, [contenteditable='true']");
    const surFrise = cible.closest("input[type=range]") !== null && TOUCHES_FRISE.has(e.key);
    // Les touches d'un menu ou de l'aide (flèches, lettres) leur appartiennent, même portées par React jusqu'ici.
    if (champ || surFrise || e.defaultPrevented || cible.closest("[role=menu], [role=dialog]")) return;
    const activable = cible.closest("button, a");
    const actions: Record<string, () => void> = {
      k: basculer,
      j: () => decaler(-10),
      l: () => decaler(10),
      ArrowLeft: () => decaler(-5),
      ArrowRight: () => decaler(5),
      m: basculerSon,
      ArrowUp: () => changerVolume(1),
      ArrowDown: () => changerVolume(-1),
      f: basculerPleinEcran,
      "<": () => changerVitesse(-1),
      ">": () => changerVitesse(1),
      "?": () => setAide(true),
    };
    if (marquePage) actions.b = marquer;
    // Espace active le bouton ou le lien qui a le focus : on ne la détourne que hors d'eux.
    if (e.key === " " && !activable) actions[" "] = basculer;
    const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key] ?? actions[e.key];
    if (!action || etat === "erreur") return;
    e.preventDefault();
    action();
  }

  const affiche = glisseA !== null ? Math.floor(glisseA) : secondes;
  const chapitre = chapitres[indexChapitre(chapitres, affiche)];
  const avant = etat === "avant";
  // L'image d'avant lecture est à l'écran : titre, pastille et bouton passent en clair sur son voile sombre.
  const surVignette = avant && vignettePrete && !vignetteAbsente;
  const imageAJouer = etat === "avant" || etat === "pause";
  const enLecture = etat === "lecture" || etat === "chargement";
  // Liste de l'aide « ? », dans l'ordre des commandes.
  const raccourcis: Raccourci[] = [
    { touches: ["Espace", "K"], action: "Lire ou mettre en pause" },
    { touches: ["J", "L"], action: `Reculer ou avancer de 10${INSECABLE}s` },
    { touches: ["←", "→"], action: `Reculer ou avancer de 5${INSECABLE}s` },
    ...(marquePage ? [{ touches: ["B"], action: "Ajouter un marque-page" }] : []),
    { touches: ["<", ">"], action: "Ralentir ou accélérer" },
    { touches: ["M"], action: "Couper ou remettre le son" },
    { touches: ["↑", "↓"], action: "Monter ou baisser le son" },
    { touches: ["F"], action: "Plein écran" },
    { touches: ["?"], action: "Cette aide" },
  ];

  return (
    <section
      ref={section}
      aria-label={`Lecteur vidéo${FINE}: ${titre}`}
      data-etat={etat}
      data-plein-ecran={pleinEcran || undefined}
      onKeyDown={surTouche}
      onPointerMove={reveiller}
      onPointerDown={(e) => {
        toucher.current = e.pointerType === "touch";
        reveiller();
      }}
      className={cn(
        "@container/lecteur relative flex flex-col bg-canvas text-on-canvas anneau-canevas",
        className,
        pleinEcran && "h-dvh justify-center rounded-none shadow-none",
        !commandesVisibles && "cursor-none",
      )}
    >
      {/* Une seule scène sous l'image et les commandes, comme sur la planche : la trame continue sous la frise. */}
      <div className={cn(sceneClasses({ trame: 18, coins: "aucun" }), "flex w-full flex-col", pleinEcran && "min-h-0 flex-1")}>
        <div className={cn("relative w-full", pleinEcran ? "min-h-0 flex-1" : "aspect-video", surVignette && "dark")} onClick={surClicImage}>
          <video
            ref={video}
            data-lecteur
            playsInline
            preload="metadata"
            aria-label={`Vidéo${FINE}: ${titre}`}
            className={cn(
              "absolute inset-0 size-full bg-transparent object-contain transition-opacity duration-300",
              demarree && etat !== "fin" ? "opacity-100" : "opacity-0",
            )}
          />

          {/* Avant la lecture : la vignette de la vidéo sous un voile sombre, à la place de la trame nue. Une image déjà
              chargée avant l'hydratation ne déclenche pas onLoad : la référence la lit. */}
          {vignette && !vignetteAbsente ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- image distante de Vimeo, servie par redirection */}
              <img
                src={vignette}
                alt=""
                aria-hidden="true"
                decoding="async"
                ref={(image) => {
                  if (image?.complete && image.naturalWidth > 0) setVignettePrete(true);
                }}
                onLoad={() => setVignettePrete(true)}
                onError={() => setVignetteAbsente(true)}
                className={cn(
                  "pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-300",
                  surVignette ? "opacity-100" : "opacity-0",
                )}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 bg-linear-to-t from-black/80 via-black/35 to-black/25 transition-opacity duration-300",
                  surVignette ? "opacity-100" : "opacity-0",
                )}
              />
            </>
          ) : null}

          {/* Pause : voile bas qui pose le bouton sur l'image. Toujours sombre (2026-11-13) : le fond de la scène, crème en
              thème clair, posait un voile laiteux sur l'image. */}
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-voile-fenetre transition-opacity duration-300",
              etat === "pause" && demarree ? "opacity-100" : "opacity-0",
            )}
          />

          <div
            className={cn(
              "pointer-events-none absolute right-[clamp(96px,22%,200px)] grid gap-2.5 transition-opacity duration-300",
              POSTER_BAS,
              POSTER_GAUCHE,
              // Plein écran : les commandes passent sur l'image, le titre et le bouton se posent au-dessus d'elles.
              pleinEcran && "bottom-32",
              avant ? "opacity-100" : "opacity-0",
            )}
            aria-hidden={!avant || undefined}
          >
            <SceneTitre className={classeTitre}>{titre}</SceneTitre>
          </div>

          <SceneBoutonLecture
            ref={boutonImage}
            data-lecture-image=""
            aria-label={avant ? "Lire la vidéo" : "Reprendre la lecture"}
            tabIndex={imageAJouer ? 0 : -1}
            aria-hidden={!imageAJouer || undefined}
            onClick={lire}
            className={cn(
              "absolute duration-250",
              POSTER_DROITE,
              POSTER_BAS,
              pleinEcran && "bottom-32",
              !imageAJouer && "pointer-events-none scale-90 opacity-0",
            )}
          />

          {anneau ? (
            <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
              <Spinner className="size-10 border-3 text-canvas-accent" />
            </span>
          ) : null}

          {saut ? (
            <span
              key={saut.cle}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-1/2 grid size-16 -translate-y-1/2 animate-entree place-items-center rounded-full bg-canvas/75 tabular-nums text-sm font-medium text-on-canvas",
                saut.sens < 0 ? "left-[12%]" : "right-[12%]",
              )}
            >
              {saut.sens < 0 ? `−10${INSECABLE}s` : `+10${INSECABLE}s`}
            </span>
          ) : null}

          {etat === "fin" ? (
            <FinLecture
              suivante={suivante ?? null}
              programme={programme}
              enchainement={enchainement}
              terminee={dejaVue}
              celebration={celebrer}
              onRevoir={lire}
              refPrincipal={lienSuite}
              refRevoir={boutonRevoir}
            />
          ) : null}

          {etat === "erreur" ? (
            <div role="alert" className="absolute inset-0 grid place-items-center bg-canvas/97 p-4 text-center">
              <div className="grid max-w-[46ch] justify-items-center gap-3 @max-[480px]/lecteur:gap-2">
                <TriangleAlert className="size-6 text-on-canvas @max-[480px]/lecteur:size-5" strokeWidth={1.75} aria-hidden="true" />
                <p className="text-sm text-on-canvas">La vidéo ne se charge pas. Vérifiez votre connexion, puis réessayez.</p>
                <Button variant="scene" size="icon" onClick={reessayer} aria-label="Réessayer" title="Réessayer">
                  <RefreshCw strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <SiContact>
                  <p className="texte-meta text-on-canvas-2 @max-[480px]/lecteur:text-xs">
                    Si le problème continue, écrivez à{" "}
                    <LienContact className="text-on-canvas underline decoration-canvas-accent/50 decoration-[1.5px] underline-offset-3 hover:decoration-canvas-accent" />
                    .
                  </p>
                </SiContact>
              </div>
            </div>
          ) : null}

          <p className="sr-only" aria-live="polite">
            {anneau ? "Chargement de la vidéo" : annonce}
          </p>
        </div>

        <div
          data-commandes
          className={cn(
            "grid gap-1 px-2.5 pt-1 pb-2.5 transition-opacity duration-300",
            pleinEcran && "absolute inset-x-0 bottom-0 bg-linear-to-b from-transparent to-canvas-bas/90 pt-10 pb-[max(10px,env(safe-area-inset-bottom))]",
            !commandesVisibles && "pointer-events-none opacity-0",
            etat === "erreur" && "pointer-events-none opacity-45",
          )}
        >
          <Timeline
            video={video}
            duree={duree}
            secondes={affiche}
            chapitres={chapitres}
            marques={marques}
            desactivee={etat === "erreur"}
            onAller={aller}
            onGlisse={setGlisseA}
          />
          <div className="flex min-w-0 items-center gap-0.5">
            {enLecture ? (
              <Commande
                ref={boutonLecture}
                libelle="Mettre en pause"
                raccourci="K"
                onClick={() => {
                  focusPause.current = document.activeElement === boutonLecture.current;
                  basculer();
                }}
              >
                <Pause className="fill-current" strokeWidth={1.75} />
              </Commande>
            ) : null}
            <span className="contents @max-[420px]/lecteur:hidden">
              <Commande libelle="Reculer de 10 secondes" raccourci="J" onClick={() => decaler(-10)} disabled={etat === "erreur"}>
                <RotateCcw strokeWidth={1.75} />
              </Commande>
              <Commande libelle="Avancer de 10 secondes" raccourci="L" onClick={() => decaler(10)} disabled={etat === "erreur"}>
                <RotateCw strokeWidth={1.75} />
              </Commande>
            </span>
            <span className="donnee mx-2 whitespace-nowrap text-on-canvas">
              {moment(affiche)}
              {INSECABLE}/{INSECABLE}
              {moment(duree)}
            </span>
            {chapitre ? (
              <span className="texte-meta min-w-0 truncate text-on-canvas-2 @max-[560px]/lecteur:hidden" title={chapitre.titre}>
                <span aria-hidden="true">·{INSECABLE}</span>
                {chapitre.titre}
              </span>
            ) : null}
            <span className="flex-1" />
            {marquePage ? (
              <NoteMarquePage
                instant={note?.secondes ?? null}
                onOuvrir={(ouvert, reprendre) => (ouvert ? marquer() : fermerNote(reprendre))}
                onEcrire={ecrireNote}
                bouton={
                  <Commande
                    libelle={enLecture ? "Ajouter un marque-page" : `Ajouter un marque-page à ${moment(affiche)}`}
                    raccourci="B"
                    disabled={etat === "erreur"}
                  >
                    <BookmarkPlus strokeWidth={1.75} />
                  </Commande>
                }
              />
            ) : null}
            <MenuVitesse
              vitesse={vitesse}
              vitesses={VITESSES}
              onChoisir={poserVitesse}
              onOuvrir={setMenuOuvert}
              bouton={
                <Commande
                  libelle={`Vitesse de lecture${FINE}: ${vitesseLisible(vitesse)}`}
                  raccourci="< >"
                  disabled={etat === "erreur"}
                  className="w-auto min-w-[52px] px-2 text-[0.8125rem] font-medium tabular-nums pointer-coarse:w-auto"
                >
                  {vitesseLisible(vitesse)}
                </Commande>
              }
            />
            {/* Au doigt, le volume se règle avec les boutons de l'appareil (iOS ignore volume) : son et curseur au pointeur fin. */}
            <span className="contents @max-[420px]/lecteur:hidden">
              <span className="hidden items-center pointer-fine:flex">
                <Commande libelle={muet ? "Remettre le son" : "Couper le son"} raccourci="M" onClick={basculerSon} disabled={etat === "erreur"}>
                  {muet ? <VolumeX strokeWidth={1.75} /> : <Volume2 strokeWidth={1.75} />}
                </Commande>
                <Slider<number>
                  ton="scene"
                  min={0}
                  max={1}
                  step={0.05}
                  largeStep={0.25}
                  value={muet ? 0 : volume}
                  disabled={etat === "erreur"}
                  format={(v) => `${Math.round(v * 100)}${INSECABLE}%`}
                  onValueChange={(v) => poserVolume(v)}
                  className="mr-3.5 ml-1 w-20 @max-[560px]/lecteur:hidden"
                >
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-label="Volume" className="size-3" />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </span>
            </span>
            <span className="contents @max-[420px]/lecteur:hidden">
              <AideRaccourcis
                raccourcis={raccourcis}
                ouvert={aide}
                onOuvrir={setAide}
                bouton={
                  <Commande libelle="Raccourcis clavier" raccourci="?" className="hidden pointer-fine:inline-flex">
                    <CircleHelp strokeWidth={1.75} />
                  </Commande>
                }
              />
            </span>
            <Commande libelle={pleinEcran ? "Quitter le plein écran" : "Plein écran"} raccourci="F" onClick={basculerPleinEcran} disabled={etat === "erreur"}>
              {pleinEcran ? <Minimize strokeWidth={1.75} /> : <Maximize strokeWidth={1.75} />}
            </Commande>
          </div>
        </div>
      </div>
    </section>
  );
}

function Commande({
  libelle,
  className,
  children,
  raccourci,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "aria-label"> & { libelle: string; raccourci?: string; children: ReactNode }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={libelle}
      title={raccourci ? `${libelle} (${raccourci})` : libelle}
      aria-keyshortcuts={raccourci}
      className={cn(BOUTON, className)}
      {...props}
    >
      {children}
    </Button>
  );
}
