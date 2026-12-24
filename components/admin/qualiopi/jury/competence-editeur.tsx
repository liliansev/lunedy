"use client";

import { ChevronDown, GripVertical } from "lucide-react";
import { ControleOrdre } from "@/components/admin/constructeur/controle-ordre";
import { EditeurListe, type ElementListe } from "@/components/admin/constructeur/editeur-liste";
import { Input, Textarea } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import { seuilParDefaut } from "@/lib/qualiopi/jury/calcul";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";

// Une compétence telle que l'éditeur la tient : `cle` est son identifiant (celui de la base, ou celui que l'éditeur lui
// a donné en la créant, gardé par le serveur), `seuil` le texte du champ (vide : seuil par défaut).
export type CompetenceEdition = { cle: string; code: string; intitule: string; seuil: string; criteres: ElementListe[] };

// Erreurs d'une compétence, lues par l'éditeur dans le résultat de grilleSchema (rangs des critères tels qu'affichés)
export type ErreursCompetence = { code?: string; intitule?: string; seuil?: string; criteres?: string; parCritere: { rang: number; message: string }[] };

// Critères écrits (les lignes vides laissées par « Entrée » ne comptent pas)
export const criteresEcrits = (c: Pick<CompetenceEdition, "criteres">) => c.criteres.filter((cr) => cr.texte.trim() !== "");

// Seuil lu dans le champ : null si vide ou illisible (l'éditeur signale l'illisible à part)
export const seuilLu = (seuil: string): number | null => (/^\d+$/.test(seuil.trim()) ? Number(seuil.trim()) : null);

const pluriel = (n: number, mot: string) => `${formaterNombre(n)}${INSECABLE}${mot}${n > 1 ? "s" : ""}`;

