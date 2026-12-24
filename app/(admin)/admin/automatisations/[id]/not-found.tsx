import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Automatisation supprimée (ou adresse fausse) : la carte d'état de l'admin, avec le retour à la liste. Le <title> de
// React 19 nomme l'onglet (seul le not-found.tsx racine accepte `metadata`).
export default function AutomatisationIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Automatisation introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette automatisation n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse"
        retour={{ href: "/admin/automatisations", libelle: "Retour aux automatisations" }}
      />
    </main>
  );
}
