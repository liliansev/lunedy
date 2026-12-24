import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AllerAuContenu, BarreLaterale, EnteteBarre } from "@/components/barre-laterale";
import { classesBarre } from "@/components/fond-barre";
import { BARRE_FORMATEUR, BarreHauteFormateur, GROUPES_ATTENTE } from "@/components/formateur/navigation-formateur";
import { GroupesLateraux } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { fonctionActive } from "@/lib/fonctions";
import { exigerFormateur } from "@/lib/session";
import { cn } from "@/lib/utils";

// Espace formateur (pack Qualiopi) : les sessions confiées à un intervenant, leurs stagiaires et leur émargement. Pour un
// compte FORMATEUR ou ADMIN seulement (exigerFormateur, lib/session.ts) : sans session, la connexion ; pour un élève,
// l'adresse n'existe pas. Barre latérale claire de l'espace élève (composants partagés), sans recherche.
export default function LayoutFormateur({ children }: LayoutProps<"/formateur">) {
  return (
    <Suspense fallback={<CadreEnAttente />}>
      <CadreFormateur>{children}</CadreFormateur>
    </Suspense>
  );
}

async function CadreFormateur({ children }: { children: ReactNode }) {
  await exigerFormateur();
  // Qualiopi coupé dans les réglages (Fonctions) : l'espace n'existe pas.
  if (!(await fonctionActive("qualiopi"))) notFound();
  return (
    <div className="min-h-dvh bg-background min-[880px]:grid min-[880px]:grid-cols-[232px_minmax(0,1fr)]">
      <AllerAuContenu />
      <BarreLaterale {...BARRE_FORMATEUR} />
      <div className="@container min-w-0 titres-denses">
        <BarreHauteFormateur />
        {/* Cible du lien d'évitement : sous la barre haute, que la barre collante ne recouvre pas */}
        <div id="contenu" tabIndex={-1} className="scroll-mt-[61px] outline-none min-[880px]:scroll-mt-0">
          {children}
        </div>
      </div>
    </div>
  );
}

// Le temps de lire la session : la barre et son lien, le logo dans la barre haute. Rien ne lit la session ici.
function CadreEnAttente() {
  return (
    <div className="min-h-dvh bg-background min-[880px]:grid min-[880px]:grid-cols-[232px_minmax(0,1fr)]" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <aside className={cn("sticky top-0 hidden h-dvh flex-col border-r border-line min-[880px]:flex", classesBarre("eleve"))}>
        <EnteteBarre variante="eleve" />
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4">
          <GroupesLateraux groupes={GROUPES_ATTENTE} variante="eleve" />
        </div>
      </aside>
      <div className={cn("flex h-[60px] items-center border-b border-line px-2 sm:px-3 min-[880px]:hidden", classesBarre("eleve"))}>
        <span className="size-11" aria-hidden="true" />
        <Logo href="/formateur" compact />
      </div>
    </div>
  );
}
