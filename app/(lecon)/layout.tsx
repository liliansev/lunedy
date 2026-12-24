import { type ReactNode, Suspense } from "react";
import { BandeauApercu } from "@/components/apercu/bandeau-apercu";
import { AllerAuContenu } from "@/components/barre-laterale";
import { ChatEleve } from "@/components/eleve/chat/chat-eleve";
import { RaccourcisEleve } from "@/components/raccourcis/raccourcis-eleve";

// Mode cinéma : la leçon sort de la mise en page à barre latérale de l'espace élève. Sa bande sombre porte une barre
// fine (menu en tiroir avec le compte, retour à la formation, module) ; l'adresse ne change pas
// (/formations/[slug]/[lecon]), la page de la formation reste dans app/(eleve). La session se vérifie dans la page
// (exigerUtilisateur), sous son loading.tsx, comme dans l'espace élève ; proxy.ts renvoie déjà vers la connexion sans
// cookie. Le conteneur sert aux requêtes de largeur de la page (programme à côté du lecteur dès 1 000 px) ; nommé «
// lecon » pour que les éléments posés dans une scène (elle-même conteneur) puissent encore lire la largeur de la page.
// En aperçu (« Afficher en tant que membre », lib/apercu.ts), la bande de l'aperçu en tête de page. Bulle du chat
// d'aide (lib/chat.ts) comme dans l'espace élève : la même, gardée d'une page à l'autre.
export default function LayoutLecon({ children }: { children: ReactNode }) {
  return (
    <div className="@container/lecon min-h-dvh bg-background">
      <AllerAuContenu />
      <RaccourcisEleve />
      <BandeauApercu />
      {children}
      <Suspense fallback={null}>
        <ChatEleve />
      </Suspense>
    </div>
  );
}
