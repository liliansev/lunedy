"use client";

import { ChevronDown, FlaskConical, RotateCcw } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { BacCode } from "@/components/bac-a-sable/bac-code";
import { BacExpression } from "@/components/bac-a-sable/bac-expression";
import { BacHttp } from "@/components/bac-a-sable/bac-http";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FINE } from "@/lib/typographie";
import type { ConfigBacASable, TypeBacASable } from "@/lib/validations/bac-a-sable";

const LIBELLES: Record<TypeBacASable, string> = {
  expression: "Expression n8n",
  code: "Code JavaScript",
  http: "Requête HTTP",
};

const Code = ({ children }: { children: ReactNode }) => <code className="font-mono text-[0.75rem] text-ink-2">{children}</code>;

// Aide sous chaque bac à sable : ce qu'il imite, et en quoi il diffère de n8n. Repliée derrière « En savoir plus » : trois
// ou quatre lignes toujours ouvertes sous chaque bac pesaient plus que sa consigne (2026-11-13).
const AIDES: Record<TypeBacASable, ReactNode> = {
  expression: (
    <>
      Proche de l’éditeur d’expressions de n8n, sans être identique. Disponibles{FINE}: <Code>$json</Code>, <Code>$input.item.json</Code>,{" "}
      <Code>$input.first()</Code>, <Code>$input.last()</Code>, <Code>$input.all()</Code>, <Code>$now</Code> et <Code>$today</Code> (des dates JavaScript ici,
      des objets Luxon dans n8n), et des fonctions comme <Code>toTitleCase()</Code>, <Code>isEmpty()</Code>, <Code>first()</Code> ou <Code>sum()</Code>.
    </>
  ),
  code: (
    <>
      Comme le nœud Code de n8n en mode «{FINE}Run Once for All Items{FINE}»{FINE}: lisez les items avec <Code>$input.all()</Code> (ou <Code>items</Code>) et
      renvoyez une liste <Code>[{"{ json: { … } }"}]</Code>. Ici, pas d’accès au réseau, et une seconde au plus par exécution.
    </>
  ),
  http: (
    <>
      Comme le nœud HTTP Request de n8n, mais l’appel part de votre navigateur{FINE}: certaines API le refusent, alors qu’elles répondent à n8n. N’y mettez
      jamais de clé d’API.
    </>
  ),
};

// Bac à sable glissé dans une leçon (bloc ```bac-a-sable du Markdown) : tout s'exécute dans le navigateur de l'élève.
// Carte claire posée dans le texte (filet et ombre de repos, coins de panneau) : en-tête avec le titre, le genre de bac en
// ligne de méta dessous (2026-11-13 ; avant, en surtitre au-dessus du titre) et « Recommencer », consigne, le bac
// lui-même, puis l'aide repliée sur papier gris. « Recommencer » remonte le bac :
// tout revient à l'état d'origine. La carte est un conteneur (@container/bac) : ses rangées se règlent sur sa largeur.
// Pas de ligatures en mono : JetBrains Mono afficherait « https:// » ou « => » autrement que ce que l'élève tape.
export function BacASable({ config, consigne }: { config: ConfigBacASable; consigne?: ReactNode }) {
  const idTitre = useId();
  const [tour, setTour] = useState(0);
  const libelle = LIBELLES[config.type];

  return (
    <section
      aria-labelledby={idTitre}
      className="@container/bac grid min-w-0 overflow-hidden rounded-panneau border border-line bg-surface leading-normal text-ink shadow-repos [&_.font-mono]:[font-variant-ligatures:none]"
    >
      <div className="flex items-start justify-between gap-x-3 px-bloc pt-bloc">
        <div className="grid min-w-0 gap-0.5">
          {config.titre ? (
            <h3 id={idTitre} className="titre-carte text-balance text-ink">
              {config.titre}
            </h3>
          ) : (
            <h3 id={idTitre} className="sr-only">
              Bac à sable{FINE}: {libelle}
            </h3>
          )}
          <p className="texte-meta flex items-center gap-1.5 text-ink-3">
            <FlaskConical className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Bac à sable · {libelle}
          </p>
        </div>
        {/* Carte étroite (téléphone) : l'icône seule, pour rester sur la ligne du titre ; le nom reste lu. */}
        <Button type="button" variant="ghost" size="sm" className="-mr-2 -mt-1" onClick={() => setTour((t) => t + 1)}>
          <RotateCcw strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only @min-[460px]/bac:not-sr-only">Recommencer</span>
        </Button>
      </div>
      {consigne ? <div className="grid gap-2 px-bloc pt-2 text-[0.9375rem] leading-[1.6] text-ink-2">{consigne}</div> : null}
      <div className="px-bloc pt-4 pb-bloc">
        {config.type === "expression" ? (
          <BacExpression key={tour} config={config} />
        ) : config.type === "code" ? (
          <BacCode key={tour} config={config} />
        ) : (
          <BacHttp key={tour} config={config} />
        )}
      </div>
      <Collapsible className="border-t border-line bg-surface-2">
        <CollapsibleTrigger className="flex min-h-10 w-full items-center justify-between gap-2 px-bloc text-left texte-meta font-medium text-ink-2 hover:text-ink">
          En savoir plus sur ce bac à sable
          <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <p className="texte-meta px-bloc pb-3 text-ink-3">
            <span className="block max-w-texte">{AIDES[config.type]}</span>
          </p>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
}
