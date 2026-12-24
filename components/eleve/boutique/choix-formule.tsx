"use client";

import { ArrowRight, Lock, TicketPercent } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { FormuleAffichee } from "@/components/eleve/boutique/format-offre";
import { buttonVariants } from "@/components/ui/button";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Spinner } from "@/components/ui/spinner";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Choix de la formule sur la vitrine : une ligne par formule (nom, prix en Inter à chiffres tabulaires, ce qu'elle implique pour l'accès), la
// première choisie d'avance, puis « Continuer vers le paiement ». Le bouton est un lien vers /acheter/<formule> (route
// serveur qui vérifie tout et renvoie vers la page de paiement, Creem ou Stripe selon la formule) : une vraie navigation,
// pas une transition du routeur. Pendant le départ, l'anneau remplace le cadenas ; revenu par « Précédent », le bouton se
// rétablit. `titreId` : le titre de la carte, qui nomme le groupe. Une formule `indisponible` (essai déjà pris) reste
// lisible mais ne se choisit pas ; la première formule disponible est choisie d'avance. `bloque` : rien ne peut partir
// vers le paiement (aperçu d'un admin, aucune formule disponible) ; ce message remplace le bouton. Une seule formule :
// une ligne de récapitulatif, sans bouton radio (rien à choisir), sauf `resume={false}` quand la carte dit déjà son prix
// en grand (vitrine, refonte du 2026-12-06).
export function ChoixFormule({
  formules,
  titreId,
  bloque,
  resume = true,
}: {
  formules: FormuleAffichee[];
  titreId: string;
  bloque?: ReactNode;
  resume?: boolean;
}) {
  const [choix, setChoix] = useState(formules.find((f) => !f.indisponible)?.id ?? "");
  const [depart, setDepart] = useState(false);

  useEffect(() => {
    const retour = (evenement: PageTransitionEvent) => {
      if (evenement.persisted) setDepart(false);
    };
    window.addEventListener("pageshow", retour);
    return () => window.removeEventListener("pageshow", retour);
  }, []);

  if (!formules.length) return null;
  const seule = formules.length === 1 ? formules[0] : null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {seule ? (
        resume ? (
          <div
            className={cn(
              "grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-lg border border-line-strong px-3.5 py-3",
              seule.indisponible ? "bg-surface-2" : "bg-surface",
            )}
          >
            <span className={cn("titre-carte", seule.indisponible ? "text-ink-3" : "text-ink")}>{seule.titre}</span>
            <span className={cn("titre-carte text-right whitespace-nowrap tabular-nums", seule.indisponible ? "text-ink-3" : "text-ink")}>
              <span aria-hidden="true">{seule.prix}</span>
              <span className="sr-only">, {seule.prixLu}.</span>
            </span>
            {seule.indisponible ? (
              <span className="texte-meta col-span-2 font-medium text-pretty text-ink-2">{seule.indisponible}</span>
            ) : (
              <span className="texte-meta col-span-2 text-pretty text-ink-3">{seule.detail}</span>
            )}
          </div>
        ) : null
      ) : (
        <RadioGroup value={choix} onValueChange={(valeur) => valeur && setChoix(valeur)} aria-labelledby={titreId} className="gap-2">
          {formules.map((formule) => (
            <label
              key={formule.id}
              className={cn(
                "grid min-h-12 grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-lg border border-line-strong bg-surface px-3.5 py-3 transition-[border-color,background-color] duration-150 ease-fil",
                formule.indisponible
                  ? "cursor-not-allowed bg-surface-2"
                  : "cursor-pointer hover:border-control has-data-[checked]:border-cta has-data-[checked]:shadow-[inset_0_0_0_1px_var(--cta)]",
              )}
            >
              <Radio value={formule.id} disabled={formule.indisponible !== null} className="mt-[3px]" />
              <span className={cn("titre-carte", formule.indisponible ? "text-ink-3" : "text-ink")}>{formule.titre}</span>
              <span className={cn("titre-carte text-right whitespace-nowrap tabular-nums", formule.indisponible ? "text-ink-3" : "text-ink")}>
                <span aria-hidden="true">{formule.prix}</span>
                <span className="sr-only">, {formule.prixLu}.</span>
              </span>
              {formule.indisponible ? (
                <span className="texte-meta col-span-2 col-start-2 font-medium text-pretty text-ink-2">{formule.indisponible}</span>
              ) : (
                <span className="texte-meta col-span-2 col-start-2 text-pretty text-ink-3">{formule.detail}</span>
              )}
            </label>
          ))}
        </RadioGroup>
      )}

      {bloque ?? (
        <>
          <p className="texte-meta flex items-start gap-2 text-ink-2">
            <TicketPercent className="mt-px size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            <span>Un code promo{FINE}? Vous le saisirez à l’étape suivante, sur la page de paiement.</span>
          </p>
          <BoutonPaiement choix={choix} depart={depart} partir={() => setDepart(true)} />
        </>
      )}
    </div>
  );
}

// « Continuer vers le paiement » : un lien vers /acheter/<formule>. Un second clic pendant le départ ne repart pas.
function BoutonPaiement({ choix, depart, partir }: { choix: string; depart: boolean; partir: () => void }) {
  return (
    <>
      <a
        href={`/acheter/${encodeURIComponent(choix)}`}
        aria-busy={depart || undefined}
        onClick={(evenement) => {
          if (depart) evenement.preventDefault();
          else partir();
        }}
        className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-12 w-full py-2 text-center whitespace-normal")}
      >
        {depart ? <Spinner data-icon="inline-start" /> : <Lock data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />}
        Continuer vers le paiement
        {/* Sous 380 px, la flèche part : le libellé tient alors sur une ligne à 360 px. */}
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" className="max-[380px]:hidden" />
      </a>
      <p className="texte-meta text-center text-pretty text-ink-3">Paiement sécurisé. Vous revenez ensuite dans votre espace, accès ouvert.</p>
    </>
  );
}
