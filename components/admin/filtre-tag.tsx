"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { TagAcces } from "@/components/admin/donner-acces";
import { avecTri, TRI_PAR_DEFAUT, type TriEleves } from "@/components/admin/eleves/tri";
import { Tag } from "@/components/tag";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves, type ParametresEleves } from "@/lib/validations/eleves";

// Déclencheur des menus de filtre de la liste des élèves (groupe d'accès, tag) : 38 px, libellé en encre légère. Au
// téléphone (conteneur de moins de 560 px), chaque filtre prend la moitié de la rangée : deux filtres côte à côte, de
// même largeur, en pleine largeur (dans une rangée flex comme dans une grille de 2 colonnes), libellé coupé, chevron
// au bord droit ; seul, il prend toute la rangée.
export const DECLENCHEUR_FILTRE =
  "h-[38px] gap-2 px-3 font-normal @max-[560px]:w-full @max-[560px]:min-w-0 @max-[560px]:grow @max-[560px]:basis-[calc(50%-4px)] @max-[560px]:justify-between";

// Segment de la liste des élèves : seulement ceux qui ont reçu un groupe d'accès (modèle `Tag`). Chaque choix est un lien
// (adresse partageable, `?tag=<clé>`). Un groupe archivé n'est plus proposé, sauf s'il est le filtre en cours (adresse gardée).
export function FiltreTag({
  tags: tousLesTags,
  recherche,
  tri = TRI_PAR_DEFAUT,
  className,
}: {
  tags: TagAcces[];
  recherche: Omit<ParametresEleves, "page">;
  tri?: TriEleves;
  className?: string;
}) {
  const choisi = tousLesTags.find((t) => t.cle === recherche.tag);
  const tags = tousLesTags.filter((t) => !t.archive || t.cle === choisi?.cle);
  const lien = (tag: string) => avecTri(adresseEleves({ ...recherche, tag, page: 1 }), tri);

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="outline"
            className={cn(DECLENCHEUR_FILTRE, className)}
            aria-label={choisi ? `Groupe d’accès${FINE}: ${choisi.nom}. Changer de groupe` : "Filtrer par groupe d’accès"}
          />
        }
      >
        {choisi ? (
          <Tag nom={choisi.nom} couleur={choisi.couleur} className="min-w-0 overflow-hidden" />
        ) : (
          <span className="truncate text-ink-2">Tous les groupes</span>
        )}
        <ChevronDown className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="start" className="w-72">
        <MenuItem render={<Link href={lien("")} scroll={false} />} aria-current={choisi ? undefined : "true"}>
          <span className="flex-1">Tous les groupes</span>
          {choisi ? null : <Check strokeWidth={2} aria-hidden="true" />}
        </MenuItem>
        {tags.length ? <MenuSeparator /> : null}
        {tags.map((t) => (
          <MenuItem key={t.cle} render={<Link href={lien(t.cle)} scroll={false} />} aria-current={t.cle === choisi?.cle ? "true" : undefined}>
            <span className="flex min-w-0 flex-1">
              <Tag nom={t.nom} couleur={t.couleur} className="max-w-full overflow-hidden" />
            </span>
            {t.cle === choisi?.cle ? <Check strokeWidth={2} aria-hidden="true" /> : null}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
