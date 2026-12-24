"use client";

import { ChevronRight, CircleCheck, RotateCw, TriangleAlert, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { AnnonceTotaux, BarreCollante, Totaux } from "@/components/jury/barre-totaux";
import { type CompetenceAffichee, CompetenceBloc, idLigneCritere, nomsDansLesNotes } from "@/components/jury/critere-ligne";
import { quand } from "@/components/jury/format-jury";
import { MarquerAbsent } from "@/components/jury/marquer-absent";
import { texteOuNull, type StatutPassage } from "@/components/jury/regles";
import { SignerGrille } from "@/components/jury/signer-grille";
import { TexteEnregistre } from "@/components/jury/texte-enregistre";
import { CLE_SYNTHESE, type NoteClient, useNotesOptimistes } from "@/components/jury/use-note-optimiste";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cardVariants } from "@/components/ui/card";
import { type Bareme, calculerGrille, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Grille de notation d'un passage (espace /jury) : les compétences et leurs critères (note sur l'échelle de la grille, observation,
// auto-évaluation du candidat en discret), la synthèse du jury, puis le résultat calculé en direct (calculerGrille, le
// même calcul que le gel), la signature et l'absence du candidat. Tout s'enregistre aussitôt (use-note-optimiste.ts).
// Dès 1 000 px de conteneur, le résultat vit dans une colonne de droite collée ; en dessous, il suit la synthèse et une
// barre collée en bas de l'écran garde le score sous les yeux pendant la notation.
// Lecture seule : grille figée (signée), candidat absent, ou grille figée par un autre juré pendant la saisie (bandeau
// « Grille signée », recharger). Le composant se remonte (clé posée par la page) quand le statut, le gel ou les
// signatures changent.

export type JureGrille = { userId: string; nom: string; signeLe: string | null };

export function GrilleNotation({
  passageId,
  candidat,
  moi,
  aujourdhui,
  miseEnSituation,
  competences,
  bareme,
  notes: notesInitiales,
  autoEvaluation,
  synthese,
  statut,
  figeLe,
  jures,
}: {
  passageId: string;
  candidat: string;
  moi: { id: string; nom: string };
  aujourdhui: string;
  miseEnSituation: string | null;
  competences: CompetenceAffichee[];
  bareme: Bareme;
  notes: Record<string, NoteClient>;
  autoEvaluation: Partial<Record<string, ValeurNote>>;
  synthese: { texte: string; version: number };
  statut: StatutPassage;
  figeLe: string | null;
  jures: JureGrille[];
}) {
  const router = useRouter();
  const [figeeAilleurs, setFigeeAilleurs] = useState(false);
  const surFige = useCallback(() => setFigeeAilleurs(true), []);
  const [syntheseVide, setSyntheseVide] = useState(!texteOuNull(synthese.texte));
  const surSynthese = useCallback((texte: string) => setSyntheseVide(!texteOuNull(texte)), []);

  const fige = figeLe !== null;
  const absent = statut === "ABSENT";
  const lectureSeule = fige || absent || figeeAilleurs;

  const { notes, noter, enregistrerObservation, enregistrerSynthese, inscrire, vider } = useNotesOptimistes({
    passageId,
    initiales: notesInitiales,
    versionSynthese: synthese.version,
    moi,
    surFige,
  });
  const resultat = useMemo(
    () => calculerGrille(competences, Object.fromEntries(Object.entries(notes).map(([id, n]) => [id, n.valeur])), bareme),
    [bareme, competences, notes],
  );
  const parCompetence = useMemo(() => new Map(resultat.competences.map((c) => [c.id, c])), [resultat]);
  const monSigneLe = jures.find((j) => j.userId === moi.id)?.signeLe ?? null;
  const premiereSignature = jures
    .map((j) => j.signeLe)
    .filter((s): s is string => s !== null)
    .sort()[0];

  // Premier critère sans note : amené au milieu de l'écran, le clavier posé sur son contrôle
  function allerAuSuivant() {
    const critere = competences.flatMap((c) => c.criteres).find((cr) => (notes[cr.id]?.valeur ?? null) === null);
    const ligne = critere ? document.getElementById(idLigneCritere(critere.id)) : null;
    const bloc = ligne?.closest("details");
    if (bloc) bloc.open = true;
    ligne?.scrollIntoView({ block: "center" });
    ligne?.querySelector<HTMLElement>("[role=radio]")?.focus({ preventScroll: true });
  }
  function allerALaSignature() {
    const bouton = document.querySelector<HTMLElement>("#signature button");
    bouton?.scrollIntoView({ block: "center" });
    bouton?.click();
  }

  return (
    <div className="grid gap-6 @min-[1000px]:grid-cols-[minmax(0,1fr)_320px] @min-[1000px]:items-start">
      <div className="grid min-w-0 gap-5">
        <AnnonceTotaux r={resultat} objet={bareme.objet} />

        {figeeAilleurs ? (
          <Alert variant="attention" role="alert">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertTitle>Grille signée</AlertTitle>
            <AlertDescription>
              Un autre juré vient de la signer{FINE}: les notes ne se modifient plus. Rechargez pour la voir telle qu’elle est signée.
            </AlertDescription>
            <AlertAction>
              <Button size="sm" variant="outline" onClick={() => router.refresh()}>
                <RotateCw strokeWidth={1.75} aria-hidden="true" />
                Recharger
              </Button>
            </AlertAction>
          </Alert>
        ) : fige ? (
          <Alert variant="succes">
            <CircleCheck strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Grille signée{premiereSignature ? ` ${quand(premiereSignature, aujourdhui)}` : ""}
              {FINE}: les notes ne se modifient plus. Seul l’organisme peut la rouvrir.
            </AlertDescription>
          </Alert>
        ) : absent ? (
          <Alert>
            <UserX strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>Candidat marqué absent{FINE}: la grille ne se note pas et ne se signe pas.</AlertDescription>
          </Alert>
        ) : null}

        {miseEnSituation ? (
          <details className={cn(cardVariants({ variant: "cadre" }), "group/mise dark:border-line-strong")}>
            <summary className="anneau-dedans flex min-h-11 cursor-pointer list-none items-center gap-2 px-ligne py-3 text-sm font-medium text-ink hover:bg-hover [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-4 text-ink-3 transition-transform duration-150 group-open/mise:rotate-90" strokeWidth={1.75} aria-hidden="true" />
              Mise en situation
            </summary>
            <p className="max-w-texte px-ligne pb-4 text-sm whitespace-pre-line text-ink-2">{miseEnSituation}</p>
          </details>
        ) : null}

        {/* L'échelle ne s'explique que si ses noms ne tiennent pas dans les boutons */}
        {lectureSeule || nomsDansLesNotes(bareme.echelle) ? null : (
          <p className="texte-meta flex flex-wrap gap-x-3.5 gap-y-1 text-ink-3">
            {bareme.echelle.map((e) => (
              <span key={e.valeur}>
                <span className="donnee text-ink-2">{e.valeur}</span> {e.libelle}
              </span>
            ))}
          </p>
        )}

        {competences.map((c) => (
          <CompetenceBloc
            key={c.id}
            competence={c}
            echelle={bareme.echelle}
            resultat={parCompetence.get(c.id)}
            notes={notes}
            autoEvaluation={autoEvaluation}
            lectureSeule={lectureSeule}
            aujourdhui={aujourdhui}
            noter={noter}
            enregistrerObservation={enregistrerObservation}
            inscrire={inscrire}
          />
        ))}

        <section aria-labelledby="synthese-titre" className={cn(cardVariants({ variant: "cadre" }), "grid gap-3 px-ligne py-4 dark:border-line-strong")}>
          <div className="grid gap-0.5">
            <h2 id="synthese-titre" className="titre-carte text-ink">
              Synthèse du jury
            </h2>
            <p id="synthese-aide" className="texte-meta text-ink-3">
              Points forts, axes de progrès
            </p>
          </div>
          <TexteEnregistre
            cle={CLE_SYNTHESE}
            valeurInitiale={synthese.texte}
            enregistrer={enregistrerSynthese}
            inscrire={inscrire}
            lectureSeule={lectureSeule}
            maxLength={4000}
            aujourdhui={aujourdhui}
            vide="Aucune synthèse"
            surChangement={surSynthese}
            aria-labelledby="synthese-titre"
            aria-describedby="synthese-aide"
          />
        </section>

        {lectureSeule ? null : <BarreCollante r={resultat} objet={bareme.objet} suivant={allerAuSuivant} signer={allerALaSignature} />}
      </div>

      <aside className="grid gap-4 @min-[1000px]:sticky @min-[1000px]:top-4 @min-[1000px]:max-h-[calc(100dvh-2rem)] @min-[1000px]:overflow-y-auto">
        <section aria-labelledby="resultat-titre" className={cn(cardVariants(), "grid gap-5 p-5 dark:border-line-strong")}>
          <h2 id="resultat-titre" className="titre-carte text-ink">
            Résultat
          </h2>
          <Totaux r={resultat} objet={bareme.objet} fige={fige} />
          {absent ? null : (
            <SignerGrille
              passageId={passageId}
              candidat={candidat}
              moiNom={moi.nom}
              resultat={resultat}
              objet={bareme.objet}
              statut={statut}
              fige={fige}
              monSigneLe={monSigneLe}
              syntheseVide={syntheseVide}
              aujourdhui={aujourdhui}
              desactive={figeeAilleurs}
              vider={vider}
            />
          )}
          {fige ? null : <MarquerAbsent passageId={passageId} candidat={candidat} absent={absent} desactive={figeeAilleurs} />}
        </section>

        <section aria-labelledby="jures-titre" className={cn(cardVariants({ variant: "cadre" }), "grid gap-2.5 px-ligne py-4 dark:border-line-strong")}>
          <h2 id="jures-titre" className="titre-carte text-ink">
            {jures.length > 1 ? "Jurés" : "Juré"}
          </h2>
          <ul className="grid gap-2">
            {jures.map((j) => (
              <li key={j.userId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-sm">
                <span className="min-w-0 truncate text-ink">
                  {j.nom}
                  {j.userId === moi.id ? <span className="text-ink-3"> (vous)</span> : null}
                </span>
                {j.signeLe ? (
                  <Etat ton="succes" detail={quand(j.signeLe, aujourdhui)}>
                    Signé
                  </Etat>
                ) : (
                  <Etat ton="creux">Pas encore signé</Etat>
                )}
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
