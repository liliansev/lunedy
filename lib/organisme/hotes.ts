// Lecture des hôtes du registre sans dépendance (ni pg ni server-only), pour proxy.ts : le registre chargé par
// instrumentation.ts vit sur globalThis (lib/organisme/registre.ts), dans le même processus que le proxy.

// « A.Exemple.fr:3000 » → « a.exemple.fr »
export const normaliserHote = (hote: string) => hote.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

type EtatLu = { parHote: Map<string, { statut: string }>; luLe: number | null };

// Statut de l'organisme d'un hôte : null pour un hôte inconnu, "NON_CHARGE" tant que le registre n'est pas lu (le serveur
// refuse alors lui-même, lib/organisme/contexte.ts)
export function statutDeLHote(hote: string | null): string | null {
  const etat = (globalThis as unknown as { __registreOrganismes?: EtatLu }).__registreOrganismes;
  if (!etat || etat.luLe === null) return "NON_CHARGE";
  if (!hote) return null;
  return etat.parHote.get(normaliserHote(hote))?.statut ?? null;
}
