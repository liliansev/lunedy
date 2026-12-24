import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Session qui n'existe pas ou plus (supprimée, ou adresse mal recopiée) : la page le dit et ramène à la liste.
export default function SessionIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-panneau">
      <title>{`Session introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette session n’existe plus"
        texte="Elle a été supprimée, ou l’adresse est fausse"
        retour={{ href: "/admin/sessions", libelle: "Retour aux sessions" }}
      />
    </main>
  );
}
