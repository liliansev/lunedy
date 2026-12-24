"use client";

import { ChevronDown } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { RETRAIT_CARTE_FICHE } from "@/components/admin/eleves/carte-fiche";
import { buttonVariants } from "@/components/admin/controles";
import { TitreEmoji } from "@/components/titre-emoji";
import { pluriel } from "@/components/eleve/format";
import { pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// `optionnel` : module bonus, hors de la barre de la formation (lib/lecons-comptees.ts)
export type ModuleProgression = { id: string; titre: string; optionnel?: boolean; etats: ("terminee" | "en_cours" | "a_venir")[] };
export type FormationProgression = { id: string; titre: string; brouillon: boolean; modules: ModuleProgression[]; total: number; terminees: number };

// Fiche élève : une formation dépliée à la fois (D-13) ; au départ, la formation suivie (la dernière où l'élève est passé).
type Contexte = { formations: FormationProgression[]; ouverte: string | null; suivie: string | null; ouvrir: (id: string | null) => void };
const ContexteProgression = createContext<Contexte | null>(null);

export function SuiviFormations({ formations, suivie, children }: { formations: FormationProgression[]; suivie: string | null; children: ReactNode }) {
  // Une formation à 0 % reste repliée (D-13) : rien à y lire.
  const depart = formations.find((f) => f.id === suivie && f.terminees + f.modules.flatMap((m) => m.etats).filter((e) => e === "en_cours").length > 0);
  const [ouverte, ouvrir] = useState<string | null>(depart?.id ?? null);
  return <ContexteProgression.Provider value={{ formations, ouverte, suivie, ouvrir }}>{children}</ContexteProgression.Provider>;
}

const valeur = (f: FormationProgression) => (f.total ? Math.round((f.terminees / f.total) * 100) : 0);

// Progression par formation : une ligne par formation (titre, barre, pourcentage), qui se déplie sur ses modules. Une
// seule forme de barre partout : la formation et chacun de ses modules ont la même barre continue (<Progress>, 6 px),
// de la même largeur et sur la même colonne, le nombre à droite sur la même colonne aussi (« 49 % » pour la formation,
// « 3/13 » leçons pour un module). Plus de barre découpée en autant de segments que de leçons : elle changeait de
// dessin à chaque module. Les brouillons (invisibles des élèves) sont repliés en fin de liste : « 2 formations en
// brouillon ».
export function ProgressionFormations() {
  const contexte = useContext(ContexteProgression);
  if (!contexte) return null;
  const { formations } = contexte;

  if (!formations.length) return <p className={cn(LIGNE_VIDE, "border-t border-line")}>Aucune formation ouverte ni commencée</p>;
  const publiees = formations.filter((f) => !f.brouillon);
  const brouillons = formations.filter((f) => f.brouillon);
  // Une formation en brouillon dépliée (c'est la formation suivie) garde son repli ouvert.
  const brouillonOuvert = brouillons.some((f) => f.id === contexte.ouverte);

  return (
    <div className="grid">
      {publiees.length ? (
        <ListeFormations formations={publiees} />
      ) : (
        <p className={cn(LIGNE_VIDE, "border-t border-line")}>Aucune formation publiée ouverte ni commencée</p>
      )}
      {brouillons.length ? (
        <Collapsible defaultOpen={brouillonOuvert} className="border-t border-line">
          <div className={cn(RETRAIT_CARTE_FICHE, "py-1.5")}>
            <CollapsibleTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "group/brouillons -ml-3.5")}>
              {brouillons.length > 1 ? `${brouillons.length} formations en brouillon` : "1 formation en brouillon"}
              <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </CollapsibleTrigger>
          </div>
          <CollapsiblePanel>
            <ListeFormations formations={brouillons} />
          </CollapsiblePanel>
        </Collapsible>
      ) : null}
    </div>
  );
}

const LIGNE_VIDE = cn(RETRAIT_CARTE_FICHE, "py-3.5 text-sm text-ink-3");

// Grille commune à la ligne d'une formation et à celle d'un module : titre, barre, nombre, chevron. Les trois dernières
// colonnes ont la même largeur sur toutes les lignes : les barres tombent l'une sous l'autre. Étroit (téléphone) : le
// titre sur sa ligne (avec le chevron pour une formation), la barre et le nombre dessous.
const GRILLE =
  "grid grid-cols-[minmax(0,1fr)_3.25rem] items-center gap-x-3 gap-y-2 @min-[560px]:grid-cols-[minmax(0,1fr)_minmax(6rem,12.5rem)_3.25rem_1.125rem]";
