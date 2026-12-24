import { Etat, type TonEtat } from "@/components/etat";
import type { EtatGrilleJure } from "@/lib/qualiopi/jury/mes-passages";
import { formaterNombre } from "@/lib/typographie";

// État d'une grille vu par un juré (liste « Mes passages », en-tête d'un passage) : point puis mot, jamais la couleur
// seule (components/etat.tsx). Ce qui attend ce juré est en attention ; le reste en neutre ou en creux.
const ETATS: Record<EtatGrilleJure, { ton: TonEtat; libelle: string }> = {
  a_noter: { ton: "creux", libelle: "À noter" },
  en_cours: { ton: "creux", libelle: "Notation en cours" },
  a_signer: { ton: "attention", libelle: "Prête à signer" },
  signee_autre: { ton: "attention", libelle: "Votre signature manque" },
  signee: { ton: "succes", libelle: "Signée" },
  absent: { ton: "neutre", libelle: "Candidat absent" },
};

export function EtatPassage({ etat, criteresNotes, criteresTotal }: { etat: EtatGrilleJure; criteresNotes: number; criteresTotal: number }) {
  const { ton, libelle } = ETATS[etat];
  return (
    <Etat
      ton={ton}
      detail={
        etat === "en_cours" ? (
          <>
            <span className="tabular-nums">
              {formaterNombre(criteresNotes)}/{formaterNombre(criteresTotal)}
            </span>{" "}
            critères
          </>
        ) : undefined
      }
    >
      {libelle}
    </Etat>
  );
}
