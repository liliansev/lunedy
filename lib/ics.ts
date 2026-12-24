// Fichier d'agenda iCalendar (RFC 5545) : un événement à télécharger, ou le flux de tous les lives.
import { marque } from "@/lib/marque";
import { FINE, INSECABLE } from "@/lib/typographie";

export type EvenementIcs = { id: string; titre: string; description: string | null; debut: Date; fin: Date; url: string };

// Domaine des identifiants (UID) et éditeur du fichier : ceux de la marque (lib/marque.ts)
// Lus à chaque usage : marque de l'organisme courant (lib/marque.ts)
const domaine = () => marque.domaineApp;
const editeur = () => marque.identifiant;

// Texte : antislash, point-virgule, virgule et retours à la ligne échappés.
const texte = (t: string) =>
  t
    // Caractères de contrôle retirés (sauf retours à la ligne, échappés plus bas) : rien ne doit couper une ligne du fichier.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
const instant = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

// Lignes de 75 octets au plus, les suivantes commencent par une espace.
function plier(ligne: string) {
  const octets = new TextEncoder();
  const morceaux: string[] = [];
  let courant = "";
  for (const c of ligne) {
    if (octets.encode(courant + c).length > (morceaux.length ? 74 : 75)) {
      morceaux.push(courant);
      courant = "";
    }
    courant += c;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

export function calendrierIcs(evenements: EvenementIcs[], { nom }: { nom: string }) {
  const maintenant = instant(new Date());
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${editeur()}//Cours//FR`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${texte(nom)}`,
    "X-WR-TIMEZONE:Europe/Paris",
    ...evenements.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:evenement-${e.id}@${domaine()}`,
      `DTSTAMP:${maintenant}`,
      `DTSTART:${instant(e.debut)}`,
      `DTEND:${instant(e.fin)}`,
      `SUMMARY:${texte(e.titre)}`,
      `DESCRIPTION:${texte([e.description, `Le lien de la visio apparaît dans votre espace 15${INSECABLE}minutes avant le début${FINE}: ${e.url}`].filter(Boolean).join("\n\n"))}`,
      `URL:${e.url}`,
      // Alerte 15 minutes avant, quand le lien de la visio s'ouvre (Apple Calendrier et Outlook la gardent ;
      // Google Agenda applique ses propres rappels aux agendas abonnés).
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${texte(e.titre)}`,
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lignes.map(plier).join("\r\n") + "\r\n";
}
