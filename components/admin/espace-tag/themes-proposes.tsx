"use client";

import { Check, ChevronDown, MessageSquareText, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { changerTheme } from "@/app/(admin)/admin/groupes/[id]/actions";
import { heureParis, jourSemaine, pluriel } from "@/components/admin/espace-tag/affichage";
import { Button } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre, guillemets, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

type Theme = { id: string; texte: string; auteur: { id: string; nom: string } | null; proposeLe: Date; traiteLe: Date | null };
type Groupe = { live: { id: string; titre: string; debut: Date; fin: Date }; passe: boolean; themes: Theme[] };

// Thèmes proposés par les participants pour les lives du groupe : par live à venir (en cours compris), dans l'ordre où ils
// sont arrivés, puis les lives passés qui en ont reçu, repliés. « Marquer traité » et « Rouvrir » basculent tout de
// suite (optimiste) ; un échec remet la ligne et le dit.
export function ThemesProposes({ aVenir, passes, maintenant }: { aVenir: Groupe[]; passes: Groupe[]; maintenant: Date }) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  const [bascules, basculer] = useOptimistic(new Map<string, boolean>(), (etat, { id, traite }: { id: string; traite: boolean }) => new Map(etat).set(id, traite));

  function changer(id: string, traite: boolean) {
    demarrer(async () => {
      basculer({ id, traite });
      try {
        const r = await changerTheme({ themeId: id, traite });
        if (!r.ok) toast.error(r.erreur);
      } catch (erreur) {
        toast.error(echecAction("groupe d’accès, thèmes proposés", erreur));
      }
      router.refresh();
    });
  }

  if (!aVenir.length && !passes.length) {
    return (
      <EtatVide Icone={MessageSquareText} titre="Aucun live à venir" className="py-8">
        Ils se proposent sous chaque live
      </EtatVide>
    );
  }

  const estTraite = (t: Theme) => bascules.get(t.id) ?? t.traiteLe !== null;

  const groupe = ({ live, passe, themes }: Groupe) => {
    const aTraiter = themes.filter((t) => !estTraite(t)).length;
    const titreId = `themes-live-${live.id}`;
    return (
      <section key={live.id} aria-labelledby={titreId} className="grid border-b border-line last:border-b-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-surface-2 px-4 py-2.5">
          <h3 id={titreId} className="grid min-w-0">
            <span className="donnee text-xs text-ink-2">
              {jourSemaine(live.debut, maintenant)} · {heureParis(live.debut)}
            </span>
            <span className={cn("line-clamp-2 text-sm font-semibold text-pretty", passe ? "text-ink-2" : "text-ink")}>{typographie(live.titre)}</span>
          </h3>
          <span className="texte-meta flex-none text-ink-3">
            {themes.length ? (
              <>
                <span className="donnee text-xs text-ink-2">{formaterNombre(themes.length)}</span> {pluriel(themes.length, "thème")}
                {aTraiter ? (
                  <>
                    {" · "}
                    <span className="donnee text-xs text-ink-2">{formaterNombre(aTraiter)}</span> à traiter
                  </>
                ) : null}
              </>
            ) : (
              "Aucun thème proposé"
            )}
          </span>
        </div>
        {themes.length ? (
          <ul className="grid">
            {themes.map((t) => {
              const traite = estTraite(t);
              const deQui = t.auteur ? `de ${t.auteur.nom}` : "d’un compte supprimé";
              return (
                <li
                  key={t.id}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-line px-4 py-3 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-center",
                    traite && "bg-surface-2/60",
                  )}
                >
                  <div className="grid min-w-0 gap-0.5">
                    <p className={cn("text-[0.9375rem] break-words whitespace-pre-line", traite ? "text-ink-3" : "text-ink")}>{t.texte}</p>
                    <p className="texte-meta flex flex-wrap items-center gap-x-2 text-ink-3">
                      {t.auteur ? (
                        <Link href={`/admin/eleves/${t.auteur.id}`} className="relative cible-tactile font-medium text-ink-2 transition-colors hover:text-accent-text">
                          {t.auteur.nom}
                        </Link>
                      ) : (
                        <span>Compte supprimé</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="donnee text-xs">
                        {jourSemaine(t.proposeLe, maintenant)} · {heureParis(t.proposeLe)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 @min-[640px]:justify-end">
                    {traite ? (
                      <>
                        <Etat ton="neutre">Traité</Etat>
                        <Button variant="ghost" size="sm" onClick={() => changer(t.id, false)} aria-label={`Rouvrir le thème ${deQui}${FINE}: ${guillemets(t.texte.slice(0, 60))}`}>
                          <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                          Rouvrir
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => changer(t.id, true)}
                        aria-label={`Marquer traité le thème ${deQui}${FINE}: ${guillemets(t.texte.slice(0, 60))}`}
                      >
                        <Check strokeWidth={1.75} aria-hidden="true" />
                        Marquer traité
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    );
  };

  return (
    <div className="grid">
      {aVenir.length ? (
        aVenir.map(groupe)
      ) : (
        <p className="texte-meta border-b border-line px-4 py-3 text-ink-3">Aucun live à venir pour ce groupe.</p>
      )}
      {passes.length ? (
        <Collapsible className="grid">
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-ink-2 hover:bg-hover hover:text-ink">
            <span>
              Lives passés <span className="donnee ml-1 text-xs text-ink-3">{formaterNombre(passes.length)}</span>
            </span>
            <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="grid border-t border-line">{passes.map(groupe)}</div>
          </CollapsiblePanel>
        </Collapsible>
      ) : null}
    </div>
  );
}
