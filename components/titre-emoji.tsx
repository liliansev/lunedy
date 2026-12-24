import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Emoji en tête d'un titre (« 🎬 Module 0 - Introduction », « 👋 Bienvenue… ») : un pictogramme, éventuellement suivi
// d'un sélecteur de variante, d'une teinte de peau ou d'une suite liée (👩‍💻), puis une espace. Les chiffres et les
// signes comme © ne comptent pas.
const EMOJI_EN_TETE = /^(\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?)*)\s+/u;

export function separerEmoji(titre: string): { emoji: string | null; reste: string } {
  const trouve = EMOJI_EN_TETE.exec(titre);
  return trouve ? { emoji: trouve[1] ?? null, reste: titre.slice(trouve[0].length) } : { emoji: null, reste: titre };
}

// Titre dont l'emoji de tête prend une case de largeur fixe : un titre sur deux lignes reprend sous le texte, pas sous
// l'emoji (retrait suspendu), et l'emoji n'est pas lu (le titre se suffit). Sans emoji, le titre tel quel.
export function TitreEmoji({ titre, className }: { titre: string; className?: string }) {
  const { emoji, reste } = separerEmoji(titre);
  if (!emoji) return <span className={cn("block", className)}>{typographie(titre)}</span>;
  return (
    <span className={cn("block pl-[1.5em] -indent-[1.5em]", className)}>
      <span aria-hidden="true" className="inline-block w-[1.5em] indent-0">
        {emoji}
      </span>
      {typographie(reste)}
    </span>
  );
}
