import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Session qui n'existe pas, ou qui n'est pas confiée à ce formateur : la page ne dit pas laquelle et ramène à ses sessions.
export default function SessionFormateurIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-dvh">
      <title>{`Session introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Cette session ne vous est pas confiée"
        texte="Elle a été supprimée, ou confiée à un autre formateur"
        retour={{ href: "/formateur", libelle: "Retour à mes sessions" }}
      />
    </main>
  );
}
