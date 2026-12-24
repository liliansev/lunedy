import { heure, jourCourt } from "@/components/admin/qualiopi/sessions/format";
import { partiesParis } from "@/lib/heure-paris";
import { INSECABLE } from "@/lib/typographie";

// Écritures de l'espace jury partagées par le serveur et l'écran de notation (heure de Paris).

// « à 10:42 » le jour même, « le 12 nov. à 10:42 » sinon. `aujourdhui` (jour de Paris, « 2026-11-19 ») : à passer
// pendant le rendu (lu sur le serveur) ; par défaut, l'instant de l'appel (gestes, toasts).
export function quand(iso: string, aujourdhui: string = partiesParis(new Date()).jour) {
  const d = new Date(iso);
  return partiesParis(d).jour === aujourdhui ? `à${INSECABLE}${heure(d)}` : `le ${jourCourt(d)} à${INSECABLE}${heure(d)}`;
}

// « 10 min de présentation, 10 min de questions »
export function durees(presentationMin: number, questionsMin: number) {
  return `${presentationMin}${INSECABLE}min de présentation, ${questionsMin}${INSECABLE}min de questions`;
}
