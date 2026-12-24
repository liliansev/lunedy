import { ArrowRight, CalendarClock, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { heure, jourSemaine, plageHoraire } from "@/components/admin/qualiopi/sessions/format";
import { TuileDate } from "@/components/evenements/tuile-date";
import { EtatPassage } from "@/components/jury/etat-passage";
import { Scene } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { libelleDecisionEcran } from "@/lib/qualiopi/jury/calcul";
import type { EtatGrilleJure, PassageJureListe } from "@/lib/qualiopi/jury/mes-passages";
import { formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Ce que dit un passage en plus du candidat et de l'heure. Ce qui vaut pour tout un groupe s'écrit une fois, sous son
// titre ; une ligne ne garde que ce qui la distingue.
const lieuDe = (p: PassageJureListe) => (p.modalite === "VISIO" ? "En visio" : p.lieu ? typographie(p.lieu) : null);
const FAITS: ((p: PassageJureListe) => string | null)[] = [
  (p) => typographie(p.epreuve),
  (p) => typographie(p.session),
  lieuDe,
  (p) => (p.coJures.length ? `Avec ${p.coJures.join(", ")}` : null),
];

const cadre = cn(cardVariants({ variant: "cadre" }), "overflow-hidden dark:border-line-strong");

// Le passage dont la grille attend ce juré, sur la couverture violette : une seule par écran
const ACTIONS: Partial<Record<EtatGrilleJure, string>> = {
  a_noter: "Noter",
  en_cours: "Reprendre la notation",
  a_signer: "Signer la grille",
  signee_autre: "Signer la grille",
};

export function PassageAFaire({ p, aujourdhui }: { p: PassageJureListe; aujourdhui: boolean }) {
  const quand = p.debut ? [aujourdhui ? "Aujourd’hui" : jourSemaine(p.debut), p.fin ? plageHoraire(p.debut, p.fin) : heure(p.debut)].join(", ") : null;
  return (
    <Scene reliure coins="panneau">
      <section aria-labelledby="titre-a-faire" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 @min-[560px]:p-5">
        <div className="grid min-w-0 flex-[1_1_14rem] gap-1">
          {quand ? <p className="texte-meta text-on-canvas-2 tabular-nums">{quand}</p> : null}
          <h2 id="titre-a-faire" className="titre-section text-on-canvas">
            {p.candidat}
          </h2>
          <p className="texte-meta text-on-canvas-2">{[typographie(p.epreuve), lieuDe(p)].filter(Boolean).join(" · ")}</p>
          {p.etat === "en_cours" ? (
            <p className="texte-meta text-on-canvas-2 tabular-nums">
              {formaterNombre(p.criteresNotes)} critères notés sur {formaterNombre(p.criteresTotal)}
            </p>
          ) : null}
        </div>
        <Link href={`/jury/passages/${p.id}`} className={cn(buttonVariants({ variant: "jaune" }), "@max-[430px]/scene:w-full")}>
          {ACTIONS[p.etat] ?? "Ouvrir la grille"}
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </section>
    </Scene>
  );
}

// Un groupe de « Mes passages » (Aujourd'hui, À venir, À noter, Terminés) : titre et nombre, ce que ses passages
// partagent, puis une ligne par passage, toute la ligne en lien vers sa grille. `replie` : le groupe s'ouvre au clic.
export function GroupePassages({
  cle,
  titre,
  passages,
  horaireSeul = false,
  replie = false,
}: {
  cle: string;
  titre: string;
  passages: PassageJureListe[];
  horaireSeul?: boolean;
  replie?: boolean;
}) {
  if (!passages.length) return null;
  const partages = FAITS.map((fait) => {
    const premier = fait(passages[0]!);
    return premier && passages.every((p) => fait(p) === premier) ? premier : null;
  });
  const propres = FAITS.filter((_, i) => !partages[i]);
  const communs = partages.filter(Boolean).join(" · ");
  const nombre = <span className="text-sm font-normal text-ink-3 tabular-nums">{formaterNombre(passages.length)}</span>;
  const lignes = (
    <ul>
      {passages.map((p) => (
        <LignePassage key={p.id} p={p} horaireSeul={horaireSeul} passe={cle === "a-noter" || cle === "termines"} aVenir={cle === "a-venir"} propres={propres} />
      ))}
    </ul>
  );
  if (replie)
    return (
      <details className={cn(cadre, "group/groupe block")}>
        <summary className="anneau-dedans flex min-h-12 cursor-pointer list-none items-center gap-2 px-ligne hover:bg-hover [&::-webkit-details-marker]:hidden">
          <h2 className="titre-carte flex-1 text-ink">
            {titre} {nombre}
          </h2>
          <ChevronDown
            className="size-4 flex-none text-ink-3 transition-transform duration-150 group-open/groupe:rotate-180"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-line">
          {communs ? <p className="texte-meta border-b border-line bg-surface-2 px-ligne py-2 text-ink-3">{communs}</p> : null}
          {lignes}
        </div>
      </details>
    );
  return (
    <section aria-labelledby={`groupe-${cle}`} className="grid grid-cols-1 gap-2">
      <div className="grid gap-0.5">
        <h2 id={`groupe-${cle}`} className="titre-carte text-ink">
          {titre} {nombre}
        </h2>
        {communs ? <p className="texte-meta text-ink-3">{communs}</p> : null}
      </div>
      <div className={cadre}>{lignes}</div>
    </section>
  );
}

function LignePassage({
  p,
  horaireSeul,
  passe,
  aVenir,
  propres,
}: {
  p: PassageJureListe;
  horaireSeul: boolean;
  passe: boolean;
  aVenir: boolean;
  propres: ((p: PassageJureListe) => string | null)[];
}) {
  const plage = p.debut && p.fin ? plageHoraire(p.debut, p.fin) : null;
  const faits = propres.map((fait) => fait(p)).filter(Boolean);
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={`/jury/passages/${p.id}`}
        className="group flex min-h-14 items-center gap-3 px-ligne py-2.5 anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover"
      >
        {p.debut && !horaireSeul ? <TuileDate date={p.debut} passe={passe} taille="compacte" className="self-center" /> : null}
        {/* Sans date : une tuile neutre, pour garder la colonne */}
        {p.debut || horaireSeul ? null : (
          <span aria-hidden="true" className="grid h-11 w-11 flex-none place-items-center rounded-tuile border border-line bg-surface-2 text-ink-3">
            <CalendarClock className="size-[18px]" strokeWidth={1.75} />
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate text-[0.9375rem] leading-snug font-semibold text-ink">{p.candidat}</span>
          <span className="texte-meta flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-ink-3">
            {p.debut && !horaireSeul ? <span className="sr-only">{jourSemaine(p.debut)}</span> : null}
            <span className="whitespace-nowrap text-ink-2 tabular-nums">{plage ?? (p.debut ? heure(p.debut) : "Date à venir")}</span>
            {p.resultat ? (
              <span className="tabular-nums">
                {libelleDecisionEcran({ decision: p.resultat.decision, aRetravailler: p.resultat.aRetravailler }, p.resultat.objet)},{" "}
                {formaterNombre(p.resultat.scoreTotal)}/{formaterNombre(p.resultat.scoreMax)}
              </span>
            ) : null}
            {/* « Signée » se tait quand la décision est écrite : elle n'existe qu'une fois la grille signée */}
            {/* Un passage à venir n'attend rien de plus que son heure */}
            {(p.resultat && p.etat === "signee") || (aVenir && p.etat === "a_noter") ? null : (
              <EtatPassage etat={p.etat} criteresNotes={p.criteresNotes} criteresTotal={p.criteresTotal} />
            )}
          </span>
          {faits.length ? <span className="texte-meta line-clamp-2 text-ink-3">{faits.join(" · ")}</span> : null}
        </span>
        <ChevronRight className="size-4 flex-none text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}
