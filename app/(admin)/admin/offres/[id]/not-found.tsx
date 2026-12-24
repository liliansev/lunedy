import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Offre inconnue (supprimée, ou adresse fausse) : la carte d'état de l'admin, qui dit ce qui manque et ramène à la liste.
// Titre du document par le <title> de React 19 (seul app/not-found.tsx accepte `metadata`).
export default function OffreIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Offre introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette offre n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse"
        retour={{ href: "/admin/offres", libelle: "Retour aux offres" }}
      />
    </main>
  );
}
