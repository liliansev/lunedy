"use client";

import { ChevronDown, MessageSquarePlus } from "lucide-react";
import { memo, type ReactNode, useState } from "react";
import { Button } from "@/components/admin/controles";
import { Etat, type TonEtat } from "@/components/etat";
import { quand } from "@/components/jury/format-jury";
import { TexteEnregistre } from "@/components/jury/texte-enregistre";
import { type Abonnement, type IssueEnvoi, NOTE_VIDE, type NoteClient } from "@/components/jury/use-note-optimiste";
import { cardVariants } from "@/components/ui/card";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import {
  dansEchelle,
  type EtatCompetence,
  libelleCompetenceEcran,
  libelleNote,
  type NiveauEchelle,
  noteMax,
  type ResultatCompetence,
  type ValeurNote,
} from "@/lib/qualiopi/jury/calcul";
import { FINE, formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Une compétence de la grille et ses critères. Chaque critère : son texte, le contrôle segmenté des notes de
// l'échelle de la grille (0, 1, 2 par défaut), l'auto-évaluation du candidat en discret si elle existe, l'observation
// du juré, et « Modifiée par … » quand le dernier à avoir écrit ce critère est un autre juré.
// Mise en page selon la largeur de la liste (@container/critere) :
// - moins de 600 px : le contrôle prend toute la ligne et chaque bouton porte le nom de sa note ;
// - dès 600 px : chiffres et noms dans le contrôle ;
// - échelle trop longue pour ses noms (NOMS_AU_PLUS, 4 notes) : les chiffres seuls, le nom de la note choisie à côté ;
// - dès 760 px : le texte du critère à gauche, le contrôle à droite.
// L'observation s'ouvre à la demande : une grille de vingt critères ne montre pas vingt champs vides. Une compétence déjà
// validée à l'arrivée est repliée, son score au bout de la ligne ; elle ne se replie pas toute seule pendant la notation.

export type CompetenceAffichee = { id: string; code: string; intitule: string; seuil: number; criteres: { id: string; texte: string }[] };

const TON_COMPETENCE: Record<EtatCompetence, TonEtat> = { validee: "succes", non_validee: "attention", inatteignable: "attention", en_cours: "creux" };

export const idLigneCritere = (critereId: string) => `ligne-critere-${critereId}`;
export const libelleCritere = (code: string, rang: number) => `${code}, critère ${rang}`;

// Libellé qui réserve sa largeur en 600 : l'élément coché ne pousse pas ses voisins
function Reserve({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("grid *:col-start-1 *:row-start-1", className)}>
      <span aria-hidden="true" className="invisible font-semibold">
        {children}
      </span>
      <span>{children}</span>
    </span>
  );
}

// Longueur cumulée des noms de l'échelle qui tient à 600 px, notes comprises
const NOMS_AU_PLUS = 40;
export const nomsDansLesNotes = (echelle: readonly NiveauEchelle[]) => echelle.length <= 4 && echelle.reduce((n, e) => n + e.libelle.length, 0) <= NOMS_AU_PLUS;

