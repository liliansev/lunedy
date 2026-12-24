import { type ComponentProps, Suspense } from "react";
import { VoirEnTantQue } from "@/components/apercu/voir-en-tant-que";
import { utilisateurReel } from "@/lib/session";

// Le bouton « Voir en tant que » (components/apercu/voir-en-tant-que.tsx) pour l'admin réellement connecté, rien pour les
// autres. Dans l'espace élève et la leçon, utilisateurCourant() peut être un compte d'aperçu : c'est la session réelle
// qui décide, pour que l'admin puisse changer de groupe ou d'élève sans repasser par l'administration. Lit la session :
// sous sa propre limite <Suspense>, la barre s'affiche sans l'attendre.
export function VoirEnTantQueAdmin(proprietes: ComponentProps<typeof VoirEnTantQue>) {
  return (
    <Suspense fallback={null}>
      <SiAdmin {...proprietes} />
    </Suspense>
  );
}

async function SiAdmin(proprietes: ComponentProps<typeof VoirEnTantQue>) {
  const reel = await utilisateurReel();
  return reel?.role === "ADMIN" ? <VoirEnTantQue {...proprietes} /> : null;
}
