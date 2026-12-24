import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Dans l'administration, la barre de navigation reste : la carte suffit, centrée sur le papier. Une fiche qui sait ce qui
// manque (élève supprimé, formation, offre) pose son propre not-found.tsx avec les props d'IntrouvableAdmin.
// Titre du document : seul le not-found.tsx racine accepte `metadata` ; ici, le <title> de React 19, remonté dans
// <head> devant celui des métadonnées, nomme la page pour l'onglet et les lecteurs d'écran.
export default function PageIntrouvableAdmin() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Page introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin />
    </main>
  );
}