function ChoixNote({
  echelle,
  valeur,
  libelle,
  lectureSeule,
  onChange,
}: {
  echelle: readonly NiveauEchelle[];
  valeur: ValeurNote | null;
  libelle: string;
  lectureSeule: boolean;
  onChange: (v: ValeurNote) => void;
}) {
  const noms = nomsDansLesNotes(echelle);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <SegmentedControl
        className={noms ? "@max-[599px]/critere:flex @max-[599px]/critere:w-full @max-[599px]/critere:items-stretch" : undefined}
        aria-label={`Note${FINE}: ${libelle}`}
        value={valeur === null ? null : String(valeur)}
        readOnly={lectureSeule}
        onValueChange={(v) => {
          // Un second clic sur la note choisie ne l'efface pas
          const n = Number(v);
          if (v !== null && dansEchelle(n, echelle) && n !== valeur) onChange(n);
        }}
      >
        <SegmentedControlIndicator />
        {echelle.map((e) => (
          <SegmentedControlItem
            key={e.valeur}
            value={String(e.valeur)}
            aria-label={`${e.valeur}, ${e.libelle}`}
            className={cn(
              echelle.length > 4 ? "min-w-10" : "min-w-12",
              noms &&
                "@max-[599px]/critere:h-auto @max-[599px]/critere:min-h-10 @max-[599px]/critere:flex-auto @max-[599px]/critere:shrink @max-[599px]/critere:px-2 @max-[599px]/critere:py-1 @max-[599px]/critere:text-center @max-[599px]/critere:text-[0.8125rem] @max-[599px]/critere:leading-tight @max-[599px]/critere:whitespace-normal",
            )}
          >
            <Reserve className={cn("tabular-nums", noms && "@max-[599px]/critere:hidden")}>{e.valeur}</Reserve>
            {noms ? <Reserve>{e.libelle}</Reserve> : null}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      {/* Contrôle sans les noms : celui de la note choisie, à côté (pour l'œil ; le nom accessible le porte déjà) */}
      {noms ? null : (
        <span aria-hidden="true" className="texte-meta text-ink-2">
          {valeur === null ? "Pas encore noté" : libelleNote(valeur, echelle)}
        </span>
      )}
    </div>
  );
}

type ProprietesCritere = {
  critere: { id: string; texte: string };
  rang: number;
  code: string;
  echelle: readonly NiveauEchelle[];
  note: NoteClient;
  autoEvaluation: ValeurNote | undefined;
  lectureSeule: boolean;
  aujourdhui: string;
  noter: (critereId: string, valeur: ValeurNote, libelle: string) => void;
  enregistrerObservation: (critereId: string, texte: string) => Promise<IssueEnvoi>;
  inscrire: (cle: string, abonnement: Abonnement) => () => void;
};

// Mémorisée : une note posée ne repeint que sa ligne (les fonctions reçues sont stables)
const CritereLigne = memo(function CritereLigne({
  critere,
  rang,
  code,
  echelle,
  note,
  autoEvaluation,
  lectureSeule,
  aujourdhui,
  noter,
  enregistrerObservation,
  inscrire,
}: ProprietesCritere) {
  const libelle = libelleCritere(code, rang);
  const idTexte = `critere-${critere.id}`;
  const [ouverte, setOuverte] = useState(Boolean(note.observation));
  const [demandee, setDemandee] = useState(false);
  const montree = ouverte || Boolean(note.observation);
  return (
    <li id={idLigneCritere(critere.id)} className="grid gap-2.5 border-t border-line px-ligne py-3.5 first:border-t-0">
      <div className="grid gap-3 @min-[760px]/critere:grid-cols-[minmax(0,1fr)_auto] @min-[760px]/critere:items-start @min-[760px]/critere:gap-x-6">
        <p id={idTexte} className="min-w-0 text-[0.9375rem] text-pretty text-ink">
          <span className="donnee mr-2 text-ink-3" aria-hidden="true">
            {rang}.
          </span>
          {typographie(critere.texte)}
        </p>
        <ChoixNote echelle={echelle} valeur={note.valeur} libelle={libelle} lectureSeule={lectureSeule} onChange={(v) => noter(critere.id, v, libelle)} />
      </div>
      {autoEvaluation !== undefined || !(montree || lectureSeule) ? (
        <div className="-my-1 flex min-h-8 items-center justify-between gap-x-4">
          {autoEvaluation !== undefined ? (
            <p className="texte-meta min-w-0 text-ink-3">
              Candidat{FINE}: <span className="text-ink-2">{libelleNote(autoEvaluation, echelle)}</span>
            </p>
          ) : null}
          {montree || lectureSeule ? null : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="cible-tactile -mr-2 ml-auto flex-none"
              aria-label={`Ajouter une observation${FINE}: ${libelle}`}
              onClick={() => {
                setDemandee(true);
                setOuverte(true);
              }}
            >
              <MessageSquarePlus strokeWidth={1.75} aria-hidden="true" />
              Observation
            </Button>
          )}
        </div>
      ) : null}
      {montree ? (
        <TexteEnregistre
          cle={critere.id}
          focus={demandee}
          libelle="Observation"
          valeurInitiale={note.observation}
          enregistrer={(texte) => enregistrerObservation(critere.id, texte)}
          inscrire={inscrire}
          lectureSeule={lectureSeule}
          maxLength={2000}
          aujourdhui={aujourdhui}
          aria-label={`Observation${FINE}: ${libelle}`}
          aria-describedby={idTexte}
        />
      ) : null}
      {note.parNom && !note.parMoi && note.majLe ? (
        <p className="texte-meta text-ink-3">
          Modifiée par {note.parNom} {quand(note.majLe, aujourdhui)}
        </p>
      ) : null}
    </li>
  );
});

export function CompetenceBloc({
  competence,
  echelle,
  resultat,
  notes,
  autoEvaluation,
  lectureSeule,
  aujourdhui,
  noter,
  enregistrerObservation,
  inscrire,
}: {
  competence: CompetenceAffichee;
  echelle: readonly NiveauEchelle[];
  resultat: ResultatCompetence | undefined;
  notes: Record<string, NoteClient>;
  autoEvaluation: Partial<Record<string, ValeurNote>>;
  lectureSeule: boolean;
  aujourdhui: string;
  noter: ProprietesCritere["noter"];
  enregistrerObservation: ProprietesCritere["enregistrerObservation"];
  inscrire: ProprietesCritere["inscrire"];
}) {
  const idTitre = `competence-titre-${competence.id}`;
  const etat = resultat?.etat ?? "en_cours";
  const [depliee] = useState(() => !(etat === "validee" && (resultat?.criteresNotes ?? 0) >= competence.criteres.length));
  return (
    <section
      id={`competence-${competence.id}`}
      aria-labelledby={idTitre}
      className={cn(cardVariants({ variant: "cadre" }), "scroll-mt-20 dark:border-line-strong")}
    >
      <details open={depliee} className="group/competence">
        <summary className="anneau-dedans relative flex cursor-pointer list-none flex-wrap items-start justify-between gap-x-4 gap-y-1.5 bg-surface-2 py-3 pr-11 pl-ligne group-open/competence:border-b group-open/competence:border-line hover:bg-hover [&::-webkit-details-marker]:hidden">
          <ChevronDown
            className="absolute top-3.5 right-4 size-4 text-ink-3 transition-transform duration-150 group-open/competence:rotate-180"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 id={idTitre} className="titre-carte min-w-0 flex-[1_1_16rem] text-pretty text-ink">
            <span className="donnee mr-2 text-ink-2">{competence.code}</span>
            {typographie(competence.intitule)}
          </h2>
          <div className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <span>
              <span className="donnee text-ink">
                {formaterNombre(resultat?.score ?? 0)}/{formaterNombre(resultat?.max ?? competence.criteres.length * noteMax(echelle))}
              </span>{" "}
              · seuil <span className="donnee text-ink-2">{formaterNombre(competence.seuil)}</span>
            </span>
            <Etat ton={TON_COMPETENCE[etat]} detail={etat === "inatteignable" ? "seuil hors d’atteinte" : undefined}>
              {libelleCompetenceEcran({ etat, criteresNotes: resultat?.criteresNotes ?? 0 })}
            </Etat>
          </div>
        </summary>
        <ol className="@container/critere">
          {competence.criteres.map((cr, i) => (
            <CritereLigne
              key={cr.id}
              critere={cr}
              rang={i + 1}
              code={competence.code}
              echelle={echelle}
              note={notes[cr.id] ?? NOTE_VIDE}
              autoEvaluation={autoEvaluation[cr.id]}
              lectureSeule={lectureSeule}
              aujourdhui={aujourdhui}
              noter={noter}
              enregistrerObservation={enregistrerObservation}
              inscrire={inscrire}
            />
          ))}
        </ol>
      </details>
    </section>
  );
}
