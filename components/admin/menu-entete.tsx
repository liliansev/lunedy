"use client";

import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

// Menu « … » d'un en-tête de page d'admin (EntetePage, prop `menu`) : les actions secondaires de la page, en éléments de
// menu (MenuItem avec onSelect qui ouvre une fenêtre contrôlée, MenuItem render={<Link href="…" />} pour un lien).
// Bouton contour de 40 px, 36 px au téléphone (zone tactile de 44 ; conteneur de moins de 560 px), comme le bouton icône de l'action
// principale. `compact` : le menu n'existe qu'au téléphone, quand les mêmes actions sont ailleurs sur ordinateur (barre
// d'outils de la liste).
export function MenuEntete({
  libelle = "Plus d’actions",
  compact = false,
  className,
  children,
}: {
  libelle?: string;
  compact?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button variant="outline" size="icon" aria-label={libelle} className={cn("@max-[560px]:size-9", compact && "@min-[560px]:hidden", className)} />
        }
      >
        <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        {children}
      </MenuContent>
    </Menu>
  );
}
