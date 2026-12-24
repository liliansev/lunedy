import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Ce que la suppression du compte efface et ce qu'elle garde, dans la fenêtre de confirmation seulement : la page « Mon
// compte » n'en garde que « Définitif : rien ne pourra être restauré » et le bouton (2026-11-13, le détail se lit au
// moment d'agir).
export function ConsequencesSuppression({ className }: { className?: string }) {
  return (
    <ul className={cn("grid max-w-texte list-disc gap-1 pl-5 text-[0.9375rem] text-pretty text-ink-2 marker:text-ink-3", className)}>
      <li>Vos accès, votre progression, vos notes, vos livrables, vos présences aux lives, vos sujets de projet et vos captures d’écran sont effacés.</li>
      <li>
        Vos questions sous les leçons restent, sans leurs captures, signées «{FINE}Ancien élève{FINE}»{FINE}; vos idées de vidéos proposées restent, sans votre
        nom.
      </li>
      <li>Vos factures restent disponibles auprès du service de paiement.</li>
    </ul>
  );
}
