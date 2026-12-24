import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageIntrouvable } from "@/components/page-introuvable";
import { buttonVariants } from "@/components/ui/button";
import { marque } from "@/lib/marque";

// Vitrine d'une offre retirée, archivée ou jamais publiée (ou adresse fausse) : on le dit en une ligne, et le bouton
// mène à ce qui est en vente (page « Catalogue »). Le <title> de React 19 nomme l'onglet (seul le not-found.tsx racine accepte `metadata`).
export default function OffreIntrouvable() {
  return (
    <main className="grid min-h-ecran-eleve">
      <title>{`Offre introuvable · ${marque.nomCourt}`}</title>
      <PageIntrouvable
        titre="Cette offre n’est plus proposée"
        texte="Elle a été retirée de la vente"
        actions={
          <Link href="/catalogue" className={buttonVariants()}>
            <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Voir les offres ouvertes
          </Link>
        }
      />
    </main>
  );
}
