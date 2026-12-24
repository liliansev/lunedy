"use client";

import { ArrowDownToLine, ArrowRight, CornerDownRight } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { designationModule, nomModule } from "@/components/admin/constructeur/numero";
import { guillemets } from "@/lib/typographie";

// Plan de la formation tel que le constructeur l'affiche : modules dans l'ordre, et leurs leçons.
export type PlanModule = { id: string; titre: string; optionnel: boolean; numero: number; lecons: { id: string; titre: string }[] };

// Ce qu'on déplace : une leçon (vers un module et une place), ou un module (vers une place dans la formation).
export type ObjetDeplace = { genre: "lecon"; id: string; titre: string; moduleId: string } | { genre: "module"; id: string; titre: string };

// Destination choisie : `moduleId` (leçon seulement) et la position de 1 en tête, dans la liste sans l'objet déplacé.
export type Destination = { moduleId?: string; position: number };

// « Déplacer vers… » (menus d'une leçon et d'un module) : une liste où l'on tape le nom d'un module ou d'une leçon, puis
// Entrée. Pour une leçon, chaque module offre « En tête du module » puis « Après « leçon » » ; pour un module, « En tête de
// la formation » puis « Après « module » ». La place actuelle n'est pas proposée.
export function FenetreDeplacer({
  objet,
  plan,
  onChoisir,
  onFermer,
}: {
  objet: ObjetDeplace | null;
  plan: PlanModule[];
  onChoisir: (destination: Destination) => void;
  onFermer: () => void;
}) {
  return (
    <Dialog open={objet !== null} onOpenChange={(ouvert) => (ouvert ? undefined : onFermer())}>
      <DialogContent className="top-[max(12px,8dvh)] max-h-[min(640px,calc(100dvh-max(12px,8dvh)-12px))] w-[min(600px,calc(100%-24px))] translate-y-0 grid-rows-[auto_minmax(0,1fr)] min-[880px]:top-[14dvh]">
        {objet ? <Choix objet={objet} plan={plan} onChoisir={onChoisir} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Choix({ objet, plan, onChoisir }: { objet: ObjetDeplace; plan: PlanModule[]; onChoisir: (destination: Destination) => void }) {
  const titre = objet.genre === "lecon" ? "Déplacer la leçon" : "Déplacer le module";
  return (
    <>
      <div className="grid gap-0.5 px-4 pt-4">
        <DialogTitle className="titre-carte">
          {titre} {guillemets(objet.titre)}
        </DialogTitle>
        <DialogDescription className="texte-meta text-ink-3">Tapez le nom d’un module ou d’une leçon</DialogDescription>
      </div>
      <Command loop autoHighlight filter="contains" className="min-h-0 rounded-none bg-transparent p-2">
        <CommandInput aria-label={titre} placeholder="Module ou leçon" autoComplete="off" spellCheck={false} />
        <CommandEmpty className="py-6 text-center empty:py-0">{(etat) => (etat.empty ? "Aucun module ni aucune leçon ne correspond" : null)}</CommandEmpty>
        <CommandList aria-label="Places possibles" className="max-h-none min-h-0 flex-1">
          {objet.genre === "lecon" ? (
            <PlacesLecon objet={objet} plan={plan} onChoisir={onChoisir} />
          ) : (
            <PlacesModule objet={objet} plan={plan} onChoisir={onChoisir} />
          )}
        </CommandList>
      </Command>
    </>
  );
}

const ITEM = "items-start gap-2.5 rounded-[10px] px-2.5 py-2";

function PlacesLecon({
  objet,
  plan,
  onChoisir,
}: {
  objet: Extract<ObjetDeplace, { genre: "lecon" }>;
  plan: PlanModule[];
  onChoisir: (d: Destination) => void;
}) {
  return plan.map((m) => {
    const autres = m.lecons.filter((l) => l.id !== objet.id);
    // Place actuelle : l'index de la leçon dans son module ; elle n'est pas proposée (rien ne bougerait).
    const actuelle = m.id === objet.moduleId ? m.lecons.findIndex((l) => l.id === objet.id) : -1;
    const nom = nomModule(m.titre, m.numero, m.optionnel);
    return (
      <CommandGroup key={m.id}>
        <CommandGroupLabel>{nom}</CommandGroupLabel>
        {actuelle !== 0 ? (
          <CommandItem
            value={`${m.id}:debut`}
            label="En tête du module"
            keywords={[m.titre, designationModule(m.numero, m.optionnel)]}
            onSelect={() => onChoisir({ moduleId: m.id, position: 1 })}
            className={ITEM}
          >
            <ArrowDownToLine className="mt-0.5 rotate-180" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 flex-1">En tête du module</span>
          </CommandItem>
        ) : null}
        {autres.map((l, i) =>
          actuelle === i + 1 ? null : (
            <CommandItem
              key={l.id}
              value={`${m.id}:apres:${l.id}`}
              label={`Après ${l.titre}`}
              keywords={[m.titre]}
              onSelect={() => onChoisir({ moduleId: m.id, position: i + 2 })}
              className={ITEM}
            >
              <CornerDownRight className="mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                Après <span className="text-ink">{guillemets(l.titre)}</span>
              </span>
            </CommandItem>
          ),
        )}
      </CommandGroup>
    );
  });
}

function PlacesModule({
  objet,
  plan,
  onChoisir,
}: {
  objet: Extract<ObjetDeplace, { genre: "module" }>;
  plan: PlanModule[];
  onChoisir: (d: Destination) => void;
}) {
  const actuelle = plan.findIndex((m) => m.id === objet.id);
  const autres = plan.filter((m) => m.id !== objet.id);
  return (
    <CommandGroup>
      <CommandGroupLabel>Place dans la formation</CommandGroupLabel>
      {actuelle !== 0 ? (
        <CommandItem value="debut" label="En tête de la formation" keywords={["début", "premier"]} onSelect={() => onChoisir({ position: 1 })} className={ITEM}>
          <ArrowDownToLine className="mt-0.5 rotate-180" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1">En tête de la formation</span>
        </CommandItem>
      ) : null}
      {autres.map((m, i) =>
        actuelle === i + 1 ? null : (
          <CommandItem key={m.id} value={`apres:${m.id}`} label={`Après ${m.titre}`} onSelect={() => onChoisir({ position: i + 2 })} className={ITEM}>
            <ArrowRight className="mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              Après <span className="text-ink">{guillemets(m.titre)}</span>
            </span>
          </CommandItem>
        ),
      )}
    </CommandGroup>
  );
}
