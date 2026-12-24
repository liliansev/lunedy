"use client";

import { CalendarPlus } from "lucide-react";
import { ElementsAgenda } from "@/components/evenements/ajouter-agenda";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuTrigger } from "@/components/ui/menu";
import { guillemets } from "@/lib/typographie";

// « Ajouter à l'agenda » d'un live à venir : bouton au contour de 40 px (comme « Me rappeler » à côté), « Agenda » écrit
// dès 640 px de contenu, l'icône seule en dessous ; il ouvre le menu des agendas (Google Agenda, Outlook, fichier .ics).
// Le nom dit le live (« Ajouter « Live de nuit » à l'agenda »). L'abonnement à tous les lives a son propre bouton,
// dans la barre d'outils de la page.
export function AgendaLive({ id, titre, debut, fin, adresse }: { id: string; titre: string; debut: string; fin: string; adresse: string }) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="outline"
            aria-label={`Ajouter ${guillemets(titre)} à l’agenda`}
            title="Ajouter à l’agenda"
            className="has-[svg]:pl-3.5 @max-[639px]:w-10 @max-[639px]:px-0 @max-[639px]:has-[svg]:pl-0"
          />
        }
      >
        <CalendarPlus strokeWidth={1.75} aria-hidden="true" />
        <span className="@max-[639px]:hidden" aria-hidden="true">
          Agenda
        </span>
      </MenuTrigger>
      <MenuContent align="end" className="w-64">
        <MenuGroup>
          <MenuGroupLabel>Ajouter à l’agenda</MenuGroupLabel>
          <ElementsAgenda id={id} titre={titre} debut={debut} fin={fin} adresse={adresse} />
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
