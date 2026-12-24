"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { BlocSortie, BonResultat, ChampCode, EnteteSortie, ErreurSortie } from "@/components/bac-a-sable/elements";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { evaluerExpression, type GenreValeur, type Issue, type ResultatExpression } from "@/lib/bac-a-sable/execution";
import { egalProfond, formaterJson, lireJson, versItems } from "@/lib/bac-a-sable/json";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { ConfigExpression } from "@/lib/validations/bac-a-sable";

// Délai après la dernière frappe avant de recalculer, comme l'aperçu de n8n.
const DELAI_FRAPPE = 300;

const GENRES: Record<GenreValeur, string> = {
  texte: "Texte",
  nombre: "Nombre",
  booleen: "Booléen",
  objet: "Objet",
  tableau: "Tableau",
  null: "Null",
  vide: "Undefined",
  date: "Date",
  fonction: "Fonction",
};

function estBon(resultat: ResultatExpression, attendu: unknown) {
  if (attendu === undefined) return false;
  return egalProfond(resultat.valeur, attendu) || (typeof attendu === "string" && resultat.texte === attendu);
}

// Expression n8n : données d'entrée en JSON (modifiables), un champ avec des {{ }} et le résultat recalculé en direct
// dans un Worker (la même boucle infinie qu'en code s'arrête au bout d'une seconde).
export function BacExpression({ config }: { config: ConfigExpression }) {
  const id = useId();
  const origine = useMemo(() => formaterJson(config.donnees), [config.donnees]);
  const [donnees, setDonnees] = useState(origine);
  const [expression, setExpression] = useState(config.expression);
  const [sortie, setSortie] = useState<{ cle: string; issue: Issue<ResultatExpression> } | null>(null);
  const premiere = useRef(true);
  const champDonnees = useRef<HTMLTextAreaElement>(null);

  const lecture = useMemo(() => {
    const json = lireJson(donnees);
    return json.ok ? versItems(json.valeur) : json;
  }, [donnees]);
  const cle = `${donnees}\u0000${expression}`;
  const enCours = lecture.ok && sortie?.cle !== cle;

  useEffect(() => {
    if (!lecture.ok) return;
    let tache: ReturnType<typeof evaluerExpression> | null = null;
    const minuterie = setTimeout(
      () => {
        tache = evaluerExpression(expression, lecture.items);
        tache.promesse.then((issue) => {
          if (issue) setSortie({ cle, issue });
        });
      },
      premiere.current ? 0 : DELAI_FRAPPE,
    );
    premiere.current = false;
    return () => {
      clearTimeout(minuterie);
      tache?.annuler();
    };
  }, [cle, lecture, expression]);

  const issue = sortie?.issue;
  const resultat = issue?.ok ? issue.resultat : null;
  const bon = resultat !== null && !enCours && estBon(resultat, config.attendu);

  return (
    <div className="grid gap-4">
      <ChampCode
        ref={champDonnees}
        id={`${id}-donnees`}
        libelle="Données d’entrée"
        precision="JSON, comme $json"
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
        id={`${id}-expression`}
        libelle="Expression"
        precision="du texte et des {{ }}"
        value={expression}
        onChange={(e) => setExpression(e.target.value)}
        placeholder="Bonjour {{ $json.prenom }}"
        className="max-h-[200px]"
      />

      <div className="grid gap-1.5">
        <EnteteSortie
          titre={
            <>
              Résultat
              {resultat?.seule && !enCours ? <span className="font-normal text-ink-3">{GENRES[resultat.genre]}</span> : null}
            </>
          }
        >
          {enCours ? (
            <span className="texte-meta inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Calcul…
            </span>
          ) : null}
          {bon ? <BonResultat /> : null}
        </EnteteSortie>
        <div aria-live="polite" aria-busy={enCours} className={cn("grid gap-1.5 transition-opacity duration-150 ease-fil", enCours && sortie && "opacity-60")}>
          {!lecture.ok ? (
            <p className="texte-meta rounded-lg border border-dashed border-line-strong px-4 py-3 text-ink-3">Corrigez les données d’entrée pour voir le résultat.</p>
          ) : !issue ? (
            <BlocSortie libelle="Résultat de l’expression">
              <span className="text-on-canvas-2">…</span>
            </BlocSortie>
          ) : issue.ok ? (
            <>
              <BlocSortie libelle="Résultat de l’expression">
                {issue.resultat.genre === "texte" && issue.resultat.texte === "" ? (
                  <span className="text-on-canvas-2">(texte vide)</span>
                ) : issue.resultat.genre === "vide" ? (
                  <span className="text-on-canvas-2">undefined</span>
                ) : (
                  issue.resultat.texte
                )}
              </BlocSortie>
              <Pistes resultat={issue.resultat} />
            </>
          ) : (
            <ErreurSortie erreur={issue.erreur} source={expression} mode="expression" />
          )}
          {bon ? <span className="sr-only">Bon résultat.</span> : null}
        </div>
      </div>
    </div>
  );
}

// Pistes sous un résultat qui surprend : une valeur vide (champ mal nommé), une fonction sans ses parenthèses.
function Pistes({ resultat }: { resultat: ResultatExpression }) {
  const pistes: string[] = [];
  if (resultat.genre === "fonction") pistes.push(`C’est une fonction${FINE}: il manque sans doute les parenthèses, par exemple toLowerCase() et non toLowerCase.`);
  if (resultat.seule && resultat.genre === "vide") pistes.push(`La valeur est vide (undefined)${FINE}: le champ existe-t-il dans les données${FINE}? Vérifiez son nom, majuscules comprises.`);
  if (!resultat.seule && resultat.vides.length) {
    pistes.push(`${resultat.vides.map((v) => `{{ ${v} }}`).join(", ")} ${resultat.vides.length > 1 ? "valent" : "vaut"} undefined${FINE}: le champ existe-t-il${FINE}?`);
  }
  if (!pistes.length) return null;
  return (
    <ul className="texte-meta grid gap-1 text-ink-2">
      {pistes.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  );
}
