import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CadrePublic } from "@/components/auth/cadre-public";
import { LienContact } from "@/components/contact";
import { CarteIntrouvable } from "@/components/page-introuvable";
import { buttonVariants } from "@/components/ui/button";
import { FINE } from "@/lib/typographie";

export const metadata: Metadata = { title: "Page introuvable", robots: { index: false } };

// Adresse inconnue, hors des routes des espaces : le cadre des pages publiques (logo, grille douce, pied légal), sans
// navigation. Cette page est prérendue : rien n'y dépend de l'adresse ni de la session, et ses libellés valent pour
// tous. « Aller à mon espace » mène à l'accueil, ou à la connexion sans session. L'administration a sa propre page
// introuvable (app/(admin)/admin/not-found.tsx).
export default function Introuvable() {
  return (
    <CadrePublic accueil="/" sansAide>
      <CarteIntrouvable
        actions={
          <Link href="/" className={buttonVariants()}>
            Aller à mon espace
            <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        }
        aideContact
        aide={
          <>
            Un lien reçu ne mène nulle part{FINE}? Écrivez à <LienContact className="lien" />.
          </>
        }
      />
    </CadrePublic>
  );
}
