"use client";

import { MailCheck, MailX } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { changerRappel } from "@/app/(eleve)/evenements/actions";
import type { EtatRappel } from "@/lib/evenements";
import { FINE, guillemets, INSECABLE } from "@/lib/typographie";

// Heure d'envoi à Paris, en mono dans l'interface (« 17:30 ») : la même écriture que l'heure du live.
export const heureParis = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" }).format(new Date(iso));

// État d'un rappel « Me rappeler » : il change tout de suite à l'écran, le serveur suit ; en cas de refus (quota du
// jour, live déplacé, moins d'une heure avant), il revient à l'état précédent avec un message.
// Partagé par la vue Liste (bascule) et le menu d'un live du calendrier (case à cocher). `apres` : appelé une fois le
// rappel enregistré (le calendrier recharge ses données : pastille et ligne du même live restent d'accord). Un nouvel
// état venu du serveur remplace l'état affiché, sans remonter le composant (l'annonce reste lue).
export function useRappel({
  evenementId,
  titre,
  etat,
  envoi,
  apres,
}: {
  evenementId: string;
  titre: string;
  etat: EtatRappel;
  envoi: string;
  apres?: () => void;
}) {
  const [confirme, setConfirme] = useState(etat);
  const [etatServeur, setEtatServeur] = useState(etat);
  if (etat !== etatServeur) {
    setEtatServeur(etat);
    setConfirme(etat);
  }
  const [affiche, setAffiche] = useOptimistic(confirme);
  const [enCours, startTransition] = useTransition();
  const [annonce, setAnnonce] = useState("");

  function basculer() {
    if (enCours || (affiche !== "aucun" && affiche !== "prevu")) return;
    const voulu: EtatRappel = affiche === "prevu" ? "aucun" : "prevu";
    startTransition(async () => {
      setAffiche(voulu);
      // Hors ligne ou serveur injoignable : un message, et la bascule revient à son état (fin de la transition).
      const r = await changerRappel({ evenementId, actif: voulu === "prevu" }).catch((erreur: unknown) => {
        console.error(erreur);
        return { ok: false as const, erreur: "Le rappel n’a pas été enregistré. Vérifiez votre connexion puis réessayez." };
      });
      if (!r.ok) {
        toast.error(r.erreur);
        return;
      }
      startTransition(() => setConfirme(r.donnees.etat));
      apres?.();
      setAnnonce(r.donnees.etat === "prevu" ? `Rappel programmé${FINE}: un e-mail partira à ${heureParis(envoi)}.` : `Rappel de ${guillemets(titre)} annulé.`);
    });
  }

  return { affiche, enCours, annonce, basculer };
}

// Note sous les actions d'un live à venir : l'état du rappel s'écrit en mots.
export function NoteRappel({ etat, envoi }: { etat: EtatRappel; envoi: string }) {
  const lien = <>Le lien s’ouvre 15{INSECABLE}min avant</>;
  if (etat === "envoye" || etat === "echec") {
    const Icone = etat === "envoye" ? MailCheck : MailX;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
        <Icone className={etat === "envoye" ? "size-3.5 text-success-text" : "size-3.5 text-error"} strokeWidth={1.75} aria-hidden="true" />
        {etat === "envoye" ? "Rappel envoyé." : "Rappel non envoyé."} {lien}
      </span>
    );
  }
  return (
    <span className="text-xs text-ink-3">
      {etat === "prevu" ? (
        <>
          Rappel par e-mail à <span className="font-medium text-ink-2 tabular-nums">{heureParis(envoi)}</span>
        </>
      ) : (
        lien
      )}
    </span>
  );
}
