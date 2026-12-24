import { ChevronRight, MapPin, MonitorPlay } from "lucide-react";
import Link from "next/link";
import { jourSemaine, plageHoraire } from "@/components/admin/qualiopi/sessions/format";
import { EtatPassage } from "@/components/jury/etat-passage";
import { cardVariants } from "@/components/ui/card";
import { libelleDecision } from "@/lib/qualiopi/jury/calcul";
import type { PassageJureListe } from "@/lib/qualiopi/jury/mes-passages";
import { formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Un groupe de « Mes passages » (Aujourd'hui, À venir, À noter, Terminés) : titre et nombre, puis une ligne par passage,
// toute la ligne en lien vers sa grille. Le nom du candidat d'abord, puis l'horaire, l'épreuve et la session, puis
// l'état de la grille pour ce juré et, une fois signée, la décision. Du candidat, le nom seulement.
export function GroupePassages({
  cle,
  titre,
  passages,
  horaireSeul = false,
}: {
  cle: string;
  titre: string;
  passages: PassageJureListe[];
  horaireSeul?: boolean;
}) {
  if (!passages.length) return null;
  return (
    <section aria-labelledby={`groupe-${cle}`} className="grid gap-2.5">
      <h2 id={`groupe-${cle}`} className="titre-carte text-ink">
        {titre} <span className="donnee text-sm font-normal text-ink-3">{formaterNombre(passages.length)}</span>
      </h2>
      <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        <ul>
          {passages.map((p) => (
            <LignePassage key={p.id} p={p} horaireSeul={horaireSeul} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function Horaire({ p, horaireSeul }: { p: PassageJureListe; horaireSeul: boolean }) {
  if (!p.debut) return <span>Date à venir</span>;
  const plage = p.fin ? plageHoraire(p.debut, p.fin) : null;
  if (horaireSeul) return <span className="donnee text-ink-2">{plage ?? jourSemaine(p.debut)}</span>;
  return (
    <span className="donnee text-ink-2">
      {jourSemaine(p.debut)}
      {plage ? `, ${plage}` : ""}
    </span>
  );
}

function LignePassage({ p, horaireSeul }: { p: PassageJureListe; horaireSeul: boolean }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={`/jury/passages/${p.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-ligne py-4 anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover"
      >
        <div className="grid min-w-0 gap-1.5">
          <span className="titre-carte min-w-0 truncate text-ink">{p.candidat}</span>
          <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <Horaire p={p} horaireSeul={horaireSeul} />
            <span className="min-w-0 text-ink-2">{typographie(p.epreuve)}</span>
            <span className="min-w-0">{typographie(p.session)}</span>
            {p.modalite === "VISIO" ? (
              <span className="inline-flex items-center gap-1.5">
                <MonitorPlay className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                En visio
              </span>
            ) : p.lieu ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 truncate">{typographie(p.lieu)}</span>
              </span>
            ) : null}
          </span>
          <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <EtatPassage etat={p.etat} criteresNotes={p.criteresNotes} criteresTotal={p.criteresTotal} />
            {p.resultat ? (
              <span className="text-ink-2">
                {libelleDecision({ decision: p.resultat.decision, aRetravailler: p.resultat.aRetravailler }, p.resultat.objet)} ·{" "}
                <span className="donnee">
                  {formaterNombre(p.resultat.scoreTotal)}/{formaterNombre(p.resultat.scoreMax)}
                </span>
              </span>
            ) : null}
            {p.coJures.length ? <span className="min-w-0">Avec {p.coJures.join(", ")}</span> : null}
          </span>
        </div>
        <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}
