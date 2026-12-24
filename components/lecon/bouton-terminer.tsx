"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useRef } from "react";
import { toast } from "@ui-sdk/react/toast";
import { reprendreLecon, terminerLecon } from "@/app/(eleve)/formations/actions";
import { celebrationDeFin } from "@/components/lecon/celebration";
import { messageTerminee, useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { dejaCelebre } from "@/components/lecteur/fin-lecture";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { useRaccourci } from "@/components/raccourcis/registre";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { toastAnnulable } from "@/components/ui/toast";
import { TOUCHES_LECON } from "@/lib/raccourcis-navigation";
import { cn } from "@/lib/utils";

const ERREUR_RESEAU = "La modification n’a pas été enregistrée. Vérifiez votre connexion puis réessayez.";

// « Marquer comme terminée » : bouton icône (la coche) qui reste enfoncé, plein à l'encre, une fois la leçon faite
// (2026-12-10). Optimiste : le bouton, le nœud du programme, le fil et le compteur basculent dans la même image
// (SuiviLecons), le serveur suit ; un refus remet l'état d'avant avec un message. Un toast propose d'annuler pendant 10
// s. Bascule (Toggle) : nom accessible fixe, « Marquer comme terminée », état porté par aria-pressed. `size` : celle
// des autres actions de la leçon. Touche T, aussi depuis le lecteur (il ne l'emploie pas). Il reste une bascule :
// survol, touche T et infobulle « Remettre à faire ». `principal` (dernière leçon) : anthracite et en toutes lettres
// tant que la leçon n'est pas faite, c'est alors l'action de l'écran. Bascule d'une leçon, partagée par les deux
// boutons : optimiste (SuiviLecons), le serveur suit, un refus remet l'état d'avant avec un message, un toast propose
// d'annuler pendant 10 s (`annonce`).
function useBascule(leconId: string, terminee: boolean) {
  const router = useRouter();
  const suivi = useSuiviLecons();
  const affichee = suivi ? suivi.estTerminee(leconId, terminee) : terminee;
  // Seule la dernière demande peut annuler l'affichage : un ancien refus n'écrase pas un clic plus récent.
  const derniere = useRef(0);

  function poser(valeur: boolean, annonce: boolean) {
    const numero = ++derniere.current;
    const restantes = suivi ? suivi.marquer(leconId, valeur).restantes : null;
    const toastAnnonce = !annonce
      ? null
      : valeur
        ? toastAnnulable(messageTerminee(restantes), () => poser(false, false))
        : toastAnnulable("Leçon remise à faire.", () => poser(true, false));
    const refuser = (message: string) => {
      if (toastAnnonce !== null) toast.dismiss(toastAnnonce);
      if (numero !== derniere.current) return;
      suivi?.marquer(leconId, !valeur);
      toast.error(message);
    };
    (valeur ? terminerLecon({ leconId }) : reprendreLecon({ leconId }))
      .then((resultat) => {
        if (!resultat.ok) return refuser(resultat.erreur);
        // Rafraîchi en arrière-plan : le jalon, la page formation et l'accueil suivent.
        startTransition(() => router.refresh());
      })
      .catch((erreur: unknown) => {
        console.error(erreur);
        refuser(ERREUR_RESEAU);
      });
  }
  return { affichee, poser, suivi, router };
}

export function BoutonTerminer({
  leconId,
  terminee,
  size,
  principal = false,
}: {
  leconId: string;
  terminee: boolean;
  size?: "default" | "lg";
  principal?: boolean;
}) {
  const { affichee, poser } = useBascule(leconId, terminee);

  const libelle = affichee ? "Remettre à faire" : "Marquer comme terminée";
  useRaccourci(TOUCHES_LECON.terminee, () => poser(!affichee, true), { description: libelle, groupe: "Leçon", dansLecteur: true });

  // Dernière leçon pas encore faite : l'action de l'écran. Une fois faite, un état calme et lisible (« Terminée ») que
  // l'infobulle permet d'annuler ; la leçon suivante garde seule le bouton plein.
  const enToutesLettres = principal && !affichee;
  return (
    <AvecRaccourci libelle={libelle} touches={TOUCHES_LECON.terminee}>
      <Toggle
        variant="outline"
        size={size}
        pressed={affichee}
        onPressedChange={(enfonce) => poser(enfonce, true)}
        aria-label="Marquer comme terminée"
        className={cn(
          enToutesLettres
            ? "not-data-pressed:border-cta-filet not-data-pressed:bg-cta not-data-pressed:text-on-cta not-data-pressed:shadow-(--cta-reflet) not-data-pressed:hover:bg-cta-survol"
            : affichee
              ? "data-pressed:border-line-strong data-pressed:bg-transparent data-pressed:text-ink data-pressed:shadow-none data-pressed:hover:bg-hover"
              : cn("px-0", size === "lg" ? "w-12" : "w-10"),
        )}
      >
        <Check strokeWidth={affichee ? 2.25 : 1.75} className={affichee ? "text-success" : undefined} aria-hidden="true" />
        {affichee ? "Terminée" : enToutesLettres ? "Marquer comme terminée" : null}
      </Toggle>
    </AvecRaccourci>
  );
}

// « Terminer et continuer » (revue du 2026-12-04, A2) : tant que la leçon n'est pas faite, une seule action au lieu de
// « Marquer comme terminée », d'un « Leçon suivante » éteint et d'une phrase d'aide. Un clic coche la leçon tout de suite
// (programme, fil, compteur), attend l'accord du serveur, puis ouvre la suivante ; un refus remet l'état d'avant avec
// son message et l'on reste sur la page. `celebrer` (pied d'une leçon sans vidéo) : si la leçon achève son module et que
// l'appareil ne l'a jamais fêté, on reste ici, la carte de fin de module prend la place des actions et porte la suite.
// La touche T garde son sens : terminer sans changer de page (avec « Annuler »).
export function BoutonTerminerEtContinuer({
  leconId,
  terminee,
  lienSuivante,
  size,
  variant = "default",
  celebrer = false,
}: {
  leconId: string;
  terminee: boolean;
  lienSuivante: string;
  size?: "default" | "lg";
  variant?: "default" | "outline";
  celebrer?: boolean;
}) {
  const { poser, suivi, router } = useBascule(leconId, terminee);
  useRaccourci(TOUCHES_LECON.terminee, () => poser(true, true), { description: "Marquer comme terminée", groupe: "Leçon", dansLecteur: true });

  async function terminerEtContinuer() {
    const fin = celebrer ? celebrationDeFin(suivi, leconId, terminee, undefined) : null;
    const resteIci = Boolean(fin && !dejaCelebre(fin.cle));
    suivi?.marquer(leconId, true);
    try {
      const resultat = await terminerLecon({ leconId });
      if (!resultat.ok) {
        suivi?.marquer(leconId, false);
        toast.error(resultat.erreur);
        return;
      }
      if (resteIci) startTransition(() => router.refresh());
      else router.push(lienSuivante);
    } catch (erreur: unknown) {
      console.error(erreur);
      suivi?.marquer(leconId, false);
      toast.error(ERREUR_RESEAU);
    }
  }

  return (
    <AvecRaccourci libelle="Marquer comme terminée" touches={TOUCHES_LECON.terminee}>
      <Button variant={variant} size={size} onClick={terminerEtContinuer} pendingAnnouncement="Enregistrement">
        Terminer et continuer
        <ArrowRight strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </AvecRaccourci>
  );
}
