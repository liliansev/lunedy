"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { publierVitrineAction } from "@/app/(admin)/admin/offres/actions";
import { useOccupationEtape } from "@/components/admin/offres/etapes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { toastAnnulable } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";

// Étape Publication : le second état de la vente, la vitrine de l'offre dans le catalogue des élèves, par un
// interrupteur enregistré aussitôt (publierVitrineAction). L'interrupteur bascule tout de suite ; un refus le remet en
// place et dit pourquoi. Bascule à effet (les élèves la voient, ou plus) : le toast porte « Annuler » pendant 10 s
// (toastAnnulable), qui rebascule par la même action.
export function PublicationVitrine({ offreId, publiee, adresse }: { offreId: string; publiee: boolean; adresse: string }) {
  const router = useRouter();
  const [valeur, setValeur] = useState(publiee);
  const [enregistree, setEnregistree] = useState(publiee);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Pendant l'enregistrement, on reste sur l'étape : sa réponse (refus compris) s'affiche ici.
  useOccupationEtape(enCours);
  // « Annuler » du toast, appelé après coup : il lit la bascule courante, pas celle du rendu qui l'a créé.
  const basculerRef = useRef<(coche: boolean, annulation?: boolean) => void>(() => {});

  // Valeur enregistrée changée ailleurs (autre onglet, page rafraîchie) : l'interrupteur la suit.
  if (publiee !== enregistree) {
    setEnregistree(publiee);
    setValeur(publiee);
  }

  function basculer(coche: boolean, annulation = false) {
    // Une bascule à la fois : la suivante attend la réponse de la précédente.
    if (enCours) return;
    setErreur(null);
    setValeur(coche);
    demarrer(async () => {
      try {
        const r = await publierVitrineAction({ offreId, publiee: coche });
        if (!r.ok) {
          setValeur(!coche);
          setErreur(r.erreur);
          toast.error(r.erreur);
          return;
        }
        const message = coche
          ? `Vitrine publiée${FINE}: les élèves la voient dans le catalogue.`
          : `Vitrine remise en brouillon${FINE}: les élèves ne la voient plus.`;
        // Une annulation se confirme sans proposer d'annuler l'annulation.
        if (annulation) toast.success(message);
        else toastAnnulable(message, () => basculerRef.current(!coche, true));
        router.refresh();
      } catch (e) {
        const texte = echecAction("offres, publication de la vitrine", e);
        setValeur(!coche);
        setErreur(texte);
        toast.error(texte);
      }
    });
  }
  useEffect(() => {
    basculerRef.current = basculer;
  });

  return (
    <div className="grid min-w-0 flex-[1_1_16rem] gap-3">
      <Field orientation="horizontal" className="gap-3">
        <Switch checked={valeur} onCheckedChange={(coche) => basculer(coche)} aria-busy={enCours || undefined} className="mt-0.5" />
        <FieldContent>
          <FieldLabel className="text-sm font-medium">Vitrine dans le catalogue</FieldLabel>
          <FieldDescription>
            {/* Une ligne (2026-11-13) : l'état et l'adresse ; « Voir la vitrine » est juste à côté */}
            {valeur ? (
              <>
                Publiée à <span className="donnee text-ink-2">{adresse}</span>
              </>
            ) : (
              "Brouillon, vous seul en voyez l’aperçu"
            )}
          </FieldDescription>
        </FieldContent>
      </Field>
      {erreur ? (
        <Alert variant="erreur">
          <CircleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