// Une compétence de l'éditeur de grille, dans la liste réordonnable et repliable des compétences
// (components/admin/qualiopi/jury/editeur-grille.tsx) : repliée, son code, son intitulé, le nombre de critères et le
// seuil de validation ; dépliée, ses champs (code, intitulé, seuil) puis ses critères dans l'éditeur de liste commun
// (Entrée crée le critère suivant, Alt+↑ et Alt+↓ le déplacent, une suppression s'annule).
export function CompetenceEditeur({
  competence: c,
  index,
  total,
  noteMax,
  ouverte,
  erreurs,
  changer,
  monter,
  descendre,
  supprimer,
}: {
  competence: CompetenceEdition;
  index: number;
  total: number;
  // Points du niveau le plus haut de l'échelle
  noteMax: number;
  ouverte: boolean;
  erreurs: ErreursCompetence | null;
  changer: (modif: (avant: CompetenceEdition) => CompetenceEdition) => void;
  monter: () => void;
  descendre: () => void;
  supprimer: () => void;
}) {
  const nombre = criteresEcrits(c).length;
  const max = noteMax * nombre;
  const seuilDefaut = seuilParDefaut(nombre, noteMax);
  const seuil = seuilLu(c.seuil) ?? seuilDefaut;
  const rang = index + 1;
  const titre = [c.code.trim(), c.intitule.trim()].filter(Boolean).join(" · ") || `Compétence ${rang}`;

  return (
    <SortableListItem value={c.cle}>
      <AccordionItem value={c.cle} className="border-b-0">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-1 px-3 pt-3 sm:px-4">
          <AccordionHeader className="min-w-0">
            <AccordionTrigger className="-mx-1.5 grid min-w-0 grid-cols-[18px_minmax(0,1fr)] items-start gap-x-2 rounded-md px-1.5 py-1.5">
              <ChevronDown data-chevron className="mt-px size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              {/* Repliée : code et intitulé, puis la place, les critères et le seuil ; dépliée, les champs disent le reste */}
              <span className="grid min-w-0 gap-0.5">
                {ouverte ? null : <span className="line-clamp-2 text-sm font-semibold text-ink sm:line-clamp-1">{titre}</span>}
                <span className={ouverte ? "text-sm font-medium text-ink-2" : "texte-meta text-ink-3"}>
                  {ouverte ? (
                    <>
                      Compétence <span className="tabular-nums">{rang}</span>
                      {INSECABLE}·{" "}
                    </>
                  ) : null}
                  {pluriel(nombre, "critère")}
                  {nombre ? (
                    <>
                      {INSECABLE}· seuil <span className="tabular-nums">{`${seuil}/${max}`}</span>
                    </>
                  ) : null}
                </span>
                {erreurs && !ouverte ? <Etat ton="erreur">À corriger</Etat> : null}
              </span>
            </AccordionTrigger>
          </AccordionHeader>
          <SortableListHandle value={c.cle} className="hidden @min-[560px]:inline-flex" aria-label={`Déplacer la compétence ${rang}`}>
            <GripVertical strokeWidth={1.75} aria-hidden="true" />
          </SortableListHandle>
          <ControleOrdre
            nom={`la compétence ${rang}`}
            premier={index === 0}
            dernier={index === total - 1}
            onMonter={monter}
            onDescendre={descendre}
            onSupprimer={total > 1 ? supprimer : undefined}
          />
        </div>

        <AccordionPanel>
          <div className="grid gap-3 px-3 pt-1 pb-4 sm:px-4 sm:pl-[42px]">
            <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)]">
              <Field invalid={erreurs?.code ? true : undefined} className="gap-1.5">
                <FieldLabel>Code</FieldLabel>
                <Input
                  id={`code-${c.cle}`}
                  value={c.code}
                  maxLength={12}
                  autoComplete="off"
                  spellCheck={false}
                  onValueChange={(v) => changer((avant) => ({ ...avant, code: v }))}
                />
                <FieldError match>{erreurs?.code}</FieldError>
              </Field>
              <Field invalid={erreurs?.intitule ? true : undefined} className="gap-1.5">
                <FieldLabel>Intitulé</FieldLabel>
                <Textarea
                  id={`intitule-${c.cle}`}
                  rows={1}
                  maxLength={300}
                  value={c.intitule}
                  onChange={(e) => changer((avant) => ({ ...avant, intitule: e.target.value.replace(/\n/g, " ") }))}
                  onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
                  className="resize-none"
                />
                <FieldError match>{erreurs?.intitule}</FieldError>
              </Field>
            </div>

            <Field invalid={erreurs?.seuil ? true : undefined} className="gap-1.5">
              <FieldLabel>Points pour valider</FieldLabel>
              <Input
                value={c.seuil}
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                placeholder={String(seuilDefaut)}
                className="w-28 tabular-nums"
                onValueChange={(v) => changer((avant) => ({ ...avant, seuil: v }))}
              />
              <FieldDescription>
                {nombre ? (
                  <>
                    Sur {max}. Vide{FINE}: {seuilDefaut}, plus de la moitié des points
                  </>
                ) : (
                  <>Vide{FINE}: plus de la moitié des points</>
                )}
              </FieldDescription>
              <FieldError match>{erreurs?.seuil}</FieldError>
            </Field>

            <fieldset className="grid gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-ink">Critères</legend>
              <div className="grid overflow-hidden rounded-md border border-line bg-surface">
                <EditeurListe
                  id={`criteres-${c.cle}`}
                  libelle={`Critères de la compétence ${rang}`}
                  elements={c.criteres}
                  changer={(suivante) => changer((avant) => ({ ...avant, criteres: suivante(avant.criteres) }))}
                  enregistrer={() => undefined}
                  nom={(i) => `Critère ${i + 1}`}
                  designe={(i) => `le critère ${i + 1}`}
                  max={12}
                  longueur={600}
                  annonce="Critère supprimé."
                  ajouter="Ajouter un critère"
                />
              </div>
              {erreurs?.criteres || erreurs?.parCritere.length ? (
                <ul className="grid gap-0.5 text-sm text-error" role="list">
                  {erreurs.criteres ? <li>{erreurs.criteres}</li> : null}
                  {erreurs.parCritere.map((e) => (
                    <li key={e.rang}>
                      Critère {e.rang}
                      {FINE}: {e.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </fieldset>
          </div>
        </AccordionPanel>
      </AccordionItem>
    </SortableListItem>
  );
}
