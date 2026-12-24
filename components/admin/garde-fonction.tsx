import { BadgeCheck, CalendarDays, FlaskConical, type LucideIcon, MessageCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { EtatVide } from "@/components/etat-vide";
import { type CleFonction, FONCTIONS } from "@/lib/fonctions-base";
import { fonctionActive } from "@/lib/fonctions";
import { organismeCourant } from "@/lib/organisme/contexte";
import { horsOffre } from "@/lib/organisme/offre-hebergee";

// Pages de l'administration d'une fonction qu'on peut couper (/admin/reglages/fonctions) : posé par le layout de chaque
// dossier (Lives, pages Qualiopi). Fonction coupée : la page dit qu'elle l'est et mène à l'interrupteur, sans rien lire
// ni rien montrer d'autre. Rien n'est effacé : la rallumer rend les pages telles qu'elles étaient. Le layout de
// l'administration a déjà vérifié le rôle (exigerAdmin) avant de rendre ces pages.
const ETATS: Record<CleFonction, { Icone: LucideIcon; titre: string; texte: string }> = {
  lives: { Icone: CalendarDays, titre: "Les lives sont coupés", texte: "Rallumez-les dans Réglages, Fonctions" },
  qualiopi: { Icone: BadgeCheck, titre: "Qualiopi est coupé", texte: "Rallumez-le dans Réglages, Fonctions" },
  chat: { Icone: MessageCircle, titre: "Le chat d’aide est coupé", texte: "Rallumez-le dans Réglages, Fonctions" },
  bacASable: { Icone: FlaskConical, titre: "Les bacs à sable sont coupés", texte: "Rallumez-les dans Réglages, Fonctions" },
};

export async function GardeFonction({ cle, children }: { cle: CleFonction; children: ReactNode }) {
  if (await fonctionActive(cle)) return children;
  const { Icone, titre, texte } = ETATS[cle];
  // Plateforme hébergée, fonction que l'offre ne comprend pas : pas d'interrupteur à proposer
  if (horsOffre(organismeCourant()).includes(cle)) {
    return (
      <main className="mx-auto grid w-full max-w-page-fiche content-start px-4 py-contenu sm:px-5">
        <EtatVide
          Icone={Icone}
          titre={`${FONCTIONS.find((f) => f.cle === cle)?.libelle ?? cle} n’est pas dans votre offre`}
          principal
          action={
            <Link href="/admin/actifs" className={buttonVariants({ variant: "outline" })}>
              Voir mon offre
            </Link>
          }
        >
          Votre organisme est sur l’offre Formation
        </EtatVide>
      </main>
    );
  }
  return (
    <main className="mx-auto grid w-full max-w-page-fiche content-start px-4 py-contenu sm:px-5">
      <EtatVide
        Icone={Icone}
        titre={titre}
        principal
        action={
          <Link href="/admin/reglages/fonctions" className={buttonVariants({ variant: "outline" })}>
            Ouvrir les fonctions
          </Link>
        }
      >
        {texte}
      </EtatVide>
    </main>
  );
}
