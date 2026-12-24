import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { VARIABLE_TAG } from "@/components/tag";
import type { CouleurTag } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

// Lettre d'une formation : celle de son mot-titre (« Make », « n8n »), sinon de son titre sans « Formation » devant.
export function monogramme(titre: string, motTitre?: string | null) {
  const base = (motTitre?.trim() || titre.replace(/^formations?\s+(?:de\s+|d[’']\s*)?/i, "")).trim();
  return (base.match(/[\p{L}\p{N}]/u)?.[0] ?? "·").toLocaleUpperCase("fr");
}

const TAILLES = {
  // Barre latérale et tiroir, à la place exacte de l'icône de 16 px (barre resserrée du 2026-12-10)
  sm: "size-4 rounded-[4px] text-[0.625rem]",
  // Lignes de liste (accueil, Mes documents, Mon compte)
  md: "size-9 rounded-tuile text-[0.9375rem]",
  // Carte « Reprendre »
  lg: "size-12 rounded-xl text-[1.3125rem]",
} as const;

// Pastille d'une formation : un carré plein à la couleur de son groupe d'accès (palette fixe des tags, réglée par
// l'admin), sa lettre en blanc ; jamais le logo de l'éditeur. La même partout où une formation est nommée : barre
// latérale, accueil, carte « Reprendre », Mes documents, Mon compte. Sans couleur connue, l'encre. `terminee` : coche
// dans un rond d'accent au coin (md et lg seulement). Décorative : le titre de la formation est toujours écrit à côté.
export function PastilleFormation({
  titre,
  motTitre,
  couleur,
  taille = "md",
  terminee = false,
  className,
}: {
  titre: string;
  motTitre?: string | null;
  couleur: CouleurTag | null;
  taille?: keyof typeof TAILLES;
  terminee?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ "--teinte": couleur ? VARIABLE_TAG[couleur] : "var(--ink-2)" } as CSSProperties}
      className={cn(
        "relative grid flex-none place-items-center leading-none font-bold tracking-[-0.02em] text-white select-none",
        // Un léger dégradé et un filet intérieur : la pastille se tient sur le papier comme sur la barre grise ; en sombre,
        // la teinte (plus claire dans ce thème) est assombrie pour garder la lettre blanche lisible.
        "bg-[linear-gradient(155deg,color-mix(in_oklab,var(--teinte)_82%,white),var(--teinte)_70%)] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08),inset_0_1px_0_rgb(255_255_255/0.18)]",
        "dark:bg-[linear-gradient(155deg,color-mix(in_oklab,var(--teinte)_78%,black),color-mix(in_oklab,var(--teinte)_62%,black))] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]",
        TAILLES[taille],
        className,
      )}
    >
      {monogramme(titre, motTitre)}
      {terminee && taille !== "sm" ? (
        <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-marque-trait text-white ring-2 ring-surface">
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      ) : null}
    </span>
  );
}
