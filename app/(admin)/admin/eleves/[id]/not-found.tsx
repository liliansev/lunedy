import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Fiche d'un élève qui n'existe pas ou plus : son compte a été supprimé (par lui, depuis « Mon compte »), ou l'adresse a
// été mal recopiée. La page le dit et ramène à la liste. Le <title> de React 19 nomme l'onglet (seul le not-found.tsx
// racine accepte `metadata`).
export default function EleveIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Élève introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cet élève n’existe plus"
        texte="Il a été supprimé, ou l’adresse est fausse"
        retour={{ href: "/admin/eleves", libelle: "Retour aux élèves" }}
      />
    </main>
  );
}
