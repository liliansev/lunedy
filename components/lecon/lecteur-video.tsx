"use client";

import { Bookmark } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerPosition, reprendreLecon, terminerLecon } from "@/app/(eleve)/formations/actions";
import { TITRE_SUR_IMAGE } from "@/components/lecon/gabarit";
import { celebrationDeFin } from "@/components/lecon/celebration";
import { messageTerminee, useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { consommerLancement, lancementAttendu } from "@/components/lecteur/enchainement";
import { Lecteur, type MarquePage, type Repere, type SuiteLecon } from "@/components/lecteur/lecteur";
import { poserNote, repereProche, useNotesPartagees } from "@/components/lecteur/notes-partagees";
import { toastAnnulable, type DonneesToast } from "@/components/ui/toast";
import type { NoteAffichee } from "@/lib/notes";
import { moment } from "@/lib/temps";
import type { Chapitre } from "@/lib/validations/chapitres";

const INTERVALLE_SAUVEGARDE = 15;
const SEUIL_TERMINEE = 0.9;

// Reprend à la position enregistrée, sauf au tout début ou dans les 10 dernières secondes (vidéo vue jusqu'au bout).
function positionDeReprise(position: number, duree: number | null) {
  if (position <= 5) return 0;
  if (duree && position >= duree - 10) return 0;
  return position;
}

const iconeMarque = <Bookmark className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />;

// Lecteur d'une leçon vidéo : le lecteur maison (components/lecteur) branché sur la progression de l'élève. Reprend à
// la position enregistrée, la mémorise toutes les 15 s de lecture dans un sens ou dans l'autre (revoir depuis le début
// compte aussi, R-ELE-1), à la pause, au déplacement et quand la page se cache, mais seulement une fois que l'élève a
// lu ou déplacé lui-même le curseur ; marque la leçon terminée quand la lecture franchit 90 % de la vidéo. Une position
// refusée par le serveur (session expirée) le dit une fois (R-ELE-2). Le bouton marque-page pose un repère à l'instant
// courant, partagé avec l'onglet Notes, et le lecteur ouvre sa note (facultative) : écrite, elle complète ce repère. En
// fin de vidéo, l'écran de fin propose la leçon suivante (compte à rebours si `enchainement`, préférence de « Mon
// compte ») ; quand cette leçon achève son module ou la formation, il le célèbre à la place, une fois (E-20). Lancée
// depuis la fin de la leçon précédente (enchainement.ts), la vidéo démarre seule à l'arrivée. `departDemande` (`?t=` de
// l'adresse, lu par la page) : la vidéo part de cet instant plutôt que de la reprise enregistrée, et la lecture est
// tentée (sans insister si le navigateur la refuse : le bouton de lecture reste en place). Arriver ainsi au-delà de 90
// % ne termine pas la leçon, et la reprise enregistrée reste celle de l'élève tant qu'il n'a ni lu ni déplacé le
// curseur.
export function LecteurVideo({
  leconId,
  departDemande = null,
  positionInitiale,
  dureeSecondes,
  dejaTerminee,
  titre,
  chapitres,
  notesInitiales,
  suivante,
  programme,
  enchainement = false,
  vignette = null,
  className,
}: {
  leconId: string;
  departDemande?: number | null;
  positionInitiale: number;
  dureeSecondes: number | null;
  dejaTerminee: boolean;
  titre: string;
  // Facultatives : chapitres de Lecon.donnees (chapitresDe) ; notes du serveur (la même liste que <Notes initiales>) ;
  // leçon suivante et programme pour l'écran de fin. Pas de « Module 3 · Leçon 4 » sur l'image : le programme le dit.
  chapitres?: Chapitre[];
  notesInitiales?: NoteAffichee[];
  suivante?: SuiteLecon | null;
  programme?: string;
  enchainement?: boolean;
  // Image d'avant lecture (vignette Vimeo de la leçon, /api/video/<leçon>/vignette)
  vignette?: string | null;
  // Coins et ombre du cadre (bande de la leçon)
  className?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  // Position de départ lue une seule fois : un rafraîchissement de la page (leçon terminée) ne doit pas recharger la vidéo.
  const [depart] = useState(() => departDemande ?? positionDeReprise(positionInitiale, dureeSecondes));
  // Lecture tentée une seule fois pour un instant demandé : un retour à la page (Next la garde, masquée) ne relance rien.
  const departLance = useRef(false);
  // Dernière position gardée par le serveur, dernière demandée (pour ne pas renvoyer à chaque image une position
  // refusée ou perdue), refus déjà signalé.
  const derniereSauvegarde = useRef(positionInitiale);
  const derniereTentative = useRef(positionInitiale);
  const envoiEnCours = useRef(false);
  const refusSignale = useRef(false);
  const termineeEnvoyee = useRef(dejaTerminee);
  const essaisFin = useRef(0);
  // La fin à 90 % s'arme quand la vidéo est lue sous le seuil (après l'événement `playing`), et part quand la position
  // le franchit ensuite : ouvrir la page au-delà (`?t=`, reprise) ou y glisser le curseur sans avoir lu ne termine rien.
  const arme = useRef(false);
  const router = useRouter();
  const chemin = usePathname();
  // Leçon déjà terminée à l'ouverture de la page : sa fin ne célèbre rien (la célébration est pour la première fois).
  const [termineeAuChargement] = useState(dejaTerminee);
  // Page de leçon : le bouton « Terminée », le nœud du programme et le compteur basculent avec le lecteur (optimiste).
  const suivi = useSuiviLecons();
  const terminee = suivi ? suivi.estTerminee(leconId, dejaTerminee) : dejaTerminee;
  const notes = useNotesPartagees(leconId, notesInitiales);
  const marques = useMemo(() => notes.flatMap((n): Repere[] => (n.secondes === null ? [] : [{ secondes: n.secondes, texte: n.texte }])), [notes]);
  // Envoi du marque-page en cours, par instant : la note attend qu'il soit enregistré pour le compléter (sinon le
  // serveur pourrait créer un second repère au même moment).
  const posesEnCours = useRef(new Map<number, Promise<unknown>>());

  // Terminée par le bouton pendant le visionnage : le lecteur ne la renvoie pas à 90 %. Remise à faire : la fin
  // repartira, mais seulement après un nouveau passage sous les 90 % (sinon elle se re-terminerait aussitôt).
  useEffect(() => {
    if (terminee) termineeEnvoyee.current = true;
    else if (termineeEnvoyee.current) {
      termineeEnvoyee.current = false;
      arme.current = false;
    }
  }, [terminee]);

  function reprendre() {
    suivi?.marquer(leconId, false);
    reprendreLecon({ leconId })
      .then((r) => {
        if (!r.ok) throw new Error(r.erreur);
        startTransition(() => router.refresh());
      })
      .catch((e: unknown) => {
        console.error(e);
        suivi?.marquer(leconId, true);
        toast.error("La modification n’a pas été enregistrée. Vérifiez votre connexion puis réessayez.");
      });
  }

  // Seuil de 90 % atteint : comme au bouton « Marquer comme terminée », la leçon passe terminée tout de suite (bouton,
  // nœud du programme, fil, compteur), le toast annulable part avec elle, le serveur suit ; un refus retire le toast.
  const signalerFin = useEffectEvent(() => {
    termineeEnvoyee.current = true;
    const restantes = suivi ? suivi.marquer(leconId, true).restantes : null;
    const annonce = toastAnnulable(messageTerminee(restantes), reprendre);
    terminerLecon({ leconId })
      .then((r) => {
        if (!r.ok) throw new Error(r.erreur);
        startTransition(() => router.refresh());
      })
      .catch((e: unknown) => {
        console.error(e);
        toast.dismiss(annonce);
        // Un seul nouvel essai au prochain passage, puis on prévient l'élève.
        termineeEnvoyee.current = false;
        suivi?.marquer(leconId, false);
        if (essaisFin.current < 1) {
          essaisFin.current += 1;
          return;
        }
        termineeEnvoyee.current = true;
        toast.error("La leçon n’a pas pu être marquée comme terminée. Utilisez le bouton sous la vidéo.");
      });
  });

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    // Rien n'est enregistré avant que la lecture démarre ou que l'élève déplace le curseur : quitter la page pendant le
    // chargement ne doit pas écraser la position par 0, ni par l'instant d'un `?t=`. Le lecteur place lui-même la vidéo
    // sur `depart` (mise en place, nouvel essai après une erreur, retour sur une page gardée par Next) : un déplacement
    // qui y retombe n'est pas celui de l'élève.
    let engage = false;
    let lue = false;
    const lire = () => {
      lue = true;
      engage = true;
    };
    const sauvegarder = () => {
      if (!engage || envoiEnCours.current || refusSignale.current) return;
      const secondes = Math.floor(el.currentTime);
      if (Math.abs(secondes - derniereSauvegarde.current) < 3) return;
      derniereTentative.current = secondes;
      envoiEnCours.current = true;
      enregistrerPosition({ leconId, secondes })
        .then((r) => {
          if (r.ok) {
            derniereSauvegarde.current = secondes;
            return;
          }
          // Session expirée ou accès retiré : plus rien ne s'enregistre, l'élève le sait une fois.
          refusSignale.current = true;
          console.error("[lecteur] position refusée", r.erreur);
          toast.error("Votre progression n’est plus enregistrée. Reconnectez-vous.", { id: `position-${leconId}` });
        })
        .catch(console.error)
        .finally(() => {
          envoiEnCours.current = false;
        });
    };
    const deplacer = () => {
      if (!engage && Math.abs(el.currentTime - depart) < 1) return;
      engage = true;
      sauvegarder();
    };
    // La page se cache (onglet changé, fenêtre fermée, mise en veille) : la position part avant.
    const cacher = () => {
      if (document.visibilityState === "hidden") sauvegarder();
    };
    const suivre = () => {
      // Dans un sens ou dans l'autre : revenir au début se garde aussi.
      if (Math.abs(el.currentTime - derniereTentative.current) >= INTERVALLE_SAUVEGARDE) sauvegarder();
      if (!el.duration) return;
      const part = el.currentTime / el.duration;
      if (part < SEUIL_TERMINEE) {
        if (lue) arme.current = true;
      } else if (arme.current && !termineeEnvoyee.current) signalerFin();
    };
    el.addEventListener("playing", lire);
    el.addEventListener("timeupdate", suivre);
    el.addEventListener("pause", sauvegarder);
    el.addEventListener("seeked", deplacer);
    document.addEventListener("visibilitychange", cacher);
    window.addEventListener("pagehide", sauvegarder);
    return () => {
      // Next garde les pages quittées dans le DOM, masquées (Activity) : la position part avant que la page se cache.
      sauvegarder();
      el.removeEventListener("playing", lire);
      el.removeEventListener("timeupdate", suivre);
      el.removeEventListener("pause", sauvegarder);
      el.removeEventListener("seeked", deplacer);
      document.removeEventListener("visibilitychange", cacher);
      window.removeEventListener("pagehide", sauvegarder);
    };
  }, [leconId, depart]);

  // Arrivée depuis « Lancer maintenant » ou la fin du compte à rebours de la leçon précédente : la lecture part dès que
  // la vidéo est prête (le navigateur peut la refuser sans geste récent : le bouton de lecture reste alors en place).
  useEffect(() => {
    const el = video.current;
    const demande = departDemande !== null && !departLance.current;
    if (!el || (!lancementAttendu(chemin) && !demande)) return;
    const partir = () => {
      consommerLancement();
      departLance.current = true;
      el.play().catch((e: unknown) => {
        if (e instanceof DOMException && (e.name === "AbortError" || e.name === "NotAllowedError")) return;
        console.error(e);
      });
    };
    if (el.readyState >= 1) partir();
    else el.addEventListener("loadedmetadata", partir, { once: true });
    return () => el.removeEventListener("loadedmetadata", partir);
  }, [chemin, departDemande]);

  // Un repère sans note à moins de 2 s : la note s'y écrit. Avec une note : rien de plus (le serveur ne remplace pas
  // une note). Sinon le marque-page se peint tout de suite sur la frise ; un refus du serveur le retire et dit
  // pourquoi (R-ELE-5).
  const marquePage: MarquePage = {
    poser(secondes) {
      const proche = repereProche(leconId, secondes);
      if (proche?.texte) {
        toast(`Une note existe déjà à ${moment(proche.secondes ?? secondes)}.`, { data: { icone: iconeMarque } satisfies DonneesToast });
        return null;
      }
      if (proche) return proche.secondes;
      const envoi = poserNote(leconId, "", secondes)
        .then((r) => {
          if (!r.ok) toast.error(r.erreur);
        })
        .catch(console.error)
        .finally(() => posesEnCours.current.delete(secondes));
      posesEnCours.current.set(secondes, envoi);
      return secondes;
    },
    async ecrire(secondes, texte) {
      await posesEnCours.current.get(secondes);
      const r = await poserNote(leconId, texte, secondes);
      return r.ok ? null : r.erreur;
    },
  };

  // Seulement si la leçon est bien terminée quand la vidéo s'achève : partie au-delà de 90 % (`?t=`) et lue jusqu'au
  // bout, elle ne l'est pas, et l'écran de fin propose la suite sans annoncer un module fini.
  const celebration = terminee ? celebrationDeFin(suivi, leconId, termineeAuChargement, programme) : null;

  return (
    <Lecteur
      leconId={leconId}
      titre={titre}
      classeTitre={TITRE_SUR_IMAGE}
      dureeSecondes={dureeSecondes}
      depart={depart}
      dejaVue={terminee}
      chapitres={chapitres}
      marques={marques}
      marquePage={marquePage}
      suivante={suivante}
      programme={programme}
      enchainement={enchainement}
      celebration={celebration}
      refVideo={video}
      vignette={vignette}
      className={className}
    />
  );
}
