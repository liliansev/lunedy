import { ChevronDown, Download } from "lucide-react";
import { dateCourte } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { PassageCandidat, ResultatCandidat } from "@/lib/qualiopi/jury/candidat";
import { libelleDecisionCourt, libelleNote } from "@/lib/qualiopi/jury/calcul";
import { FINE, typographie } from "@/lib/typographie";

// Résultat du candidat, une fois la grille gelée (lib/qualiopi/jury/candidat.ts ne le lit qu'alors) : décision du jury,
// score global et compétences validées, puis chaque compétence (score, état) qui se déplie sur ses critères (note et
// observation du jury), le commentaire du jury et la grille complète en PDF.

const sur = (a: number, b: number) => `${a}${FINE}/${FINE}${b}`;

export function ResultatEpreuve({ passage, resultat }: { passage: PassageCandidat; resultat: ResultatCandidat }) {
  const aRetravailler = resultat.calcul.aRetravailler;
  return (
    <Card className="gap-5 px-5 py-5 sm:px-6">
      <div className="grid gap-1">
        <h2 className="titre-carte">Votre résultat</h2>
        <p className="texte-meta text-ink-3">{`Grille signée par le jury le ${dateCourte(resultat.figeLe)}`}</p>
      </div>

      <div className="grid gap-4">
        <Etat ton={resultat.decision === "VALIDE" ? "succes" : "attention"} className="text-[0.9375rem] font-semibold">
          {libelleDecisionCourt(resultat.decision, passage.grille.bareme.objet)}
        </Etat>
        <dl className="grid grid-cols-2 gap-4">
          <div className="grid gap-1">
            <dt className="texte-meta text-ink-3">Score global</dt>
            <dd className="chiffre-cle text-[1.375rem]">{sur(resultat.scoreTotal, resultat.scoreMax)}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="texte-meta text-ink-3">Compétences validées</dt>
            <dd className="chiffre-cle text-[1.375rem]">{sur(resultat.competencesValidees, resultat.competencesTotal)}</dd>
          </div>
        </dl>
        {resultat.decision === "NON_VALIDE" && aRetravailler ? (
          <p className="texte-meta text-ink-2">{`${aRetravailler} ${aRetravailler > 1 ? "compétences" : "compétence"} à retravailler`}</p>
        ) : null}
      </div>

      <Accordion multiple render={<ul />} className="border-t border-line" aria-label="Détail par compétence">
        {passage.grille.competences.map((c) => {
          const r = resultat.calcul.competences.find((x) => x.id === c.id);
          const validee = r?.etat === "validee";
          return (
            <AccordionItem key={c.id} value={c.id} render={<li />}>
              <AccordionHeader niveau={3}>
                <AccordionTrigger className="-mx-2 w-[calc(100%+16px)] rounded-md px-2 py-3">
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="text-[0.9375rem] leading-snug font-semibold text-pretty text-ink">
                      <span className="donnee mr-2 text-ink-3">{c.code}</span>
                      {typographie(c.intitule)}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {r ? <span className="donnee text-ink-2">{sur(r.score, r.max)}</span> : null}
                      <Etat ton={validee ? "succes" : "attention"}>{validee ? "Validée" : "Non validée"}</Etat>
                    </span>
                  </span>
                  <ChevronDown data-chevron className="size-[18px] flex-none" strokeWidth={1.75} aria-hidden="true" />
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel>
                <ul className="grid gap-3 pt-1 pb-4">
                  {c.criteres.map((cr) => {
                    const n = resultat.notes[cr.id];
                    return (
                      <li key={cr.id} className="grid gap-1 border-l-2 border-line pl-3">
                        <p className="text-[0.9375rem] leading-snug text-pretty text-ink-2">{typographie(cr.texte)}</p>
                        <p className="texte-meta text-pretty text-ink-3">
                          <span className="font-semibold text-ink">
                            {n?.valeur === undefined || n.valeur === null ? "Non noté" : libelleNote(n.valeur, passage.grille.bareme.echelle)}
                          </span>
                          {n?.observation ? ` · ${typographie(n.observation)}` : null}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </AccordionPanel>
            </AccordionItem>
          );
        })}
      </Accordion>

      {resultat.synthese ? (
        <section aria-labelledby="commentaire-jury" className="grid gap-1.5">
          <h3 id="commentaire-jury" className="titre-carte">
            Commentaire du jury
          </h3>
          <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-pretty text-ink-2">{typographie(resultat.synthese)}</p>
        </section>
      ) : null}

      <div className="grid justify-items-start gap-2 border-t border-line pt-4">
        {resultat.jures.length ? <p className="texte-meta text-ink-3">{`Jury${FINE}: ${resultat.jures.map((j) => j.nom).join(", ")}`}</p> : null}
        <a href={`/api/qualiopi/passages/${passage.id}/grille`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Download data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Grille d’évaluation
        </a>
      </div>
    </Card>
  );
}
