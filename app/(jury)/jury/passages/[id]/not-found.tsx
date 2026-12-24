import { IntrouvableAdmin } from "@/components/admin/introuvable-admin";
import { marque } from "@/lib/marque";

// Passage qui n'existe pas, ou dont ce compte n'est pas juré : la page ne dit pas lequel et ramène à ses passages.
export default function PassageJuryIntrouvable() {
  return (
    <main className="grid min-h-[calc(100dvh-61px)] min-[880px]:min-h-dvh">
      <title>{`Passage introuvable · ${marque.nomCourt}`}</title>
      <IntrouvableAdmin
        titre="Ce passage ne vous est pas confié"
        texte="Il a été supprimé, ou confié à un autre juré"
        retour={{ href: "/jury", libelle: "Retour à mes passages" }}
      />
    </main>
  );
}
