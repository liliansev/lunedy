import { BandeauApercu } from "@/components/apercu/bandeau-apercu";
import { VoirEnTantQueAdmin } from "@/components/apercu/voir-en-tant-que-admin";
import { AllerAuContenu, BarreLaterale } from "@/components/barre-laterale";
import { BarreHaute } from "@/components/barre-haute";
import { BarreOnglets } from "@/components/eleve/barre-onglets";
import { ChatEleve } from "@/components/eleve/chat/chat-eleve";
import { BARRE_ELEVE } from "@/components/eleve/navigation-eleve";
import { RedirectionFormateur } from "@/components/formateur/redirection-formateur";
import { RaccourcisEleve } from "@/components/raccourcis/raccourcis-eleve";
import { Suspense } from "react";

// La même navigation dans la barre latérale et, sous 880 px, dans le tiroir de l'onglet « Menu » de la barre d'onglets
// du bas (components/eleve/barre-onglets.tsx, avec Accueil, Lives et Rechercher) ; la barre haute n'y garde que le logo.
// En aperçu (« Afficher en tant que membre », lib/apercu.ts), la bande de l'aperçu en tête de la colonne du contenu :
// au-dessus de la barre haute au téléphone, à côté de la barre latérale (collante, haute d'un écran) sur ordinateur.
// Sous 880 px, la colonne du contenu s'écarte de la barre d'onglets (--barre-onglets, posée par elle) : rien ne passe
// dessous. Pour un admin, « Voir en tant que » (components/apercu/voir-en-tant-que.tsx) : au pied de la barre latérale,
// et en bouton icône dans la barre haute au téléphone. Bulle du chat d'aide en bas à droite (lib/chat.ts), au-dessus de
// la barre d'onglets au téléphone (globals.css) ; la colonne lui laisse sa place en fin de page (--reserve-bulle).
export default function LayoutEleve({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-background min-[880px]:grid min-[880px]:grid-cols-[232px_minmax(0,1fr)]">
      <AllerAuContenu />
      {/* Formateur (pack Qualiopi) : l'accueil le renvoie vers /formateur */}
      <Suspense fallback={null}>
        <RedirectionFormateur />
      </Suspense>
      <RaccourcisEleve />
      <BarreLaterale {...BARRE_ELEVE} />
      <div className="@container/espace min-w-0 pb-[calc(var(--barre-onglets,0px)+var(--reserve-bulle,0px))]">
        <BandeauApercu />
        <BarreHaute {...BARRE_ELEVE} aDroite={<VoirEnTantQueAdmin apparence="icone" />} />
        {/* Cible du lien d'évitement : sous la barre haute (52 px et son filet), que la barre collante ne recouvre pas */}
        <div id="contenu" tabIndex={-1} className="scroll-mt-[53px] outline-none min-[880px]:scroll-mt-0">
          {children}
        </div>
      </div>
      <BarreOnglets />
      {/* Chat d'aide (Chatwoot, lib/chat.ts) : élève connecté seulement ; il lit la session */}
      <Suspense fallback={null}>
        <ChatEleve />
      </Suspense>
    </div>
  );
}
