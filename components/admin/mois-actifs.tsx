"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

export type MoisProposes = { href: string; nom: string; court: string; compte: string; choisi: boolean }[];

// Mois regardé sur « Inscrits actifs » : un bouton au nom du mois (abrégé au téléphone, sur la ligne du titre), qui ouvre les autres avec leur compte d'actifs.
export function MoisActifs({ mois }: { mois: MoisProposes }) {
  const courant = mois.find((m) => m.choisi);
  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" className="@max-[560px]:h-11" />}>
        <span className="sr-only">Changer de mois,</span>
        <span className="@max-[560px]:hidden">{courant?.nom}</span>
        <span className="@min-[560px]:hidden">{courant?.court}</span>
        <ChevronDown strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" className="w-64">
        {mois.map((m) => (
          <MenuItem
            key={m.href}
            render={<Link href={m.href} aria-current={m.choisi ? "page" : undefined} />}
            className={cn("pointer-coarse:min-h-11", m.choisi && "bg-choisi font-semibold")}
          >
            {m.nom}
            <span className="texte-meta ml-auto pl-3 font-normal text-ink-3 tabular-nums">{m.compte}</span>
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
