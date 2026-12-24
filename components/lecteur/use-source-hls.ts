"use client";

import type Hls from "hls.js";
import { useEffect, useEffectEvent, type RefObject } from "react";

// Nouvelles tentatives après une erreur fatale (coupure réseau, URL signée expirée) avant de passer la main.
const ESSAIS = 3;
const TYPE_HLS = "application/vnd.apple.mpegurl";

export type MoteurVideo = "hls" | "natif";
// Ce qu'un lecteur a dit en échouant. `repli` : l'autre lecteur prend la suite ; `abandon` : l'élève voit l'erreur.
export type IncidentVideo = { moteur: MoteurVideo; issue: "repli" | "abandon"; cause: string; code?: number; hote?: string };
type Cause = Pick<IncidentVideo, "cause" | "code" | "hote">;
type Branchement = {
  el: HTMLVideoElement;
  source: string;
  debut: number;
  relancer: boolean;
  echec: (cause: Cause) => void;
  refus: () => void;
};

const court = (texte: string) => (texte.length > 200 ? `${texte.slice(0, 199)}…` : texte);

function hoteDe(adresse: string | undefined) {
  if (!adresse) return undefined;
  try {
    return new URL(adresse, window.location.href).host;
  } catch {
    return undefined;
  }
}

// Ordre des lecteurs. hls.js d'abord là où MediaSource existe (ordinateurs, Android, iPad) : Chrome annonce aussi le HLS
// natif, mais refuse certaines vidéos (erreur 4) que hls.js lit très bien. Sur iPhone, c'est l'inverse : le lecteur
// d'Apple d'abord. Depuis iOS 17.1, hls.js s'y dit pris en charge (ManagedMediaSource) et passait donc devant, sur un
// chemin que personne n'avait choisi ; il n'y sert plus que de secours. Chaque lecteur qui échoue passe la main à
// l'autre avant que l'élève ne voie une erreur.
function ordreDesLecteurs(el: HTMLVideoElement, hlsPossible: boolean): MoteurVideo[] {
  const natif = el.canPlayType(TYPE_HLS) !== "";
  const mseClassique = "MediaSource" in window || "WebKitMediaSource" in window;
  const natifDAbord = natif && (/iPhone|iPod/.test(navigator.userAgent) || !mseClassique);
  const moteurs: MoteurVideo[] = [];
  if (hlsPossible && !natifDAbord) moteurs.push("hls");
  if (natif) moteurs.push("natif");
  if (hlsPossible && natifDAbord) moteurs.push("hls");
  return moteurs;
}

// Lecture relancée sans geste de l'élève (reprise après un rechargement) : si le navigateur la refuse, le lecteur
// retrouve son bouton au lieu d'un anneau de chargement figé.
function relancerLecture(el: HTMLVideoElement, refus: () => void) {
  el.play().catch((e: unknown) => {
    if (e instanceof DOMException && e.name === "AbortError") return;
    console.error(e);
    refus();
  });
}

function brancherHls(HlsJs: typeof Hls, { el, source, debut, relancer, echec, refus }: Branchement) {
  let hls: Hls | null = null;
  let essais = 0;
  let arrete = false;
  // Recréer le lecteur recharge la playlist, donc des URL signées neuves, à la position voulue.
  const creer = (depuis: number, lancer: boolean) => {
    const lecteur = new HlsJs({ startPosition: depuis || -1 });
    hls = lecteur;
    lecteur.on(HlsJs.Events.ERROR, (_e, data) => {
      if (!data.fatal || arrete) return;
      if (essais >= ESSAIS) {
        const message = data.error?.message;
        return echec({
          cause: court(`${data.type} ${data.details}${message ? ` : ${message}` : ""}`),
          code: data.response?.code,
          hote: hoteDe(data.url ?? data.frag?.url),
        });
      }
      essais += 1;
      if (data.type === HlsJs.ErrorTypes.MEDIA_ERROR) return lecteur.recoverMediaError();
      // Avant toute image, currentTime vaut encore 0 : on repart alors de la position demandée (R-ELE-4).
      const reprise = el.currentTime || depuis;
      const enLecture = !el.paused;
      lecteur.destroy();
      creer(reprise, enLecture);
    });
    lecteur.on(HlsJs.Events.FRAG_BUFFERED, () => {
      essais = 0;
    });
    if (lancer) lecteur.on(HlsJs.Events.MANIFEST_PARSED, () => relancerLecture(el, refus));
    lecteur.loadSource(source);
    lecteur.attachMedia(el);
  };
  creer(debut, relancer);
  return () => {
    arrete = true;
    hls?.destroy();
  };
}