const BARRE = "col-start-1 row-start-2 @min-[560px]:col-start-2 @min-[560px]:row-start-1";
const NOMBRE = "donnee col-start-2 row-start-2 text-right text-xs @min-[560px]:col-start-3 @min-[560px]:row-start-1";

// `libelle` : ce que la barre dit à un lecteur d'écran (« 3 leçons terminées sur 13 ») ; le nombre affiché à côté est
// alors masqué pour lui.
function Barre({ valeur: v, libelle }: { valeur: number; libelle: string }) {
  return (
    <Progress value={v} aria-label={libelle} getValueLabel={() => libelle} className={BARRE}>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
  );
}

// Les formations se déplient en accordéon, une seule à la fois (partagée avec la liste des brouillons).
function ListeFormations({ formations }: { formations: FormationProgression[] }) {
  const contexte = useContext(ContexteProgression);
  const ouverte = contexte?.ouverte ?? null;
  return (
    <Accordion
      render={<ul />}
      value={ouverte && formations.some((f) => f.id === ouverte) ? [ouverte] : []}
      onValueChange={(valeurs) => contexte?.ouvrir(valeurs[0] ?? null)}
    >
      {formations.map((f) => (
        <LigneFormation key={f.id} f={f} />
      ))}
    </Accordion>
  );
}

function LigneFormation({ f }: { f: FormationProgression }) {
  const v = valeur(f);
  const titre = (
    <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">
      <span className="min-w-0 text-[0.9375rem] font-semibold text-pretty break-words">{f.titre}</span>
      {f.brouillon ? <Badge variant="neutre">Brouillon</Badge> : null}
    </span>
  );

  if (!f.total) {
    return (
      <li className={cn(GRILLE, RETRAIT_CARTE_FICHE, "border-t border-line py-3.5")}>
        {titre}
        <span className="texte-meta col-span-2 col-start-1 row-start-2 text-ink-3 @min-[560px]:col-span-3 @min-[560px]:col-start-2 @min-[560px]:row-start-1 @min-[560px]:text-right">
          Aucune leçon publiée
        </span>
      </li>
    );
  }
  return (
    <AccordionItem value={f.id} render={<li />} className="border-t border-b-0 border-line">
      <AccordionHeader>
        <AccordionTrigger
          className={cn(GRILLE, RETRAIT_CARTE_FICHE, "w-full py-3.5 text-left transition-colors duration-150 ease-fil hover:bg-hover")}
          aria-label={`${f.titre}${f.brouillon ? " (brouillon)" : ""}, ${pourcentage(v)} : ${pluriel(f.terminees, "leçon terminée", "leçons terminées")} sur ${f.total}`}
        >
          {titre}
          <Barre valeur={v} libelle={`${pluriel(f.terminees, "leçon terminée", "leçons terminées")} sur ${f.total}`} />
          <span className={cn(NOMBRE, "text-ink")}>{pourcentage(v)}</span>
          <ChevronDown
            data-chevron
            className="col-start-2 row-start-1 size-[1.125rem] justify-self-end text-ink-3 @min-[560px]:col-start-4"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel>
        <ol className="grid gap-y-3 pt-1 pb-4" aria-label={`Modules de ${f.titre}`}>
          {f.modules.map((m) => {
            const faites = m.etats.filter((e) => e === "terminee").length;
            const total = m.etats.length;
            return (
              <li key={m.id} className={cn(GRILLE, RETRAIT_CARTE_FICHE, "gap-y-1.5 text-sm")}>
                {/* Un titre long passe à la ligne plutôt que d'être coupé ; l'emoji de tête garde sa case (TitreEmoji) */}
                {m.optionnel ? (
                  <span className="col-span-2 col-start-1 row-start-1 flex min-w-0 items-center gap-2 @min-[560px]:col-span-1">
                    <TitreEmoji titre={m.titre} className="min-w-0 text-pretty break-words text-ink-2" />
                    <Badge variant="neutre">Bonus</Badge>
                  </span>
                ) : (
                  <TitreEmoji titre={m.titre} className="col-span-2 col-start-1 row-start-1 min-w-0 text-pretty break-words text-ink-2 @min-[560px]:col-span-1" />
                )}
                <Barre
                  valeur={total ? Math.round((faites / total) * 100) : 0}
                  libelle={`${faites} leçon${faites > 1 ? "s" : ""} terminée${faites > 1 ? "s" : ""} sur ${total}`}
                />
                <span className={cn(NOMBRE, "text-ink-3")} aria-hidden="true">
                  {faites}/{total}
                </span>
              </li>
            );
          })}
        </ol>
      </AccordionPanel>
    </AccordionItem>
  );
}
