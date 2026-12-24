import { Video } from "lucide-react";
import type { ReactNode } from "react";
import { dateCourte, dateLongue, heure } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { PassageCandidat } from "@/lib/qualiopi/jury/candidat";
import { INSECABLE, typographie } from "@/lib/typographie";

// Convocation du candidat à son épreuve de certification : date et heure de Paris (ou « à venir »), lieu ou lien de la
// visio, déroulé (durées de présentation et de questions), livrable reçu ou non par l'organisme.

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <>
      <dt className="texte-meta pt-px text-ink-3">{terme}</dt>
      <dd className="min-w-0 text-[0.9375rem] leading-snug text-pretty text-ink">{children}</dd>
    </>
  );
}

const premiereLettre = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

export function ConvocationEpreuve({ passage }: { passage: PassageCandidat }) {
  const { epreuve, debut, fin, reporteDepuis, livrableRecuLe } = passage;
  return (
    <Card className="gap-4 px-5 py-5 sm:px-6">
      <div className="grid gap-1">
        <h2 className="titre-carte">Convocation</h2>
        <p className="texte-meta truncate text-ink-3">{typographie(epreuve.titre)}</p>
      </div>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-3">
        <Ligne terme="Date">
          {debut ? (
            <>
              {premiereLettre(dateLongue(debut))}, <span className="donnee text-[0.9375rem]">{heure(debut)}</span>
              {fin ? (
                <>
                  {" "}
                  à <span className="donnee text-[0.9375rem]">{heure(fin)}</span>
                </>
              ) : null}
              {reporteDepuis ? <span className="texte-meta block text-ink-3">{`Reporté, d’abord prévu le ${dateCourte(reporteDepuis)}`}</span> : null}
            </>
          ) : (
            "À venir, l’organisme vous la communiquera"
          )}
        </Ligne>
        {epreuve.modalite === "VISIO" ? (
          <Ligne terme="Visio">
            {epreuve.lienVisio ? (
              <a href={epreuve.lienVisio} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Video data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                Rejoindre la salle
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
            ) : (
              "Lien envoyé par l’organisme"
            )}
          </Ligne>
        ) : (
          <Ligne terme="Lieu">{epreuve.lieu ? typographie(epreuve.lieu) : "Communiqué par l’organisme"}</Ligne>
        )}
        <Ligne terme="Déroulé">
          <span className="donnee text-[0.9375rem]">{epreuve.dureePresentationMin}</span>
          {`${INSECABLE}min de présentation, puis `}
          <span className="donnee text-[0.9375rem]">{epreuve.dureeQuestionsMin}</span>
          {`${INSECABLE}min de questions du jury`}
        </Ligne>
        <Ligne terme="Livrable">
          {livrableRecuLe ? (
            <Etat ton="succes" detail={`le ${dateCourte(livrableRecuLe)}`}>
              Reçu par l’organisme
            </Etat>
          ) : (
            <>
              <Etat ton="attention">À remettre à l’organisme</Etat>
              <span className="texte-meta block text-ink-3">{debut ? `Au plus tard le ${dateCourte(debut)}, avant le passage` : "Avant votre passage"}</span>
            </>
          )}
        </Ligne>
      </dl>
    </Card>
  );
}
