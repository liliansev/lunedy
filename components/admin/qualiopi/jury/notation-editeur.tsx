"use client";

import { Plus, X } from "lucide-react";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { Button, Input } from "@/components/admin/controles";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { identifiantCourt } from "@/lib/identifiant";
import { type Bareme, LIBELLES_OBJET, NIVEAUX_MAX, NIVEAUX_MIN, type ObjetEvalue, phraseRegle, type RegleDecision } from "@/lib/qualiopi/jury/calcul";
import { FINE } from "@/lib/typographie";
import type { EntreeGrille } from "@/lib/validations/jury";

// Notation d'une grille d'évaluation, telle que l'éditeur la tient (components/admin/qualiopi/jury/editeur-grille.tsx) :
// niveaux de l'échelle (points et nom, du plus bas au plus haut), règle de décision et mot employé dans la décision
// (bloc, certification, épreuve). Les nombres restent le texte de leur champ ; baremeSchema les valide à l'enregistrement.

type Regle = RegleDecision["regle"];
export type BaremeEdition = { niveaux: { cle: string; points: string; libelle: string }[]; regle: Regle; minimum: string; objet: ObjetEvalue };

const REGLES: { value: Regle; label: string }[] = [
  { value: "TOUTES", label: "Toutes les compétences validées" },
  { value: "NOMBRE", label: "Un nombre de compétences validées" },
  { value: "TOTAL", label: "Un total de points" },
];
const OBJETS = (Object.keys(LIBELLES_OBJET) as ObjetEvalue[]).map((o) => ({ value: o, label: LIBELLES_OBJET[o] }));

const entier = (texte: string) => (/^\d+$/.test(texte.trim()) ? Number(texte.trim()) : NaN);

// Clés de départ déterministes : même rendu au serveur et au navigateur
export function versBaremeEdition(b: Bareme): BaremeEdition {
  return {
    niveaux: b.echelle.map((n, i) => ({ cle: `niveau-${i}`, points: String(n.valeur), libelle: n.libelle })),
    regle: b.decision.regle,
    minimum: b.decision.regle === "TOUTES" ? "" : String(b.decision.minimum),
    objet: b.objet,
  };
}

// Entrée de baremeSchema ; un nombre illisible part en NaN, que le schéma refuse sous son champ
export function versBareme(b: BaremeEdition): NonNullable<EntreeGrille["bareme"]> {
  return {
    echelle: b.niveaux.map((n) => ({ valeur: entier(n.points), libelle: n.libelle })),
    decision: b.regle === "TOUTES" ? { regle: b.regle } : { regle: b.regle, minimum: entier(b.minimum) },
    objet: b.objet,
  };
}

// Points du niveau le plus haut, 0 tant qu'aucun n'est lisible
export const noteMaxEdition = (b: BaremeEdition) => Math.max(0, ...b.niveaux.map((n) => entier(n.points)).filter((n) => !Number.isNaN(n)));

export function NotationEditeur({
  bareme: b,
  changer,
  competences,
  points,
  erreurs,
}: {
  bareme: BaremeEdition;
  changer: (modif: (avant: BaremeEdition) => BaremeEdition) => void;
  competences: number;
  points: number;
  erreurs: ReadonlyMap<string, string> | null;
}) {
  const focaliser = useFocusApresRendu();
  const erreur = (chemin: string) => erreurs?.get(`bareme.${chemin}`);
  const changerNiveau = (cle: string, modif: Partial<BaremeEdition["niveaux"][number]>) =>
    changer((avant) => ({ ...avant, niveaux: avant.niveaux.map((n) => (n.cle === cle ? { ...n, ...modif } : n)) }));

  function ajouter() {
    const cle = identifiantCourt();
    const suivant = b.niveaux.length ? noteMaxEdition(b) + 1 : 0;
    changer((avant) => ({ ...avant, niveaux: [...avant.niveaux, { cle, points: String(suivant), libelle: "" }] }));
    focaliser({ id: `libelle-${cle}` });
  }

  function retirer(cle: string) {
    changer((avant) => ({ ...avant, niveaux: avant.niveaux.filter((n) => n.cle !== cle) }));
    focaliser({ id: "ajouter-niveau" });
  }

  const { decision, objet } = versBareme(b);
  const reglee = decision.regle === "TOUTES" || decision.minimum >= 1;

  return (
    <section aria-labelledby="titre-notation" className="grid gap-2.5">
      <h2 id="titre-notation" className="titre-carte">
        Notation
      </h2>
      <Card variant="cadre" className="gap-5 px-ligne py-4 dark:border-line-strong">
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink">Échelle de notes, de la plus basse à la plus haute</legend>
          <ol className="grid gap-2">
            {b.niveaux.map((n, i) => {
              const surPoints = erreur(`echelle.${i}.valeur`);
              const surLibelle = erreur(`echelle.${i}.libelle`);
              return (
                <li key={n.cle} className="grid gap-1">
                  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2">
                    <Input
                      value={n.points}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={2}
                      aria-label={`Points du niveau ${i + 1}`}
                      aria-invalid={surPoints ? true : undefined}
                      aria-describedby={surPoints || surLibelle ? `erreur-${n.cle}` : undefined}
                      className="tabular-nums"
                      onValueChange={(v) => changerNiveau(n.cle, { points: v })}
                    />
                    <Input
                      id={`libelle-${n.cle}`}
                      value={n.libelle}
                      autoComplete="off"
                      maxLength={40}
                      aria-label={`Nom du niveau ${i + 1}`}
                      aria-invalid={surLibelle ? true : undefined}
                      aria-describedby={surPoints || surLibelle ? `erreur-${n.cle}` : undefined}
                      onValueChange={(v) => changerNiveau(n.cle, { libelle: v })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Retirer le niveau ${i + 1}`}
                      disabled={b.niveaux.length <= NIVEAUX_MIN}
                      onClick={() => retirer(n.cle)}
                    >
                      <X strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                  {surPoints || surLibelle ? (
                    <p id={`erreur-${n.cle}`} className="text-sm text-error">
                      {surPoints ?? surLibelle}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <Button
            id="ajouter-niveau"
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            disabled={b.niveaux.length >= NIVEAUX_MAX}
            onClick={ajouter}
          >
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Ajouter un niveau
          </Button>
        </fieldset>

        <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
          <Field className="gap-1.5">
            <FieldLabel>Règle de décision</FieldLabel>
            <Select items={REGLES} value={b.regle} onValueChange={(v) => v && changer((avant) => ({ ...avant, regle: v, minimum: "" }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REGLES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel>Le jury se prononce sur</FieldLabel>
            <Select items={OBJETS} value={b.objet} onValueChange={(v) => v && changer((avant) => ({ ...avant, objet: v }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OBJETS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        {b.regle === "TOUTES" ? null : (
          <Field invalid={erreur("decision.minimum") ? true : undefined} className="gap-1.5">
            <FieldLabel>{b.regle === "NOMBRE" ? "Compétences à valider" : "Points à atteindre"}</FieldLabel>
            <Input
              value={b.minimum}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              className="w-28 tabular-nums"
              onValueChange={(v) => changer((avant) => ({ ...avant, minimum: v }))}
            />
            <FieldDescription>
              Au plus{FINE}: {b.regle === "NOMBRE" ? competences : points}
            </FieldDescription>
            <FieldError match>{erreur("decision.minimum")}</FieldError>
          </Field>
        )}

        {reglee ? <p className="text-sm text-ink-2">{phraseRegle({ decision, objet })}</p> : null}
      </Card>
    </section>
  );
}
