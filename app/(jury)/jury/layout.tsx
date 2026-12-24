import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AllerAuContenu, BarreLaterale, EnteteBarre } from "@/components/barre-laterale";
import { classesBarre } from "@/components/fond-barre";
import { BARRE_JURY, BarreHauteJury, GROUPES_ATTENTE_JURY } from "@/components/jury/navigation-jury";
import { GroupesLateraux } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { fonctionActive } from "@/lib/fonctions";
import { exigerJure } from "@/lib/session";
import { cn } from "@/lib/utils";

// Espace jury (pack Qualiopi, épreuves de certification) : les passages où le compte est désigné juré, leur grille à
// noter et à signer. Pour un compte JURY, FORMATEUR ou ADMIN (exigerJure, lib/session.ts) : sans session, la
// connexion ; pour un élève, l'adresse n'existe pas. Chaque passage se vérifie ensuite (passagePourJure). Barre
// latérale claire de l'espace élève (composants partagés), sans recherche, comme l'espace formateur.
export default function LayoutJury({ children }: LayoutProps<"/jury">) {
  return (
    <Suspense fallback={<CadreEnAttente />}>
      <CadreJury>{children}</CadreJury>
    </Suspense>
  );
}

async function CadreJury({ children }: { children: ReactNode }) {
  await exigerJure();
  // Qualiopi coupé dans les réglages (Fonctions) : l'espace n'existe pas.
  if (!(await fonctionActive("qualiopi"))) notFound();
  return (
    <div className="min-h-dvh bg-background min-[880px]:grid min-[880px]:grid-cols-[232px_minmax(0,1fr)]">
      <AllerAuContenu />
      <BarreLaterale {...BARRE_JURY} />
      <div className="@container min-w-0 titres-denses">
        <BarreHauteJury />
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
          <GroupesLateraux groupes={GROUPES_ATTENTE_JURY} variante="eleve" />
        </div>
      </aside>
      <div className={cn("flex h-[60px] items-center border-b border-line px-2 sm:px-3 min-[880px]:hidden", classesBarre("eleve"))}>
        <span className="size-11" aria-hidden="true" />
        <Logo href="/jury" compact />
      </div>
    </div>
  );
}
