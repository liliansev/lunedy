import type { ListAnnouncement } from "@ui-sdk/react/combobox";

import { guillemets } from "@/lib/typographie";

// Annonces des listes filtrées (Select, Combobox, Command) en français : UI SDK les dit en anglais par défaut.
export function annonceListe(changement: ListAnnouncement): string | null {
  if (changement.type === "removed") return `${guillemets(changement.label)} retiré de la sélection`;
  if (changement.loading) return "Chargement";
  return changement.count ? `${changement.count} résultat${changement.count > 1 ? "s" : ""}` : "Aucun résultat";
}

export const ANNONCE_ATTENTE = "En cours";
