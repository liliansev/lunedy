"use client";

import { Play, RotateCcw } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Annonce, BlocSortie, BonResultat, BoutonCopier, ChampCode, EnteteSortie, ErreurSortie } from "@/components/bac-a-sable/elements";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { executerCode, type Issue, type LigneConsole, type Tache } from "@/lib/bac-a-sable/execution";
import { egalProfond, formaterJson, lireJson, versItems, type Item } from "@/lib/bac-a-sable/json";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { ConfigCode } from "@/lib/validations/bac-a-sable";

type Etat = { phase: "pret" } | { phase: "en-cours"; precedente: Issue<Item[]> | null } | { phase: "fini"; issue: Issue<Item[]> };

// L'attendu peut s'écrire avec ou sans l'enveloppe { json: … } de chaque item.
function estBon(items: Item[], attendu: unknown) {
  if (attendu === undefined) return false;
  return (
    egalProfond(items, attendu) ||
    egalProfond(
      items.map((i) => i.json),
      attendu,
    )
  );
}

const pluriel = (n: number, mot: string) => `${formaterNombre(n)}${INSECABLE}${mot}${n > 1 ? "s" : ""}`;

// Nœud Code de n8n en mode « Run Once for All Items » : items d'entrée en JSON, code, « Exécuter », console et items
// renvoyés. Le code tourne dans un Worker neuf, arrêté au bout d'une seconde.
export function BacCode({ config }: { config: ConfigCode }) {
  const id = useId();
  const origine = useMemo(() => formaterJson(config.donnees), [config.donnees]);
  const [donnees, setDonnees] = useState(origine);
  const [code, setCode] = useState(config.code);
  const [etat, setEtat] = useState<Etat>({ phase: "pret" });
  const [journal, setJournal] = useState<LigneConsole[]>([]);
  const tache = useRef<Tache<Item[]> | null>(null);
  const champDonnees = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => tache.current?.annuler(), []);

  const lecture = useMemo(() => {
    const json = lireJson(donnees);
    return json.ok ? versItems(json.valeur) : json;
  }, [donnees]);

  function executer() {
    if (!lecture.ok) {
      champDonnees.current?.focus();
      return;
    }
    tache.current?.annuler();
    setJournal([]);
    setEtat((prec) => ({ phase: "en-cours", precedente: prec.phase === "fini" ? prec.issue : prec.phase === "en-cours" ? prec.precedente : null }));
    const t = executerCode(code, lecture.items, (ligne) => setJournal((l) => [...l, ligne]));
    tache.current = t;
    t.promesse.then((issue) => {
      if (!issue) return;
      tache.current = null;
      setEtat({ phase: "fini", issue });
    });
  }

  const enCours = etat.phase === "en-cours";
  const issue = etat.phase === "fini" ? etat.issue : etat.phase === "en-cours" ? etat.precedente : null;
  const sortie = issue?.ok ? issue.resultat : null;
  const bon = sortie !== null && !enCours && estBon(sortie, config.attendu);
  const texteSortie = sortie ? formaterJson(sortie.map((i) => i.json)) : "";

  let annonce = "";
  if (etat.phase === "fini") {
    annonce = etat.issue.ok
      ? `${pluriel(etat.issue.resultat.length, "item")} renvoyé${etat.issue.resultat.length > 1 ? "s" : ""}.${bon ? " Bon résultat." : ""}`
      : `Erreur${FINE}: ${etat.issue.erreur.message}`;
  }

  return (
    <div className="grid gap-4">
      <ChampCode
        ref={champDonnees}
        id={`${id}-donnees`}
        libelle="Items d’entrée"
        precision="JSON, la partie json de chaque item"
        value={donnees}
        onChange={(e) => setDonnees(e.target.value)}
        erreur={lecture.ok ? null : lecture}
        className="max-h-[300px]"
        action={
          donnees !== origine ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDonnees(origine);
                champDonnees.current?.focus();
              }}
            >
              <RotateCcw strokeWidth={1.75} aria-hidden="true" />
              Revenir aux données d’origine
            </Button>
          ) : null
        }
      />
      <ChampCode
        id={`${id}-code`}
        libelle="Code"
        precision="JavaScript"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        submitShortcut="mod+enter"
        onSubmit={() => executer()}
        wrap="off"
        aria-keyshortcuts="Meta+Enter Control+Enter"
        className="min-h-40 max-h-[420px]"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" onClick={executer} chargement={enCours}>
          <Play strokeWidth={1.75} aria-hidden="true" />
          Exécuter
        </Button>
        <span className="texte-meta hidden text-ink-3 pointer-fine:inline">
          ou <kbd className="font-mono text-xs">⌘ Entrée</kbd> / <kbd className="font-mono text-xs">Ctrl Entrée</kbd>
        </span>
      </div>

      {journal.length ? (
        <div className="grid gap-1.5">
          <EnteteSortie
            titre={
              <>
                Console <span className="donnee font-normal text-ink-3">{formaterNombre(journal.length)}</span>
              </>
            }
          />
          <BlocSortie libelle="Console" className="max-h-[220px]">
            <ol className="grid gap-0.5">
              {journal.map((ligne, i) => (
                <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                  <span className={cn("text-on-canvas-2 select-none", ligne.niveau !== "log" && "font-semibold text-on-canvas")}>
                    {ligne.niveau === "warn" ? "attention" : ligne.niveau === "error" ? "erreur" : "›"}
                  </span>
                  <span>{ligne.texte}</span>
                </li>
              ))}
            </ol>
          </BlocSortie>
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <EnteteSortie
          titre={
            <>
              Sortie
              {sortie && !enCours ? <span className="donnee font-normal text-ink-3">{pluriel(sortie.length, "item")}</span> : null}
            </>
          }
        >
          {enCours ? (
            <span className="texte-meta inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Exécution…
            </span>
          ) : issue?.ok ? (
            <span className="donnee text-ink-3">{`${formaterNombre(Math.max(1, Math.round(issue.duree)))}${INSECABLE}ms`}</span>
          ) : null}
          {bon ? <BonResultat /> : null}
          {sortie && !enCours ? <BoutonCopier valeur={texteSortie} libelle="Copier la sortie" /> : null}
        </EnteteSortie>
        <div className={cn("grid transition-opacity duration-150 ease-fil", enCours && issue && "opacity-60")}>
          {!issue ? (
            <p className="texte-meta rounded-lg border border-dashed border-line-strong px-4 py-3 text-ink-3">
              {lecture.ok ? "Exécutez le code pour voir les items renvoyés." : "Corrigez les items d’entrée avant d’exécuter le code."}
            </p>
          ) : issue.ok ? (
            <BlocSortie libelle="Items renvoyés">{texteSortie}</BlocSortie>
          ) : (
            <ErreurSortie erreur={issue.erreur} source={code} mode="code" />
          )}
        </div>
      </div>
      <Annonce>{annonce}</Annonce>
    </div>
  );
}
