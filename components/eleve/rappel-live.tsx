"use client";

import { Bell, BellRing, MailCheck, MailX } from "lucide-react";
import type { ReactNode } from "react";
import { heureParis, useRappel } from "@/components/evenements/me-rappeler";
import { Toggle } from "@/components/ui/toggle";
import type { EtatRappel } from "@/lib/evenements";
import { guillemets, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// État du rappel en mots sous les actions. Rien quand aucun rappel n'est demandé : la règle d'ouverture du lien (15 min
// avant) se dit une fois, sous le titre de la page des lives.
function NoteRappel({ etat, envoi }: { etat: EtatRappel; envoi: string }) {
  if (etat === "envoye" || etat === "echec") {
    const Icone = etat === "envoye" ? MailCheck : MailX;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
        <Icone className={cn("size-3.5", etat === "envoye" ? "text-success-text" : "text-error")} strokeWidth={1.75} aria-hidden="true" />
        {etat === "envoye" ? "Rappel envoyé" : "Rappel non envoyé"}
      </span>
    );
  }
  if (etat !== "prevu") return null;
  return (
    <span className="text-xs text-ink-3">
      Rappel par e-mail à <span className="font-medium text-ink-2 tabular-nums">{heureParis(envoi)}</span>
    </span>
  );
}

// « Me rappeler » d'un live à venir (vue Liste des lives, bande du prochain live de l'accueil) : bascule en pastille de
// 40 px au contour, enfoncée en voile jaune avec la cloche qui sonne ; l'état s'écrit dessous. `compact` : sous 640 px
// de contenu (téléphone), la bascule ne garde que sa cloche, son nom reste lu (« Me rappeler … par e-mail 1 h avant »)
// et `title` le montre au survol. `voisin` : les autres actions du live, sur la même ligne (agenda, « Voir les lives »).
// Moins d'une heure avant le live, le rappel ne se demande ni ne s'annule plus : la bascule disparaît, la note reste.
// Le rappel change tout de suite à l'écran et revient en arrière avec un message si le serveur refuse (useRappel).
export function RappelLive({
  evenementId,
  titre,
  etat,
  envoi,
  modifiable,
  voisin,
  compact = false,
  className,
}: {
  evenementId: string;
  titre: string;
  etat: EtatRappel;
  envoi: string;
  modifiable: boolean;
  voisin?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const { affiche, annonce, basculer } = useRappel({ evenementId, titre, etat, envoi });
  const prevu = affiche === "prevu";
  const bascule = modifiable && (affiche === "aucun" || prevu);

  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        {bascule ? (
          <Toggle
            variant="outline"
            pressed={prevu}
            onPressedChange={basculer}
            title={prevu ? "Annuler le rappel par e-mail" : `Recevoir un e-mail 1${INSECABLE}h avant le live`}
            className={cn("has-[svg]:pl-3.5", compact && "@max-[639px]:w-10 @max-[639px]:px-0 @max-[639px]:has-[svg]:pl-0")}
          >
            {prevu ? <BellRing strokeWidth={1.75} aria-hidden="true" /> : <Bell strokeWidth={1.75} aria-hidden="true" />}
            <span className={compact ? "@max-[639px]:sr-only" : undefined}>Me rappeler</span>
            <span className="sr-only">
              {" "}
              {guillemets(titre)} par e-mail 1{INSECABLE}h avant
            </span>
          </Toggle>
        ) : null}
        {voisin}
      </div>
      <NoteRappel etat={affiche} envoi={envoi} />
      <span role="status" className="sr-only">
        {annonce}
      </span>
    </>
  );
}
