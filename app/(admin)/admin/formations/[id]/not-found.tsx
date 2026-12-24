import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Formation introuvable (supprimée, ou adresse fausse) : la page le dit et ramène à la liste des formations. Le <title>
// nomme l'onglet (seul le not-found.tsx racine accepte `metadata`).
export default function FormationIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Formation introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette formation n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse."
        retour={{ href: "/admin/formations", libelle: "Retour aux formations" }}
      />
    </main>
  );
}
