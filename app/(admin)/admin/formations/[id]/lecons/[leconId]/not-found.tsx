import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Leçon introuvable : supprimée, ou l'adresse ne correspond pas à sa formation. La recherche (⌘K) la retrouve si elle
// existe ailleurs. Le <title> nomme l'onglet (seul le not-found.tsx racine accepte `metadata`).
export default function LeconIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Leçon introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette leçon n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse."
        aide="Pour la retrouver dans une autre formation, cherchez son titre avec la recherche (⌘K)."
        retour={{ href: "/admin/formations", libelle: "Retour aux formations" }}
      />
    </main>
  );
}
