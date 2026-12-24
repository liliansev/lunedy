import type { Indicateur } from "@/lib/statistiques";
import { formaterNombre } from "@/lib/typographie";

// Tuiles d'indicateurs, partagées par l'Accueil de l'administration et la page Statistiques.

// Bande des quatre indicateurs, aussi pour son squelette : deux par rangée au téléphone (tuiles compactes), quatre dès
// 960 px de contenu. Jamais trois tuiles et une seule (REGRESSION-admin-2). Chaque rang a sa teinte de protège-cahier.
export const GRILLE_INDICATEURS =
  "grid grid-cols-2 gap-0 py-0 @min-[960px]:grid-cols-4 *:[--matiere:var(--matiere-jaune)] *:nth-2:[--matiere:var(--matiere-bleu)] *:nth-3:[--matiere:var(--matiere-vert)] *:nth-4:[--matiere:var(--matiere-rose)]";

// Tuile d'indicateur : un chiffre, rien d'autre. Le libellé, la valeur, son évolution (« −111 », la base dite une fois
// au-dessus de la bande depuis le 2026-11-13), puis la définition en légende. Ni icône, ni pastille, ni petite courbe :
// l'évolution sur plusieurs semaines se lit dans la courbe d'activité.
export function Tuile({ k }: { k: Indicateur }) {
  const ecart = k.precedente === null ? null : k.valeur - k.precedente;
  return (
    // Quatre rangées partagées par les tuiles d'une même rangée (subgrid) : libellés, valeurs, comparaisons et définitions
    // s'alignent d'une tuile à l'autre.
    <div className="row-span-4 grid min-w-0 grid-rows-subgrid gap-y-0.5 fond-matiere p-3 @min-[600px]:p-6">
      <span className="min-w-0 text-sm text-ink-2">{k.libelle}</span>
      <span className="chiffre-cle mt-1 @min-[600px]:mt-2">{formaterNombre(k.valeur)}</span>
      {/* La semaine d'avant n'était pas mesurée : rien à comparer. */}
      <span className="texte-meta text-pretty text-ink-2">
        {ecart === null ? (
          "Première semaine mesurée"
        ) : ecart === 0 ? (
          "Stable"
        ) : (
          <>
            <span className="donnee text-ink-2">{ecart > 0 ? `+${formaterNombre(ecart)}` : `−${formaterNombre(-ecart)}`}</span>
            <span className="sr-only"> par rapport aux 7 jours d’avant</span>
          </>
        )}
      </span>
      <p className="mt-1 text-xs @min-[600px]:mt-2 text-pretty text-ink-2">{k.contexte}</p>
    </div>
  );
}
