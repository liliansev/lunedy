// Efface la conversation du chat d'aide gardée par ce navigateur (cookies cw_* de Chatwoot, posés sur l'adresse de la
// plateforme) et l'identité retenue : à la déconnexion, et avant d'ouvrir le chat pour un autre compte
// (components/eleve/chat/widget-chat.tsx). Sans effet quand le chat n'a jamais servi.
export const CLE_IDENTITE_CHAT = "lms_chat_identite";

export function oublierChat() {
  for (const morceau of document.cookie.split(";")) {
    const nom = morceau.split("=")[0]?.trim();
    if (nom?.startsWith("cw_")) document.cookie = `${nom}=; Max-Age=0; path=/; SameSite=Lax`;
  }
  try {
    localStorage.removeItem(CLE_IDENTITE_CHAT);
  } catch {
    // Stockage refusé : rien à effacer
  }
}
