"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIcon, MenuTrigger } from "@/components/ui/menu";
import { FINE } from "@/lib/typographie";

// Choix de la formation du décrochage : un menu de 38 px qui montre le titre en entier, au lieu d'un contrôle segmenté
// de titres longs coupés net. Chaque formation est un lien (l'adresse garde le choix), la formation affichée porte une
// coche.
export function ChoixFormation({ formations, actuelle }: { formations: { id: string; titre: string; href: string }[]; actuelle: string }) {
  const courante = formations.find((f) => f.id === actuelle);
  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" className="max-w-full min-w-0 justify-between gap-2 font-normal sm:max-w-[320px]" />}>
        <span className="sr-only">Formation{FINE}: </span>
        <span className="min-w-0 truncate">{courante?.titre ?? "Choisir une formation"}</span>
        <ChevronDown className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" className="w-auto max-w-[min(360px,calc(100vw-32px))] min-w-(--anchor-width)">
        <MenuGroup>
          <MenuGroupLabel>Formation publiée</MenuGroupLabel>
          {formations.map((f) => (
            <MenuItem key={f.id} render={<Link href={f.href} scroll={false} aria-current={f.id === actuelle ? "true" : undefined} />}>
              <MenuItemIcon>
                <Check className={f.id === actuelle ? "text-accent-text!" : "invisible"} strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              <span className="min-w-0 truncate">{f.titre}</span>
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
