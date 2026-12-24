// Messageries web reconnues au domaine de l'adresse, pour le bouton « Ouvrir Gmail » ou « Ouvrir Outlook » de la vue
// « lien envoyé ». Liste fermée de boîtes grand public, adresses web officielles seulement : un domaine d'entreprise
// (Google Workspace, Microsoft 365) ne dit rien de sa messagerie, il n'a pas de bouton.
const MESSAGERIES = [
  { nom: "Gmail", url: "https://mail.google.com/mail/", domaines: ["gmail.com", "googlemail.com"] },
  {
    nom: "Outlook",
    url: "https://outlook.live.com/mail/",
    domaines: ["outlook.com", "outlook.fr", "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com"],
  },
] as const;

export type Messagerie = { nom: string; url: string };

export function messagerieDe(email: string): Messagerie | null {
  const domaine = email.slice(email.lastIndexOf("@") + 1).trim().toLowerCase();
  const trouvee = MESSAGERIES.find((m) => (m.domaines as readonly string[]).includes(domaine));
  return trouvee ? { nom: trouvee.nom, url: trouvee.url } : null;
}
