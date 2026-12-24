"use client";

import { Check, CircleAlert, Copy } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ErreurExecution } from "@/lib/bac-a-sable/execution";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Pièces communes aux trois bacs à sable : champs de code, en-tête de sortie, bloc de sortie sur la scène, erreurs.

// Champ de code ou de JSON : Textarea en mono, sans correcteur ni majuscule automatique. Au-dessus, le libellé et une
// action facultative (revenir aux données d'origine) ; dessous, l'erreur de saisie, reliée au champ.
export function ChampCode({
  id,
  libelle,
  precision,
  action,
  erreur,
  className,
  ...props
}: Omit<ComponentProps<typeof Textarea>, "id"> & {
  id: string;
  libelle: string;
  precision?: string;
  action?: ReactNode;
  erreur?: { message: string; detail?: string } | null;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {/* Libellé en ligne (pas en flex) : au téléphone, la précision passe à la ligne sous le libellé, sans l'écraser. */}
        <Label htmlFor={id} className="block leading-snug text-ink">
          {libelle}
          {precision ? <span className="ml-2 font-normal text-ink-3">{precision}</span> : null}
        </Label>
        {action}
      </div>
      <Textarea
        id={id}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur ? `${id}-erreur` : undefined}
        className={cn("font-mono text-[0.875rem] leading-[1.6] [tab-size:2]", className)}
        {...props}
      />
      {erreur ? (
        <p id={`${id}-erreur`} className="texte-meta text-error">
          {typographie(erreur.message)}
          {erreur.detail ? <span className="ml-1 font-mono text-xs break-words text-ink-3">{erreur.detail}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

// En-tête d'une sortie : son nom à gauche, l'état (en cours, durée, statut) et les actions à droite.
export function EnteteSortie({ titre, children }: { titre: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="texte-meta flex items-center gap-2 font-semibold text-ink">{titre}</p>
      {children ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{children}</div> : null}
    </div>
  );
}

// « Bon résultat » : retour discret quand la sortie vaut l'attendu ; rien quand elle ne le vaut pas.
export function BonResultat() {
  return (
    <Badge variant="valide">
      <Check strokeWidth={2.25} aria-hidden="true" />
      Bon résultat
    </Badge>
  );
}

// Sortie sur la scène, comme les blocs de code des leçons (noir chaud dans les deux thèmes). Longue : elle défile
// dans sa zone, focusable au clavier ; l'anneau jaune est rentré dans le noir. En sombre, un filet de scène la
// détache de la carte, presque aussi noire qu'elle.
export function BlocSortie({ libelle, children, className }: { libelle: string; children: ReactNode; className?: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={libelle}
      className={cn(
        "anneau-canevas anneau-dedans max-h-[360px] min-h-11 overflow-auto rounded-lg bg-canvas px-4 py-3 dark:border dark:border-canvas-line font-mono text-[0.8125rem] leading-[1.6] break-words whitespace-pre-wrap text-on-canvas",
        className,
      )}
    >
      {children}
    </pre>
  );
}

const NOMS_ERREURS: Record<string, string> = {
  SyntaxError: "Erreur de syntaxe",
  ReferenceError: "Nom inconnu",
  TypeError: "Erreur de type",
  RangeError: "Valeur hors limites",
};

// Piste en français pour les erreurs les plus courantes d'un débutant.
function indice(erreur: ErreurExecution, source: string, mode: "expression" | "code") {
  const { nom, message } = erreur;
  if (nom === "SyntaxError") {
    return /[“”‘’]/.test(source)
      ? `Des guillemets typographiques (“ ” ‘ ’) se sont glissés dans le code${FINE}: remplacez-les par des guillemets droits (" ou ').`
      : "Vérifiez les parenthèses, les accolades, les guillemets et les virgules.";
  }
  if (nom === "ReferenceError") {
    const variable = (/^(\S+) is not defined/.exec(message) ?? /variable: (\S+)/.exec(message) ?? /^(\S+) n'est pas défini/.exec(message))?.[1];
    if (variable === "$json" && mode === "code") return `$json n’existe pas dans ce mode${FINE}: parcourez $input.all(), puis lisez item.json.`;
    if (!variable) return undefined;
    return mode === "expression"
      ? `«${FINE}${variable}${FINE}» n’existe pas ici. Les données se lisent avec $json, par exemple $json.nom.`
      : `«${FINE}${variable}${FINE}» n’existe pas ici${FINE}: déclarez-la avec const ou let, ou vérifiez son orthographe.`;
  }
  if (nom === "TypeError" && /undefined|null/.test(message) && /read|propert/i.test(message)) {
    return `Une valeur est vide (undefined)${FINE}: le champ existe-t-il dans les données${FINE}? Vérifiez son nom, majuscules comprises.`;
  }
  if (/^(fetch|XMLHttpRequest|importScripts|WebSocket)\b/.test(message) || /\b(fetch|XMLHttpRequest)\b.*(not a function|not a constructor)/.test(message)) {
    return `Le bac à sable n’a pas accès au réseau${FINE}: faites cet appel avec le nœud HTTP Request, ou dans un bac «${FINE}Requête HTTP${FINE}».`;
  }
  if (nom === "TypeError" && /is not a function/.test(message)) return "Cette fonction n’existe pas pour ce type de valeur, ou son nom est mal écrit.";
  return undefined;
}

// Erreur d'exécution : un titre en français, le message brut du navigateur (sans la pile) et une piste.
// `role="none"` : la région polie qui l'entoure suffit, un role="alert" répété à chaque frappe serait assourdissant.
export function ErreurSortie({ erreur, source, mode }: { erreur: ErreurExecution; source: string; mode: "expression" | "code" }) {
  if (erreur.bac) {
    return (
      <Alert variant="erreur" role="none">
        <CircleAlert strokeWidth={1.75} aria-hidden="true" />
        {/* Message déjà composé en français (espaces fines comprises) : typographie() abîmerait le code qu'il cite. */}
        <AlertTitle className="font-medium">{erreur.message}</AlertTitle>
      </Alert>
    );
  }
  const piste = indice(erreur, source, mode);
  return (
    <Alert variant="erreur" role="none">
      <CircleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>
        {NOMS_ERREURS[erreur.nom] ?? "Erreur"}
        {erreur.ligne ? <span className="font-normal text-ink-2"> · ligne {erreur.ligne}</span> : null}
      </AlertTitle>
      <AlertDescription className="grid gap-1">
        <code className="font-mono text-[0.8125rem] break-words text-ink">{erreur.message}</code>
        {piste ? <p className="text-[0.875rem]">{piste}</p> : null}
      </AlertDescription>
    </Alert>
  );
}

// Copie une sortie. Retour sur place (coche, « Copié »), annoncé par la région polie ; un toast si la copie échoue.
export function BoutonCopier({ valeur, libelle }: { valeur: string; libelle: string }) {
  const [copie, setCopie] = useState(false);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={libelle}
        className={cn(copie && "text-success-text")}
        onClick={() => {
          const echec = (erreur?: unknown) => {
            if (erreur) console.error("[bac à sable] copie", erreur);
            toast.error("La copie a échoué. Sélectionnez le texte à la main.");
          };
          if (!navigator.clipboard) return echec();
          navigator.clipboard.writeText(valeur).then(() => {
            clearTimeout(minuterie.current);
            setCopie(true);
            minuterie.current = setTimeout(() => setCopie(false), 1600);
          }, echec);
        }}
      >
        {copie ? <Check strokeWidth={2.25} aria-hidden="true" /> : <Copy strokeWidth={1.75} aria-hidden="true" />}
        {copie ? "Copié" : "Copier"}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copie ? "Copié dans le presse-papiers." : ""}
      </span>
    </>
  );
}

// Annonce invisible pour les lecteurs d'écran : une phrase courte à chaque exécution (« 2 items renvoyés. »).
export function Annonce({ children }: { children: ReactNode }) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {children}
    </p>
  );
}