function brancherNatif({ el, source, debut, relancer, echec, refus }: Branchement) {
  let essais = 0;
  let depuis = debut;
  let lancer = relancer;
  // Métadonnées lues au moins une fois : un échec ensuite est une coupure ou un lien expiré, pas un lecteur inapte.
  let chargee = false;
  const placer = () => {
    chargee = true;
    if (depuis > 0 && el.duration && depuis < el.duration) el.currentTime = depuis;
    if (lancer) relancerLecture(el, refus);
    lancer = false;
  };
  const surLecture = () => {
    essais = 0;
  };
  const surErreur = () => {
    const erreur = el.error;
    // Jamais chargée ici : l'autre lecteur prend la suite sans insister. Sinon les liens de Vimeo (une heure) ont pu
    // expirer ou le réseau tomber : on recharge sur place, avec des liens neufs, là où la vidéo en était.
    if (!chargee || essais >= ESSAIS) {
      return echec({ cause: court(`MediaError ${erreur?.code ?? "?"}${erreur?.message ? ` : ${erreur.message}` : ""}`), code: erreur?.code });
    }
    essais += 1;
    depuis = el.currentTime || depuis;
    lancer = !el.paused;
    el.load();
  };
  el.addEventListener("loadedmetadata", placer);
  el.addEventListener("playing", surLecture);
  el.addEventListener("error", surErreur);
  // Attribut plutôt que propriété : même chargement, sans réécrire l'élément reçu en argument.
  el.setAttribute("src", source);
  return () => {
    el.removeEventListener("loadedmetadata", placer);
    el.removeEventListener("playing", surLecture);
    el.removeEventListener("error", surErreur);
  };
}

// Branche la playlist HLS sur la vidéo, avec hls.js (chargé à la demande) ou le HLS natif, dans l'ordre de
// `ordreDesLecteurs`. `position` est relue à chaque branchement : un nouvel essai (`tentative`) ou le retour sur une
// page gardée par Next reprend là où la vidéo en était, avec des URL signées neuves. `surIncident` reçoit la cause de
// chaque échec d'un lecteur, `surRefus` une lecture relancée que le navigateur a refusée.
export function useSourceHls({
  video,
  source,
  position,
  tentative,
  surErreur,
  surIncident,
  surRefus,
}: {
  video: RefObject<HTMLVideoElement | null>;
  source: string;
  position: () => number;
  tentative: number;
  surErreur: () => void;
  surIncident?: (incident: IncidentVideo) => void;
  surRefus?: () => void;
}) {
  const echouer = useEffectEvent(() => surErreur());
  const noter = useEffectEvent((incident: IncidentVideo) => surIncident?.(incident));
  const refuser = useEffectEvent(() => surRefus?.());
  const lirePosition = useEffectEvent(() => position());

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let annule = false;
    let nettoyer: (() => void) | null = null;
    const depart = lirePosition();

    const demarrer = (HlsJs: typeof Hls | null) => {
      const moteurs = ordreDesLecteurs(el, HlsJs?.isSupported() ?? false);
      const brancher = (rang: number, debut: number, relancer: boolean) => {
        const moteur = moteurs[rang];
        if (!moteur) {
          noter({ moteur: "natif", issue: "abandon", cause: "aucun lecteur HLS dans ce navigateur" });
          return echouer();
        }
        const echec = (cause: Cause) => {
          if (annule) return;
          const dernier = rang + 1 >= moteurs.length;
          noter({ moteur, issue: dernier ? "abandon" : "repli", ...cause });
          // Dernier lecteur : il reste branché, « Réessayer » le remplacera en gardant la position atteinte.
          if (dernier) return echouer();
          const reprise = el.currentTime || debut;
          const enLecture = !el.paused;
          nettoyer?.();
          nettoyer = null;
          brancher(rang + 1, reprise, enLecture);
        };
        const refus = () => {
          if (!annule) refuser();
        };
        const branchement = { el, source, debut, relancer, echec, refus };
        nettoyer = moteur === "hls" && HlsJs ? brancherHls(HlsJs, branchement) : brancherNatif(branchement);
      };
      brancher(0, depart, false);
    };

    import("hls.js")
      .then(({ default: HlsJs }) => {
        if (!annule) demarrer(HlsJs);
      })
      .catch((e: unknown) => {
        console.error(e);
        // hls.js n'a pas pu être chargé : le HLS natif, s'il existe, vaut mieux qu'une erreur
        if (!annule) demarrer(null);
      });

    return () => {
      annule = true;
      el.pause();
      nettoyer?.();
    };
  }, [video, source, tentative]);
}
