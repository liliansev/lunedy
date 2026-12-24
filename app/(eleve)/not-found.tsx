import { PageIntrouvable } from "@/components/page-introuvable";
import { marque } from "@/lib/marque";

// Dans l'espace élève, la barre de navigation reste : la carte suffit, sur le fond de l'application. Un segment qui
// sait ce qui manque (offre, formation) pose son propre not-found.tsx avec les props de PageIntrouvable (titre, texte,
// actions, aide). Titre du document : seul le not-found.tsx racine accepte `metadata` ; ici, le <title> de React 19,
// remonté dans <head> devant celui des métadonnées, nomme la page pour l'onglet et les lecteurs d'écran.
export default function IntrouvableEleve() {
  return (
    <main className="grid min-h-ecran-eleve">
      <title>{`Page introuvable · ${marque.nomCourt}`}</title>
      <PageIntrouvable />
    </main>
  );
}
