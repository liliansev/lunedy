import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Grille qui n'existe pas ou plus (supprimée, ou adresse mal recopiée) : la page le dit et ramène à la liste.
export default function GrilleIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Grille introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette grille n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse"
        retour={{ href: "/admin/grilles", libelle: "Retour aux grilles" }}
      />
    </main>
  );
}
