import type { Profil } from "@/components/eleve/compte/formulaire-profil";
import { FormulaireProfilDiffere } from "@/components/eleve/formulaire-profil-differe";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Carte de l'accueil : le même formulaire que le profil de « Mon compte », pour que les attestations portent le bon nom
// et, au besoin, l'entreprise. Elle vient après la première leçon terminée, plus au premier passage (2026-12-22) : un
// formulaire avant la première leçon retardait le départ. « Enregistrer » ou « Plus tard » la ferment pour de bon
// (User.profilConfirmeLe) ; tout reste modifiable dans Mon compte.
export function CarteProfil({ profil }: { profil: Profil }) {
  return (
    <section aria-labelledby="titre-profil" className={cn(cardVariants(), "grid gap-4 px-5 py-5")}>
      <div className="grid gap-1">
        <h2 id="titre-profil" className="titre-carte text-ink">
          Vos attestations à votre nom
        </h2>
        <p className="texte-meta text-pretty text-ink-3">Vérifiez-le, ajoutez votre entreprise au besoin</p>
      </div>
      <FormulaireProfilDiffere profil={profil} variante="bienvenue" />
    </section>
  );
}
