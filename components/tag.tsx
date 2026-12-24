import { KeyRound, X } from "lucide-react";
import type { CouleurTag } from "@/generated/prisma/enums";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Variable CSS de chaque teinte de la palette fixe ; reprise par la pastille d'une formation
export const VARIABLE_TAG: Record<CouleurTag, string> = {
  SARCELLE: "var(--tag-sarcelle)",
  ORANGE: "var(--tag-orange)",
  BLEU: "var(--tag-bleu)",
  ROSE: "var(--tag-rose)",
  OLIVE: "var(--tag-olive)",
  VIOLET: "var(--tag-violet)",
};

// Pilule d'un groupe d'accès : 24 px, voile de sa teinte et texte dans sa teinte foncée, 12 px 500 (utilitaires
// fond-tag et texte-tag de globals.css). Plus de point de couleur sur papier gris. `inactif` (accès retiré ou terminé,
// groupe archivé) : la teinte tombe, papier gris et texte en encre 3 barré (4,9:1) ; jamais d'opacité sur le texte. Le
// barré ne se lit pas à l'oreille : le mot est dit aux lecteurs d'écran (« retiré », « terminé », « archivé » ; `true`
// dit « inactif »). `signe` : une clé de 12 px avant le nom, là où un groupe d'accès côtoie des tags
// (components/etiquette.tsx : pilule cernée de sa teinte, sans voile) : fiche élève, automatisations, offres. Le plein
// dit déjà « groupe », la clé le dit sans comparer deux pastilles. `onRetirer` (sélecteur de groupes) : pastille de 28
// px avec une croix de retrait ronde.
export function Tag({
  nom,
  couleur,
  inactif,
  signe,
  onRetirer,
  className,
}: {
  nom: string;
  couleur: CouleurTag;
  inactif?: boolean | "retiré" | "terminé" | "archivé";
  signe?: boolean;
  onRetirer?: () => void;
  className?: string;
}) {
  return (
    <span
      style={{ "--tag": VARIABLE_TAG[couleur] } as React.CSSProperties}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        inactif ? "bg-surface-2 text-ink-3 dark:bg-hover" : "fond-tag texte-tag",
        onRetirer && "h-7 pr-1",
        className,
      )}
    >
      {signe ? (
        <>
          <KeyRound className="-mr-0.5 size-3 flex-none" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Groupe d’accès</span>
        </>
      ) : null}
      {/* `title` : le nom entier au survol quand la pastille est coupée (colonne étroite d'un tableau) */}
      <span title={nom} className={cn("min-w-0 truncate", inactif && "line-through decoration-ink-3")}>
        {nom}
      </span>
      {inactif ? <span className="sr-only">, {inactif === true ? "inactif" : inactif}</span> : null}
      {onRetirer ? (
        <button
          type="button"
          onClick={onRetirer}
          aria-label={`Retirer ${guillemets(nom)}`}
          className="relative grid size-5 flex-none place-items-center rounded-full transition-colors duration-150 ease-fil after:absolute after:-inset-1 pointer-coarse:after:-inset-3 hover:bg-[color-mix(in_srgb,var(--tag)_22%,transparent)]"
        >
          <X className="size-3" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}

// Groupes d'accès en tableau : les `max` premiers, puis une pastille « +N » de même hauteur (papier gris, mono 12 px)
// qui nomme les autres aux lecteurs d'écran et au survol (title). La rangée ne passe jamais sur plus de deux lignes.
// Ex. : <GroupeTags tags={eleve.groupes.map((g) => ({ nom: g.nom, couleur: g.couleur, inactif: g.retire && "retiré" }))} />
export type TagAffiche = { nom: string; couleur: CouleurTag; inactif?: boolean | "retiré" | "terminé" | "archivé" };

export function GroupeTags({ tags, max = 2, className }: { tags: TagAffiche[]; max?: number; className?: string }) {
  const visibles = tags.length > max + 1 ? tags.slice(0, max) : tags;
  const autres = tags.slice(visibles.length);
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}>
      {visibles.map((t) => (
        <Tag key={t.nom} nom={t.nom} couleur={t.couleur} inactif={t.inactif} className="max-w-full" />
      ))}
      {autres.length ? <TagReste noms={autres.map((t) => t.nom)} /> : null}
    </span>
  );
}

export function TagReste({ noms, className }: { noms: string[]; className?: string }) {
  const liste = noms.join(", ");
  return (
    <span
      title={liste}
      className={cn(
        "inline-flex h-6 flex-none items-center rounded-full bg-surface-2 px-2 text-xs font-medium text-ink-2 tabular-nums dark:bg-hover",
        className,
      )}
    >
      <span aria-hidden="true">+{noms.length}</span>
      <span className="sr-only">
        et {noms.length} autre{noms.length > 1 ? "s" : ""}
        {FINE}: {liste}
      </span>
    </span>
  );
}
