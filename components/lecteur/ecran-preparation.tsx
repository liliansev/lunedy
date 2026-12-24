import { Hourglass } from "lucide-react";
import { PastilleScene } from "@/components/lecon/affiche-lecon";
import { POSTER_BAS, POSTER_DROITE, POSTER_GAUCHE } from "@/components/lecon/gabarit";
import { Scene, SceneSurtitre, SceneTitre } from "@/components/scene";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Leçon vidéo dont la vidéo n'est pas encore prête (revue B-10) : la même scène que le lecteur avant lecture (trame
// de 30 px, surtitre, titre poster), avec la pastille « Vidéo en préparation » à la place de la reprise et sans bouton
// de lecture ni commandes. `className` : coins et ombre du cadre (bande de la leçon). Utilisable côté serveur.
// `classeTitre` : masque le titre poster quand la page l'écrit déjà sous la scène (téléphone).
export function EcranPreparation({ titre, surtitre, className, classeTitre }: { titre: string; surtitre?: string; className?: string; classeTitre?: string }) {
  return (
    <Scene trame={18} coins="aucun" className={cn("aspect-video w-full", className)} role="img" aria-label={`${titre}${FINE}: vidéo en préparation`}>
      <PastilleScene className="absolute top-[18px] left-[18px]">
        <Hourglass strokeWidth={1.75} aria-hidden="true" />
        Vidéo en préparation
      </PastilleScene>
      <div className={cn("absolute grid gap-2.5", POSTER_DROITE, POSTER_BAS, POSTER_GAUCHE, classeTitre)} aria-hidden="true">
        {surtitre ? <SceneSurtitre>{surtitre}</SceneSurtitre> : null}
        <SceneTitre>{titre}</SceneTitre>
      </div>
    </Scene>
  );
}
