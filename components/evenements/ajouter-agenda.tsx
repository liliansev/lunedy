"use client";

import { CalendarDays, Download, ExternalLink } from "lucide-react";
import { MenuItem, MenuItemIcon } from "@/components/ui/menu";
import { FINE, INSECABLE } from "@/lib/typographie";

const instantGoogle = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");

// Liens d'ajout d'un live à Google Agenda et à Outlook (sans le lien de la visio, qui n'est montré que 15 min avant).
export function liensAgenda({ titre, debut, fin, adresse }: { titre: string; debut: string; fin: string; adresse: string }) {
  const details = `Le lien de la visio apparaît dans votre espace 15${INSECABLE}minutes avant le début${FINE}: ${adresse}`;
  return {
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titre)}&dates=${instantGoogle(debut)}/${instantGoogle(fin)}&details=${encodeURIComponent(details)}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=${encodeURIComponent(titre)}&startdt=${encodeURIComponent(debut)}&enddt=${encodeURIComponent(fin)}&body=${encodeURIComponent(details)}`,
  };
}

// Éléments du menu « Ajouter à l'agenda » (maquette v5) : l'outil en tête (icône calendrier), la flèche externe en
// petit à droite ; le fichier .ics pour Apple Calendrier et les autres. L'abonnement à tous les lives n'y est plus :
// il a son bouton dans la barre d'outils de la page (une seule entrée). Partagés par le bouton de la vue Liste et le
// menu d'un live du calendrier.
export function ElementsAgenda({ id, titre, debut, fin, adresse }: { id: string; titre: string; debut: string; fin: string; adresse: string }) {
  const { google, outlook } = liensAgenda({ titre, debut, fin, adresse });
  const externe = (
    <>
      <span className="sr-only"> (nouvel onglet)</span>
      <ExternalLink className="ml-auto size-3.5" strokeWidth={1.75} aria-hidden="true" />
    </>
  );
  return (
    <>
      <MenuItem render={<a href={google} target="_blank" rel="noopener noreferrer" />}>
        <MenuItemIcon>
          <CalendarDays strokeWidth={1.75} />
        </MenuItemIcon>
        Google Agenda
        {externe}
      </MenuItem>
      <MenuItem render={<a href={outlook} target="_blank" rel="noopener noreferrer" />}>
        <MenuItemIcon>
          <CalendarDays strokeWidth={1.75} />
        </MenuItemIcon>
        Outlook
        {externe}
      </MenuItem>
      <MenuItem render={<a href={`/api/evenements/${id}/ics`} download />}>
        <MenuItemIcon>
          <Download strokeWidth={1.75} />
        </MenuItemIcon>
        Apple Calendrier (.ics)
      </MenuItem>
    </>
  );
}
