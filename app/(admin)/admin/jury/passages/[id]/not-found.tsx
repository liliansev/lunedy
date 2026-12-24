import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Passage qui n'existe pas ou plus (retiré de l'épreuve, stagiaire retiré de la session, adresse mal recopiée).
export default function PassageIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Passage introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Ce passage n’existe plus"
        texte="Il a été retiré de l’épreuve, ou l’adresse est fausse"
        retour={{ href: "/admin/sessions", libelle: "Retour aux sessions" }}
      />
    </main>
  );
}
