import { ChartColumn } from "lucide-react";
import type { ReactNode } from "react";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { type ResultatQuestion, TEXTES_MONTRES } from "@/lib/qualiopi/resultats-questionnaires";
import { FINE, formaterNombre, pourcentage } from "@/lib/typographie";

type Resultats = {
  total: number;
  scoreMoyen: number | null;
  scoreEntree: number | null;
  scoreSortie: number | null;
  noteMoyenne: number | null;
  parQuestion: ResultatQuestion[];
};

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const decimal = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const part = (n: number, sur: number) => (sur ? (n / sur) * 100 : 0);

// Onglet Résultats d'un questionnaire : bande de chiffres (réponses, sauf pour l'évaluation où le contrôle Entrée / Sortie
// les compte déjà ; score moyen, à l'entrée et à la sortie ; note moyenne de satisfaction), puis une carte par question,
// titre d'abord et nombre de répondants dessous : moyenne et répartition des notes pour une échelle (libellés des notes 1
// et 5 sur leurs barres), part de chaque réponse pour un choix (bonnes réponses signalées), réponses écrites en liste à
// filets pour un texte libre. Moyennes à virgule en Inter à chiffres tabulaires, le reste de ce qui se compte en mono.
export function ResultatsQuestionnaire({ resultats, type, filtres }: { resultats: Resultats; type: string; filtres: ReactNode }) {
  const evaluation = type === "EVALUATION";
  const satisfaction = type === "SATISFACTION_CHAUD" || type === "SATISFACTION_FROID";
  return (
    <div className="grid gap-5">
      {filtres}
      {resultats.total ? (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panneau border border-line bg-line @min-[640px]:auto-cols-fr @min-[640px]:grid-flow-col @min-[640px]:grid-cols-none @max-[639px]:[&>:last-child:nth-child(odd)]:col-span-2 dark:border-line-strong dark:bg-line-strong">
            {evaluation ? null : <Chiffre libelle="Réponses" valeur={formaterNombre(resultats.total)} />}
            {evaluation ? (
              <>
                <Chiffre libelle="Score moyen" valeur={resultats.scoreMoyen === null ? "–" : pourcentage(resultats.scoreMoyen)} />
                <Chiffre libelle="À l’entrée" valeur={resultats.scoreEntree === null ? "–" : pourcentage(resultats.scoreEntree)} />
                <Chiffre libelle="À la sortie" valeur={resultats.scoreSortie === null ? "–" : pourcentage(resultats.scoreSortie)} />
              </>
            ) : null}
            {satisfaction ? (
              <Chiffre
                libelle="Note moyenne"
                decimal
                valeur={
                  resultats.noteMoyenne === null ? (
                    "–"
                  ) : (
                    <>
                      {decimal(resultats.noteMoyenne)}
                      <span className="text-base font-normal text-ink-3">
                        {FINE}/{FINE}5
                      </span>
                    </>
                  )
                }
              />
            ) : null}
          </dl>

          <h2 id="titre-par-question" className="sr-only">
            Résultats par question
          </h2>
          <ol className="grid gap-3" aria-labelledby="titre-par-question">
            {resultats.parQuestion.map((q, i) => (
              <li key={q.id}>
                <Card variant="cadre" className="gap-3 px-ligne py-4 dark:border-line-strong">
                  <div className="grid gap-0.5">
                    <h3 className="text-sm font-semibold text-pretty text-ink">{q.intitule}</h3>
                    <p className="texte-meta text-ink-3">
                      Question <span className="tabular-nums">{i + 1}</span> · <span className="donnee">{formaterNombre(q.repondants)}</span> répondant
                      {q.repondants > 1 ? "s" : ""}
                      {q.type === "choix" && q.multiple ? " · choix multiple" : null}
                    </p>
                  </div>
                  {q.type === "echelle" ? <Echelle q={q} /> : q.type === "choix" ? <Choix q={q} evaluation={evaluation} /> : <Textes q={q} />}
                </Card>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
          <EtatVide Icone={ChartColumn} titre="Aucune réponse">
            Les réponses des stagiaires arriveront ici
          </EtatVide>
        </Card>
      )}
    </div>
  );
}

// Tuile de la bande (voix Figure, comme les statistiques) ; une moyenne à virgule passe en Inter à chiffres tabulaires
function Chiffre({ libelle, valeur, decimal: aVirgule = false }: { libelle: string; valeur: ReactNode; decimal?: boolean }) {
  return (
    <div className="grid content-start gap-2 bg-surface p-4">
      <dt className="text-sm text-ink-2">{libelle}</dt>
      <dd className={aVirgule ? "chiffre-cle font-sans font-semibold text-ink" : "chiffre-cle text-ink"}>{valeur}</dd>
    </div>
  );
}

// Une barre par valeur : libellé, jauge, nombre et part. Au téléphone, le nombre se lit sur la ligne du libellé, la jauge
// dessous : empilé sous la jauge, il se lisait comme le chiffre de la valeur suivante.
function Barre({ libelle, nombre, sur, marque }: { libelle: string; nombre: number; sur: number; marque?: ReactNode }) {
  const valeur = part(nombre, sur);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 @min-[560px]:grid-cols-[minmax(0,22rem)_minmax(0,1fr)_5.5rem] @min-[560px]:items-center @min-[560px]:gap-3">
      <span className="min-w-0 text-sm text-pretty break-words text-ink-2">
        {libelle}
        {marque ? <span className="ml-2 inline-flex align-middle">{marque}</span> : null}
      </span>
      <Meter
        value={valeur}
        taille="fine"
        aria-label={`Part de «${FINE}${libelle}${FINE}»`}
        className="col-span-2 row-start-2 @min-[560px]:col-span-1 @min-[560px]:row-start-auto"
      >
        <MeterTrack>
          <MeterIndicator />
        </MeterTrack>
      </Meter>
      <span className="donnee col-start-2 row-start-1 text-right text-xs whitespace-nowrap text-ink-3 @min-[560px]:col-start-auto @min-[560px]:row-start-auto">
        {formaterNombre(nombre)} · {pourcentage(valeur)}
      </span>
    </li>
  );
}

function Echelle({ q }: { q: Extract<ResultatQuestion, { type: "echelle" }> }) {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-ink-2">
        Moyenne{FINE}:{" "}
        <span className="font-semibold text-ink tabular-nums">
          {q.moyenne === null ? "–" : decimal(q.moyenne)}
          {FINE}/{FINE}5
        </span>
      </p>
      <ul className="grid gap-3 @min-[560px]:gap-2" aria-label="Répartition des notes">
        {[5, 4, 3, 2, 1].map((n) => {
          const mot = n === 5 ? q.libelleMax : n === 1 ? q.libelleMin : null;
          return <Barre key={n} libelle={mot ? `${n} · ${mot}` : `Note ${n}`} nombre={q.repartition[n - 1]} sur={q.repondants} />;
        })}
      </ul>
    </div>
  );
}

function Choix({ q, evaluation }: { q: Extract<ResultatQuestion, { type: "choix" }>; evaluation: boolean }) {
  return (
    <div className="grid gap-2">
      <ul className="grid gap-3 @min-[560px]:gap-2" aria-label="Répartition des réponses">
        {q.options.map((o, i) => (
          // Une réponse se désigne par son rang (les réponses des stagiaires gardent ce rang)
          <Barre
            key={`reponse-${i}`}
            libelle={o.libelle}
            nombre={o.nombre}
            sur={q.repondants}
            marque={
              evaluation && o.bonne ? (
                <Badge variant="valide" className="shrink-0">
                  Bonne réponse
                </Badge>
              ) : null
            }
          />
        ))}
      </ul>
    </div>
  );
}

function Textes({ q }: { q: Extract<ResultatQuestion, { type: "texte" }> }) {
  if (!q.textes.length) return <p className="text-sm text-ink-3">Aucune réponse écrite</p>;
  return (
    <div className="grid gap-2">
      {/* Liste à filets, pas de cartes dans la carte ; elle défile au-delà de 24 rem (focusable au clavier) */}
      <ul
        className="-mx-ligne grid max-h-96 divide-y divide-line overflow-y-auto border-t border-line"
        aria-label="Réponses écrites"
        tabIndex={q.textes.length > 6 ? 0 : undefined}
      >
        {q.textes.map((t) => (
          <li key={t.id} className="grid gap-0.5 px-ligne py-2.5">
            <p className="text-sm whitespace-pre-line text-pretty text-ink">{t.texte}</p>
            <p className="texte-meta text-ink-3">
              {t.auteur} · {DATE.format(t.date)}
            </p>
          </li>
        ))}
      </ul>
      {q.repondants > TEXTES_MONTRES ? (
        <p className="texte-meta text-ink-3">
          Les {formaterNombre(TEXTES_MONTRES)} plus récentes sont affichées{FINE}; l’export CSV les donne toutes.
        </p>
      ) : null}
    </div>
  );
}
