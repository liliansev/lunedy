import { CalendarClock } from "lucide-react";
import { FormulaireSujet } from "@/components/eleve/espace-offre/formulaire-sujet";
import { dateCourte, heure } from "@/components/eleve/format";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { cardVariants } from "@/components/ui/card";
import type { SujetEspace } from "@/lib/espace-offre";
import { cn } from "@/lib/utils";

// Carte « Votre sujet de projet » de l'espace d'un tag qui en demande un (Tag.sujetProjet) : la date limite (heure de
// Paris, en une ligne sous le titre : « À déposer avant le 9 nov. à 23:59. »), la consigne de l'équipe (Markdown, rendu comme une leçon), puis le statut, le retour de l'équipe et le texte
// (FormulaireSujet). L'ancre #sujet y mène depuis la carte de l'accueil.
export function CarteSujet({ cle, sujet, className }: { cle: string; sujet: SujetEspace; className?: string }) {
  return (
    <section id="sujet" aria-labelledby="titre-sujet" className={cn(cardVariants(), "scroll-mt-24 gap-4 px-5 pt-[18px] pb-5", className)}>
      <div className="grid gap-1.5">
        <h2 id="titre-sujet" className="titre-section">
          Votre sujet de projet
        </h2>
        {sujet.avant ? (
          <p className="texte-meta flex items-start gap-2 text-ink-2">
            <CalendarClock className="mt-px size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0">
              {sujet.depasse ? "Date limite passée depuis le " : "À déposer avant le "}
              <span className="font-semibold whitespace-nowrap text-ink">
                {dateCourte(sujet.avant)} à <span className="donnee">{heure(sujet.avant)}</span>
              </span>
              .
            </span>
          </p>
        ) : null}
      </div>
      {sujet.consigne ? (
        <div className="rounded-controle bg-surface-2 px-4 py-3.5 text-[0.9375rem] dark:bg-hover/60 [&>div>:first-child]:mt-0">
          <ContenuMarkdown source={sujet.consigne} />
        </div>
      ) : null}
      <FormulaireSujet cle={cle} sujet={sujet.sujet} modifiable={sujet.modifiable} depasse={sujet.depasse} />
    </section>
  );
}
