import { GraduationCap, Layers, Lock, MonitorPlay, PlayCircle, type LucideIcon } from "lucide-react";
import { Fragment } from "react";
import { dateCourte, suite } from "@/components/eleve/format";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { Badge } from "@/components/ui/badge";
import type { ResultatRecherche, Segment } from "@/lib/recherche";
import { FINE, INSECABLE, nomCite, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Un résultat de recherche, partagé par la page /recherche et la palette (⌘K) : sans hook, rendu côté serveur comme
// dans le navigateur. Mots trouvés surlignés par <mark>.

export function TexteSurligne({ segments }: { segments: Segment[] }) {
  return segments.map((s, i) =>
    s.trouve ? (
      <mark key={i} className="rounded-[3px] bg-surligneur px-px text-ink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
        {s.texte}
      </mark>
    ) : (
      <Fragment key={i}>{typographie(s.texte)}</Fragment>
    ),
  );
}

const ICONE_GENRE: Record<"formation" | "module" | "rediffusion", LucideIcon> = { formation: GraduationCap, module: Layers, rediffusion: MonitorPlay };
const LIBELLE_GENRE = { formation: "Formation", module: "Module", rediffusion: "Rediffusion" } as const;

function libelle(r: ResultatRecherche) {
  if (r.genre === "lecon") return r.typeLecon ? LIBELLE_TYPE[r.typeLecon] : "Leçon";
  if (r.genre === "rediffusion" && r.date) return `${LIBELLE_GENRE.rediffusion}${INSECABLE}· live du ${dateCourte(r.date)}`;
  return LIBELLE_GENRE[r.genre];
}

// Où se trouve le résultat, en surtitre : « Vidéo · Make · Découverte », « Module · Make · 8 leçons »,
// « Formation · 12 modules · 94 leçons », « Rediffusion · live du 26 oct. · Make ». `sansFormation` : la page groupe
// les résultats sous le nom de leur formation, la ligne ne le répète pas (2026-11-13).
export function situationDe(r: ResultatRecherche, sansFormation = false) {
  const formation = sansFormation ? null : r.formation;
  if (r.genre === "formation") return suite(libelle(r), r.detail);
  if (r.genre === "module") return suite(libelle(r), formation, r.detail);
  if (r.genre === "rediffusion") return suite(libelle(r), formation);
  return suite(libelle(r), formation, r.module);
}

export function IconeResultat({ resultat: r, compact = false }: { resultat: ResultatRecherche; compact?: boolean }) {
  const fermee = Boolean(r.ouvreLe || r.apres);
  const Icone = fermee ? Lock : r.genre === "lecon" && r.typeLecon ? ICONE_TYPE[r.typeLecon] : r.genre === "lecon" ? PlayCircle : ICONE_GENRE[r.genre];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-[10px]",
        compact ? "size-7" : "size-8",
        fermee ? "bg-surface-2 text-ink-3" : "bg-accent-soft text-ink",
      )}
    >
      <Icone className={compact ? "size-3.5" : "size-4"} strokeWidth={1.75} />
    </span>
  );
}

// `compact` (palette) : titre en 14,5 px, un seul passage d'une ligne. Sinon (page) : titre de carte, passage de deux
// lignes, précision (leçon de la rediffusion, nombre de leçons) en méta. `sansFormation` : voir situationDe.
export function ContenuResultat({
  resultat: r,
  compact = false,
  sansFormation = false,
}: {
  resultat: ResultatRecherche;
  compact?: boolean;
  sansFormation?: boolean;
}) {
  return (
    <span className={cn("grid min-w-0 flex-1 content-start", compact ? "gap-0.5" : "gap-1")}>
      {/* Au téléphone, le surtitre tient sur une ligne (tronqué, le titre dit le reste) ; plus large, deux lignes au plus. */}
      <span className={cn("surtitre block", compact ? "truncate" : "truncate @min-[560px]:line-clamp-2 @min-[560px]:whitespace-normal")}>
        {situationDe(r, sansFormation)}
      </span>
      <span className={cn("block text-ink", compact ? "text-[0.90625rem] leading-snug font-semibold" : "titre-carte")}>
        <TexteSurligne segments={r.titre} />
        {r.brouillon ? (
          <Badge variant="neutre" className="ml-2 align-[0.125em]">
            Brouillon
          </Badge>
        ) : null}
      </span>
      {r.ouvreLe ? (
        <span className="texte-meta flex items-center gap-1.5 text-ink-3">
          <Lock className="size-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          S’ouvre le {r.ouvreLe}
        </span>
      ) : r.apres ? (
        // Leçons dans l'ordre : la leçon se trouve, et le résultat dit ce qui l'ouvre (revue du 2026-12-04, B6).
        <span className="texte-meta flex min-w-0 items-center gap-1.5 text-ink-3">
          <Lock className="size-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className={cn("min-w-0", compact && "truncate")}>S’ouvre après {nomCite(r.apres)}</span>
        </span>
      ) : null}
      {r.chapitre ? (
        <span className={cn("flex min-w-0 items-baseline gap-2 text-ink-2", compact ? "texte-meta" : "text-sm")}>
          <span className="donnee shrink-0 text-ink-3">{r.chapitre.moment}</span>
          <span className={cn("min-w-0", compact && "truncate")}>
            <span className="text-ink-3">Chapitre{FINE}: </span>
            <TexteSurligne segments={r.chapitre.titre} />
          </span>
        </span>
      ) : null}
      {r.extrait && !(compact && r.chapitre) ? (
        <span className={cn("block text-ink-2", compact ? "texte-meta line-clamp-1" : "line-clamp-2 max-w-texte text-sm leading-normal")}>
          <TexteSurligne segments={r.extrait} />
        </span>
      ) : null}
      {r.genre === "rediffusion" && r.detail && !compact ? (
        <span className="texte-meta block truncate text-ink-3">
          Leçon{FINE}: {r.detail}
        </span>
      ) : null}
    </span>
  );
}
