"use client";

import { Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { traiterSuggestion } from "@/app/(admin)/admin/sujets/actions";
import { Button } from "@/components/admin/controles";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";

// Une date dite relativement (« il y a 3 jours »), la date complète en infobulle : écrite par la page, côté serveur.
export type Quand = { texte: string; titre: string; iso: string };

export type SujetListe = {
  id: string;
  texte: string;
  auteur: { id: string; nom: string } | null;
  propose: Quand;
  traite: Quand | null;
};

// Liste d'un segment de « Sujets proposés » (2026-11-13, page à part ; avant, une section de Réglages). Une ligne par
// sujet : l'auteur (lien vers sa fiche) et la date, le texte, une seule action. « Marquer comme traité » (ou « Remettre
// à traiter ») retire la ligne tout de suite du segment, comme une correction de livrable ; le toast propose « Annuler »
// pendant 10 s. Un échec remet la ligne et le dit.
export function ListeSujets({ sujets, segment }: { sujets: SujetListe[]; segment: "a-traiter" | "traites" }) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  // Sujets qui viennent de quitter ce segment (bascule en cours ou faite, en attendant la page rafraîchie)
  const [partis, retirer] = useOptimistic(new Set<string>(), (avant, id: string) => new Set(avant).add(id));

  function basculer(sujet: SujetListe, traitee: boolean, annulable = true) {
    demarrer(async () => {
      retirer(sujet.id);
      try {
        const r = await traiterSuggestion({ id: sujet.id, traitee });
        if (!r.ok) toast.error(r.erreur);
        else if (annulable)
          toastAnnulable(traitee ? "Sujet marqué traité." : "Sujet remis à traiter.", () => basculer(sujet, !traitee, false), {
            libelle: "Annuler",
          });
      } catch (erreur) {
        toast.error(echecAction("sujets proposés", erreur));
      }
      router.refresh();
    });
  }

  const visibles = sujets.filter((s) => !partis.has(s.id));
  return (
    <ol aria-label={segment === "a-traiter" ? "Sujets à traiter" : "Sujets traités"}>
      {visibles.map((s) => {
        const auteur = s.auteur?.nom ?? "Ancien élève";
        return (
          <li
            key={s.id}
            className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 border-t border-line px-ligne py-4 first:border-t-0 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-start"
          >
            <div className="grid min-w-0 gap-1">
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                {s.auteur ? (
                  <Link href={`/admin/eleves/${s.auteur.id}`} className="relative cible-tactile text-sm font-medium transition-colors hover:text-accent-text">
                    {s.auteur.nom}
                  </Link>
                ) : (
                  <span className="text-sm font-medium text-ink-2">{auteur}</span>
                )}
                {s.traite ? (
                  <time dateTime={s.traite.iso} title={s.traite.titre} className="texte-meta text-ink-3">
                    traité {s.traite.texte}
                  </time>
                ) : (
                  <time dateTime={s.propose.iso} title={s.propose.titre} className="texte-meta text-ink-3">
                    proposé {s.propose.texte}
                  </time>
                )}
              </p>
              <p className="max-w-texte text-base break-words whitespace-pre-line text-pretty text-ink">{s.texte}</p>
            </div>
            {segment === "a-traiter" ? (
              <Button variant="outline" size="sm" onClick={() => basculer(s, true)} aria-label={`Marquer comme traité${FINE}: sujet de ${auteur}`}>
                <Check strokeWidth={1.75} aria-hidden="true" />
                Marquer comme traité
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => basculer(s, false)} aria-label={`Remettre à traiter${FINE}: sujet de ${auteur}`}>
                <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                Remettre à traiter
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
