import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { IndicateursResultats } from "@/lib/qualiopi/indicateurs";
import { dateInsecable, formaterNombre, INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Indicateurs de résultats (indicateur 2) en bande de tuiles, au dessin de la bande des statistiques : un libellé, une
// valeur, sa base (« sur 12 réponses »), une définition. Sous 3 réponses, la tuile dit « Pas encore assez de données »
// au lieu d'un taux. Sert au tableau Qualiopi, à la page publique des indicateurs et à la page de programme d'une
// formation. La tuile « Blocs validés au jury » (indicateur 3, épreuves de certification) n'apparaît que s'il y a des
// passages jugés : un organisme sans jury ne la voit jamais.

const UNE_DECIMALE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export const dateDuJour = (d: Date) => dateInsecable(format(d, "do MMMM yyyy", { locale: fr }));

const base = (n: number, un: string, plusieurs: string) => `sur ${formaterNombre(n)}${INSECABLE}${n > 1 ? plusieurs : un}`;

type Tuile = { cle: string; libelle: string; valeur: ReactNode | null; base: string; definition: string };

function tuiles(ind: IndicateursResultats): Tuile[] {
  const { satisfaction: s, completion, abandon, realisation: r, acquis: a, reclamations: rec, certification: jury } = ind;
  const certification: Tuile[] = jury.echantillon
    ? [
        {
          cle: "certification",
          libelle: "Réussite au jury",
          valeur: jury.suffisant && jury.valeur !== null ? pourcentage(jury.valeur) : null,
          base: base(jury.echantillon, "passage jugé", "passages jugés"),
          definition: jury.dernierLe
            ? `Décisions favorables du jury. Dernier jury le ${dateDuJour(jury.dernierLe)}`
            : "Passages jugés dont la décision du jury est favorable",
        },
      ]
    : [];
  return [
    {
      cle: "satisfaction",
      libelle: "Satisfaction",
      valeur:
        s.suffisant && s.moyenne !== null ? (
          <>
            {UNE_DECIMALE.format(s.moyenne)}
            <span className="text-base font-normal text-ink-3">
              {INSECABLE}/{INSECABLE}5
            </span>
          </>
        ) : null,
      base: base(s.echantillon, "réponse", "réponses"),
      definition:
        s.suffisant && s.partSatisfaits !== null
          ? `${pourcentage(s.partSatisfaits)} de notes de 4 ou 5, à la fin de la formation`
          : "Note moyenne donnée à la fin de la formation",
    },
    {
      cle: "completion",
      libelle: "Formation terminée",
      valeur: completion.suffisant && completion.valeur !== null ? pourcentage(completion.valeur) : null,
      base: base(completion.echantillon, "sortie", "sorties"),
      definition: "Stagiaires sortis qui ont terminé leur parcours",
    },
    {
      cle: "abandon",
      libelle: "Abandon",
      valeur: abandon.suffisant && abandon.valeur !== null ? pourcentage(abandon.valeur) : null,
      base: base(abandon.echantillon, "sortie", "sorties"),
      definition: "Stagiaires sortis avant la fin",
    },
    {
      cle: "realisation",
      libelle: "Réalisation",
      valeur: r.suffisant && r.valeur !== null ? pourcentage(r.valeur) : null,
      base: base(r.echantillon, "stagiaire", "stagiaires"),
      definition: r.heuresPrevues
        ? `${UNE_DECIMALE.format(r.heuresRealisees)}${INSECABLE}h réalisées sur ${UNE_DECIMALE.format(r.heuresPrevues)}${INSECABLE}h prévues`
        : "Heures réalisées sur heures prévues",
    },
    {
      cle: "acquis",
      libelle: "Progression des acquis",
      valeur:
        a.suffisant && a.progression !== null ? (
          <>
            {a.progression > 0 ? "+" : a.progression < 0 ? "−" : ""}
            {UNE_DECIMALE.format(Math.abs(a.progression))}
            <span className="text-base font-normal text-ink-3">{INSECABLE}points</span>
          </>
        ) : null,
      base: base(a.echantillon, "stagiaire", "stagiaires"),
      definition:
        a.suffisant && a.entree !== null && a.sortie !== null
          ? `De ${pourcentage(a.entree)} à l’entrée à ${pourcentage(a.sortie)} à la sortie`
          : "Score à la sortie moins score à l’entrée",
    },
    ...certification,
    {
      cle: "reclamations",
      libelle: "Réclamations",
      valeur: formaterNombre(rec.nombre),
      base: rec.nombre ? `dont ${formaterNombre(rec.traitees)} traitée${rec.traitees > 1 ? "s" : ""}` : "aucune sur la période",
      definition:
        rec.delaiMoyenJours !== null
          ? `Traitées en ${UNE_DECIMALE.format(rec.delaiMoyenJours)}${INSECABLE}jour${rec.delaiMoyenJours >= 2 ? "s" : ""} en moyenne`
          : "Délai moyen de traitement, dès la première traitée",
    },
  ];
}

// Cases vides qui complètent la dernière rangée, sur 2 colonnes puis sur `large` (dès 960 px de conteneur). Chaque case
// dit sous quelle grille elle se montre.
function casesRestantes(n: number, large: number): string[] {
  const etroites = (2 - (n % 2)) % 2;
  const larges = (large - (n % large)) % large;
  return Array.from({ length: Math.max(etroites, larges) }, (_, i) => {
    if (i < etroites && i < larges) return "";
    return i < etroites ? "@min-[960px]:hidden" : "hidden @min-[960px]:block";
  });
}

// Phrase de contexte : « Données au 14 novembre 2026, sur 38 stagiaires, du 14 novembre 2025 au 14 novembre 2026 ».
// `courte` (pages publiques, sous un titre : une ligne à 393 px) : « Au 14 novembre 2026, sur 38 stagiaires », la période
// étant dite dans la note sous la bande (`NoteIndicateurs`).
export function ContexteIndicateurs({ indicateurs, className, courte = false }: { indicateurs: IndicateursResultats; className?: string; courte?: boolean }) {
  const { calculeLe, periode, stagiaires } = indicateurs;
  const echantillon = `${formaterNombre(stagiaires)}${INSECABLE}stagiaire${stagiaires > 1 ? "s" : ""}`;
  return (
    <p className={cn("texte-meta text-pretty text-ink-3", className)}>
      {courte ? (
        <>
          Au {dateDuJour(calculeLe)}, sur {echantillon}
        </>
      ) : (
        <>
          Données au {dateDuJour(calculeLe)}, sur {echantillon}, du {dateDuJour(periode.debut)} au {dateDuJour(periode.fin)}
        </>
      )}
    </p>
  );
}

// Note de lecture des pages publiques, sous la bande : la période mesurée, le seuil d'affichage et les deux définitions
// qui ne se devinent pas
// `repliee` (administration) : une ligne qui s'ouvre
export function NoteIndicateurs({ indicateurs, className, repliee = false }: { indicateurs: IndicateursResultats; className?: string; repliee?: boolean }) {
  const { periode } = indicateurs;
  if (repliee)
    return (
      <details className="group/note -my-2">
        <summary className="texte-meta relative inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
          Comment lire ces chiffres
          <ChevronDown className="size-3.5 transition-transform duration-150 group-open/note:rotate-180" strokeWidth={1.75} aria-hidden="true" />
        </summary>
        <NoteIndicateurs indicateurs={indicateurs} className="pb-2" />
      </details>
    );
  return (
    <p className={cn("texte-meta max-w-texte text-pretty text-ink-3", className)}>
      Stagiaires en formation du {dateDuJour(periode.debut)} au {dateDuJour(periode.fin)}. Un taux s’affiche à partir de 3{INSECABLE}réponses. La satisfaction
      est la note moyenne donnée à la fin de la formation, sur 5{INSECABLE}; la réalisation rapporte les heures suivies aux heures prévues.
    </p>
  );
}

// `publique` : pages /indicateurs et /programme, sans le compte des réclamations (avec peu de stagiaires, il identifierait
// quelqu'un). Au téléphone, l'administration lit le chiffre et sa base ; la définition reste sur les pages publiques.
export function IndicateursResultatsBande({
  indicateurs,
  titreId,
  className,
  publique = false,
}: {
  indicateurs: IndicateursResultats;
  titreId?: string;
  className?: string;
  publique?: boolean;
}) {
  const liste = tuiles(indicateurs).filter((t) => !publique || t.cle !== "reclamations");
  // Sept tuiles : quatre puis trois, plutôt qu'une seule sur sa rangée
  const large = liste.length > 6 ? 4 : 3;
  return (
    <Card
      role="list"
      aria-labelledby={titreId}
      className={cn(
        "grid grid-cols-2 gap-px bg-line py-0 dark:border-line-strong",
        large === 4 ? "@min-[960px]:grid-cols-4" : "@min-[960px]:grid-cols-3",
        className,
      )}
    >
      {liste.map((t) => (
        <div key={t.cle} role="listitem" className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-1 bg-surface px-4 py-3 @min-[600px]:p-6">
          <span className="min-w-0 text-sm text-ink-2">{t.libelle}</span>
          {t.valeur === null ? (
            <span className="self-center text-sm font-medium text-ink-3 @min-[600px]:mt-2 @min-[600px]:text-base">Pas encore assez de données</span>
          ) : (
            <span className="chiffre-cle @min-[600px]:mt-2">{t.valeur}</span>
          )}
          <span className="texte-meta text-ink-3">{t.base}</span>
          <p className={cn("mt-2 text-xs text-pretty text-ink-3", !publique && "@max-[599px]:hidden")}>{t.definition}</p>
        </div>
      ))}
      {/* Cases restantes de la dernière rangée, sur 2 colonnes puis sur 3 ou 4 (cinq à sept tuiles selon la bande et la tuile du
          jury) : elles prennent la couleur de la carte, sinon le fond de filet de la grille y faisait un bloc gris */}
      {casesRestantes(liste.length, large).map((classes, i) => (
        <div key={i} aria-hidden="true" className={cn("row-span-4 bg-surface", classes)} />
      ))}
    </Card>
  );
}
