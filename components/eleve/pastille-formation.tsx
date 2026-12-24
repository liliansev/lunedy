import { Check } from "lucide-react";
import type { CouleurTag } from "@/generated/prisma/enums";
import { type Matiere, styleMatiere } from "@/lib/matiere";
import { cn } from "@/lib/utils";

// Lettre d'une formation : celle de son mot-titre (« Make », « n8n »), sinon de son titre sans « Formation » devant.
export function monogramme(titre: string, motTitre?: string | null) {
  const base = (motTitre?.trim() || titre.replace(/^formations?\s+(?:de\s+|d[’']\s*)?/i, "")).trim();
  return (base.match(/[\p{L}\p{N}]/u)?.[0] ?? "·").toLocaleUpperCase("fr");
}

// Couleur du groupe d'accès (palette des tags) en teinte de protège-cahier
const MATIERE_TAG: Record<CouleurTag, Matiere> = {
  SARCELLE: "menthe",
  ORANGE: "orange",
  BLEU: "bleu",
  ROSE: "rose",
  OLIVE: "vert",
  VIOLET: "violet",
};

const TAILLES = {
  // Barre latérale et tiroir, à la place exacte du carré d'une icône
  sm: "size-[22px] rounded-noeud text-xs",
  // Lignes de liste (accueil, Mes documents, Mon compte)
  md: "size-9 rounded-tuile text-[0.9375rem]",
  // Carte « Reprendre »
  lg: "size-12 rounded-xl text-[1.3125rem]",
} as const;

// Pastille d'une formation : un protège-cahier à la couleur de son groupe d'accès (palette fixe des tags, réglée par
// l'admin), sa lettre à l'encre ; jamais le logo de l'éditeur. La même partout où une formation est nommée : barre
// latérale, accueil, carte « Reprendre », Mes documents, Mon compte. Sans couleur connue, jaune. `terminee` : coche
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
      style={styleMatiere(couleur ? MATIERE_TAG[couleur] : "jaune")}
      className={cn(
        "relative grid flex-none place-items-center bg-(--matiere) font-heading leading-none font-bold text-encre-matiere select-none",
        TAILLES[taille],
        className,
      )}
    >
      {monogramme(titre, motTitre)}
      {terminee && taille !== "sm" ? (
        <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-marque-trait text-on-trait ring-2 ring-surface">
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      ) : null}
    </span>
  );
}
