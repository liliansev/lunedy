"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { enregistrerAutoEvaluationAction } from "@/app/(eleve)/parcours/epreuve-actions";
import { dateCourte, heure } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import { echecAction } from "@/lib/action-echouee";
import { dansEchelle, libelleNote, type NiveauEchelle, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { typographie } from "@/lib/typographie";

// Auto-évaluation facultative du candidat avant son passage, sur la grille de l'épreuve : pour chaque critère, un niveau
// de l'échelle du jury, sans observation. Une compétence à la fois, repliée avec son compte ; chaque note s'enregistre
// seule, modifiable jusqu'au début du passage. Le jury la voit en regard de ses propres notes.

export type CompetenceAutoEvaluation = { id: string; code: string; intitule: string; criteres: { id: string; texte: string }[] };

// Les noms de l'échelle s'écrivent dans le contrôle quand ils tiennent sur une ligne à 393 px ; « Partiellement acquis »,
// de l'échelle par défaut, y devient « En partie ». Sinon le contrôle ne porte que les notes, et le nom de la note choisie
// se lit dessous.
const NOMS_AU_PLUS = 28;
const court = (libelle: string) => (libelle === "Partiellement acquis" ? "En partie" : libelle);

type Valeurs = { notes: Record<string, ValeurNote | undefined> };
type EtatEnregistrement = { cle: "vide" | "en_cours" | "enregistre" | "echec"; le: Date | null; erreur?: string };

const remplies = (notes: Valeurs["notes"]) =>
  Object.fromEntries(Object.entries(notes).filter((e): e is [string, ValeurNote] => e[1] !== undefined)) as Record<string, ValeurNote>;

export function AutoEvaluation({
  inscriptionId,
  passageId,
  competences,
  echelle,
  initiales,
  enregistreLe,
}: {
  inscriptionId: string;
  passageId: string;
  competences: CompetenceAutoEvaluation[];
  echelle: readonly NiveauEchelle[];
  initiales: Record<string, ValeurNote>;
  enregistreLe: Date | null;
}) {
  const form = useForm<Valeurs>({ defaultValues: { notes: initiales } });
  const notes = useWatch({ control: form.control, name: "notes" });
  const noms = echelle.reduce((n, e) => n + court(e.libelle).length, 0) <= NOMS_AU_PLUS;
  const [etat, setEtat] = useState<EtatEnregistrement>({ cle: enregistreLe ? "enregistre" : "vide", le: enregistreLe });
  // Seule la première compétence à noter s'ouvre d'elle-même
  const [premiere] = useState(() => competences.findIndex((c) => c.criteres.some((cr) => initiales[cr.id] === undefined)));
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const demande = useRef(0);

  const enregistrer = useCallback(async () => {
    clearTimeout(minuteur.current);
    minuteur.current = undefined;
    const numero = ++demande.current;
    setEtat((e) => ({ ...e, cle: "en_cours" }));
    const r = await enregistrerAutoEvaluationAction({ inscriptionId, passageId, notes: remplies(form.getValues("notes")) }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("parcours, auto-évaluation", e),
    }));
    // Une note posée depuis relance un enregistrement : seule la dernière réponse compte
    if (numero !== demande.current || minuteur.current) return;
    setEtat((e) => (r.ok ? { cle: "enregistre", le: new Date(r.donnees.enregistreLe) } : { ...e, cle: "echec", erreur: r.erreur }));
  }, [form, inscriptionId, passageId]);

  // Chaque note s'enregistre seule, une demi-seconde après la dernière ; une page quittée avant envoie ce qui attend
  function planifier() {
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(enregistrer, 600);
  }
  useEffect(
    () => () => {
      if (minuteur.current) void enregistrer();
    },
    [enregistrer],
  );

  return (
    <Card className="gap-4 overflow-hidden p-0">
      <div className="grid gap-1 px-4 pt-4 sm:px-6 sm:pt-5">
        <h2 className="titre-carte">Votre auto-évaluation</h2>
        <p className="texte-meta text-ink-3">Facultative, le jury la voit</p>
      </div>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="grid @container">
        {competences.map((c, i) => {
          const faits = c.criteres.filter((cr) => notes?.[cr.id] !== undefined).length;
          return (
            <details key={c.id} open={i === premiere} className="group/competence border-t border-line">
              <summary className="anneau-dedans flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 hover:bg-hover sm:px-6 [&::-webkit-details-marker]:hidden">
                <h3 className="min-w-0 flex-1 text-[0.9375rem] leading-snug font-semibold text-pretty text-ink">{typographie(c.intitule)}</h3>
                {faits === c.criteres.length ? (
                  <Etat ton="succes">Fait</Etat>
                ) : (
                  <span className="texte-meta flex-none text-ink-3 tabular-nums">
                    {faits} sur {c.criteres.length}
                  </span>
                )}
                <ChevronDown
                  className="size-4 flex-none text-ink-3 transition-transform duration-150 group-open/competence:rotate-180"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </summary>
              <ul className="grid px-4 pb-2 sm:px-6">
                {c.criteres.map((cr) => (
                  <li
                    key={cr.id}
                    className="grid gap-2 border-t border-line py-3 first:border-t-0 @min-[620px]:grid-cols-[minmax(0,1fr)_auto] @min-[620px]:items-center @min-[620px]:gap-6"
                  >
                    <p id={`critere-${cr.id}`} className="text-[0.9375rem] leading-snug text-pretty text-ink-2">
                      {typographie(cr.texte)}
                    </p>
                    <Controller
                      control={form.control}
                      name={`notes.${cr.id}`}
                      render={({ field }) => (
                        <div className="grid gap-1">
                          <SegmentedControl
                            aria-labelledby={`critere-${cr.id}`}
                            value={field.value === undefined ? null : String(field.value)}
                            onValueChange={(v) => {
                              const note = Number(v);
                              if (v === null || !dansEchelle(note, echelle)) return;
                              field.onChange(note);
                              planifier();
                            }}
                            largeur="pleine"
                            className="@min-[620px]:w-auto"
                          >
                            <SegmentedControlIndicator />
                            {echelle.map((choix) => (
                              <SegmentedControlItem
                                key={choix.valeur}
                                value={String(choix.valeur)}
                                aria-label={noms ? undefined : `${choix.valeur}, ${choix.libelle}`}
                              >
                                {noms ? court(choix.libelle) : choix.valeur}
                              </SegmentedControlItem>
                            ))}
                          </SegmentedControl>
                          {noms ? null : (
                            <span aria-hidden="true" className="texte-meta text-ink-3">
                              {field.value === undefined ? "Pas encore noté" : libelleNote(field.value, echelle)}
                            </span>
                          )}
                        </div>
                      )}
                    />
                  </li>
                ))}
              </ul>
            </details>
          );
        })}

        <div className="flex min-h-12 items-center gap-3 border-t border-line px-4 py-2 sm:px-6" aria-live="polite">
          {etat.cle === "echec" ? (
            <>
              <p className="texte-meta min-w-0 flex-1 text-error">{etat.erreur}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void enregistrer()}>
                Réessayer
              </Button>
            </>
          ) : (
            <p className="texte-meta text-ink-3">
              {etat.cle === "en_cours"
                ? "Enregistrement…"
                : etat.le
                  ? `Enregistré le ${dateCourte(etat.le)} à ${heure(etat.le)}`
                  : "Chaque réponse s’enregistre seule"}
            </p>
          )}
        </div>
      </form>
    </Card>
  );
}
