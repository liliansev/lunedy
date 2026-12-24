import { ChevronDown, FileText } from "lucide-react";
import type { Profil } from "@/components/eleve/compte/formulaire-profil";
import { FormulaireProfilDiffere } from "@/components/eleve/formulaire-profil-differe";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Carte de l'accueil : le même formulaire que le profil de « Mon compte », pour que les attestations portent le bon nom
// et, au besoin, l'entreprise. Elle vient après la première leçon terminée, plus au premier passage (2026-12-22) : un
// formulaire avant la première leçon retardait le départ. « Enregistrer » ou « Plus tard » la ferment pour de bon
// (User.profilConfirmeLe) ; tout reste modifiable dans Mon compte. Repliée en une ligne sous « Mes formations » : elle
// n'a rien d'urgent et ne doit pas repousser les formations.
export function CarteProfil({ profil }: { profil: Profil }) {
  return (
    <details className={cn(cardVariants(), "group/profil block")}>
      <summary className="anneau-dedans flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-hover sm:px-5 [&::-webkit-details-marker]:hidden">
        <FileText className="size-[18px] flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span className="grid min-w-0 flex-1">
          <span className="text-[0.9375rem] leading-snug font-semibold text-ink">Vos attestations à votre nom</span>
          <span className="texte-meta truncate text-ink-3">Vérifiez-le, ajoutez votre entreprise</span>
        </span>
        <ChevronDown
          className="size-4 flex-none text-ink-3 transition-transform duration-150 group-open/profil:rotate-180"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-line p-4 sm:p-5">
        <FormulaireProfilDiffere profil={profil} variante="bienvenue" />
      </div>
    </details>
  );
}
