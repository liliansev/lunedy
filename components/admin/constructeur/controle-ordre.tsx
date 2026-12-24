"use client";

import { ArrowDown, ArrowUp, MoreHorizontal, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";

// Contrôle de ligne unique de l'administration (questions de quiz, étapes de check-list et d'atelier, compétences d'un
// jalon), à côté de la poignée de la liste réordonnable (components/ui/sortable-list.tsx), qui déplace au pointeur et
// au clavier.
// - Pointeur fin : la corbeille seule ;
// - au doigt : un seul bouton « … » de 44 px qui ouvre le menu « Monter », « Descendre », « Supprimer » (trois boutons
//   de 32 px collés se rataient ; le glisser de la poignée reste possible). `menu` ajoute des entrées en tête.
// `nom` désigne l'élément pour les lecteurs d'écran (« l’étape 2 »).
export function ControleOrdre({
  nom,
  premier,
  dernier,
  onMonter,
  onDescendre,
  onSupprimer,
  supprimer = "Supprimer",
  supprimerDesactive = false,
  menu,
}: {
  nom: string;
  premier: boolean;
  dernier: boolean;
  onMonter: () => void;
  onDescendre: () => void;
  onSupprimer?: () => void;
  supprimer?: string;
  supprimerDesactive?: boolean;
  menu?: ReactNode;
}) {
  return (
    <>
      {onSupprimer ? (
        <div className="flex items-center pointer-coarse:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-ink-3 hover:text-error"
            aria-label={`${supprimer} ${nom}`}
            title={supprimer}
            disabled={supprimerDesactive}
            onClick={onSupprimer}
          >
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      ) : null}
      <div className="hidden pointer-coarse:flex">
        <Menu>
          <MenuTrigger render={<Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Actions sur ${nom}`} />}>
            <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
          </MenuTrigger>
          <MenuContent align="end" className="w-56">
            {menu}
            <MenuItem disabled={premier} onSelect={onMonter}>
              <MenuItemIcon>
                <ArrowUp strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Monter
            </MenuItem>
            <MenuItem disabled={dernier} onSelect={onDescendre}>
              <MenuItemIcon>
                <ArrowDown strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Descendre
            </MenuItem>
            {onSupprimer ? (
              <>
                <MenuSeparator />
                <MenuItem destructive disabled={supprimerDesactive} onSelect={onSupprimer}>
                  <MenuItemIcon>
                    <Trash2 strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  {supprimer}
                </MenuItem>
              </>
            ) : null}
          </MenuContent>
        </Menu>
      </div>
    </>
  );
}
