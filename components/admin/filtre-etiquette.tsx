"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/admin/controles";
import { Etiquette } from "@/components/etiquette";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves, type ParametresEleves } from "@/lib/validations/eleves";
import { DECLENCHEUR_FILTRE } from "@/components/admin/filtre-tag";
import { avecTri, TRI_PAR_DEFAUT, type TriEleves } from "@/components/admin/eleves/tri";
import type { EtiquetteChoix } from "@/lib/validations/etiquettes";

// Filtre de la liste des élèves par tag (étiquette), à côté du filtre par groupe d'accès et combinable avec lui : chaque
// choix est un lien (`?etiquette=<id>`). Un tag archivé n'est plus proposé, sauf s'il est le filtre en cours. Sans tag à
// proposer, pas de filtre (un menu qui ne dirait que « Tous les tags » ne filtre rien) : les tags se créent sur leur page.
export function FiltreEtiquette({
  etiquettes: toutes,
  recherche,
  tri = TRI_PAR_DEFAUT,
  className,
}: {
  etiquettes: EtiquetteChoix[];
  recherche: Omit<ParametresEleves, "page">;
  tri?: TriEleves;
  className?: string;
}) {
  const choisie = toutes.find((e) => e.id === recherche.etiquette);
  const etiquettes = toutes.filter((e) => !e.archive || e.id === choisie?.id);
  if (!etiquettes.length) return null;
  const lien = (etiquette: string) => avecTri(adresseEleves({ ...recherche, etiquette, page: 1 }), tri);

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="outline"
            className={cn(DECLENCHEUR_FILTRE, className)}
            aria-label={choisie ? `Tag${FINE}: ${choisie.nom}. Changer de tag` : "Filtrer par tag"}
          />
        }
      >
        {choisie ? (
          <Etiquette nom={choisie.nom} couleur={choisie.couleur} className="min-w-0 overflow-hidden" />
        ) : (
          <span className="truncate text-ink-2">Tous les tags</span>
        )}
        <ChevronDown className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="start" className="w-72">
        <MenuItem render={<Link href={lien("")} scroll={false} />} aria-current={choisie ? undefined : "true"}>
          <span className="flex-1">Tous les tags</span>
          {choisie ? null : <Check strokeWidth={2} aria-hidden="true" />}
        </MenuItem>
        <MenuSeparator />
        {etiquettes.map((e) => (
          <MenuItem key={e.id} render={<Link href={lien(e.id)} scroll={false} />} aria-current={e.id === choisie?.id ? "true" : undefined}>
            <span className="flex min-w-0 flex-1">
              <Etiquette nom={e.nom} couleur={e.couleur} className="max-w-full overflow-hidden" />
            </span>
            {e.id === choisie?.id ? <Check strokeWidth={2} aria-hidden="true" /> : null}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
