"use client";

import { ChevronRight, ChevronsUpDown, ExternalLink } from "lucide-react";
import { Clavier, Compte, Ecran, Lune, Sortie, Soleil } from "@/components/icones";
import { useMarque } from "@/components/marque";
import { usePointeurFin } from "@/components/raccourcis/avec-raccourci";
import { ouvrirAideRaccourcis } from "@/components/raccourcis/raccourcis-espace";
import { Kbd } from "@/components/ui/kbd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "@ui-sdk/react/toast";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuItemIcon, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { oublierChat } from "@/components/eleve/chat/oublier-chat";
import { initiales } from "@/lib/initiales";
import { cn } from "@/lib/utils";

const THEMES = [
  { valeur: "system", libelle: "Système", Icone: Ecran },
  { valeur: "light", libelle: "Clair", Icone: Soleil },
  { valeur: "dark", libelle: "Sombre", Icone: Lune },
] as const;

// Éléments du menu : 38 px, 44 px au doigt (tiroir du téléphone).
const ELEMENT = "pointer-coarse:min-h-11 in-data-[has-icons]:not-data-[has-icon]:pl-1.5";

// Segment du contrôle de thème (comme components/controle-segmente.tsx) : 32 px aux coins de 9 px, icône de 15 px ;
// l'actif passe sur carte blanche avec l'ombre posée et le filet de contrôle (survol en sombre), en encre. Ce sont des
// éléments radio du menu : flèches, Entrée et lecteurs d'écran les traitent comme le reste du menu, et le menu reste
// ouvert pour voir le thème changer. Au doigt, chaque segment fait 44 px : trois cibles côte à côte sans chevauchement
// (la zone élargie de cible-tactile débordait sur la voisine).
const SEGMENT =
  "relative size-8 min-h-0 pointer-coarse:size-11 justify-center rounded-segment p-0 text-ink-2 [&_[data-slot=menu-item-indicator]]:hidden [&_svg]:size-[15px] data-[checked]:bg-surface data-[checked]:text-ink data-[checked]:shadow-[0_0_0_1px_var(--control-line),var(--elev-pose)] data-[checked]:[&_svg]:text-ink data-[checked]:focus:bg-surface data-[checked]:data-[highlighted]:bg-surface dark:data-[checked]:bg-choisi dark:data-[checked]:focus:bg-choisi dark:data-[checked]:data-[highlighted]:bg-choisi";

// Lien légal du pied du menu : texte de 12 px en ardoise 3, encre et soulignement quand il est choisi (survol, flèches) ;
// 44 px de haut au doigt.
const LEGAL =
  "min-h-0 gap-1 rounded-sm px-1.5 py-1 text-xs text-ink-3 underline-offset-3 focus:bg-transparent focus:text-ink focus:underline data-[highlighted]:bg-transparent data-[highlighted]:text-ink data-[highlighted]:underline pointer-coarse:min-h-11 in-data-[has-icons]:not-data-[has-icon]:pl-1.5";

// Avatar (neutre : le jaune reste aux actions et au contenu), nom et adresse, en pied de barre latérale (et du tiroir sur téléphone) ; le menu s'ouvre vers le
// haut, à la largeur du déclencheur (il reste dans la barre). Quatre choses : « Mon compte » en tête (nom, adresse,
// factures, données, suppression), le thème (Système, Clair, Sombre), la déconnexion, puis un pied sur papier gris qui
// range les pages légales sur une ligne au-dessus de la mention des marques. L'aide est dans la barre (« Aide »). Élève : ligne nue sur la barre blanche, sur voile pierre quand on est sur « Mon compte »
// (comme un lien de la barre) ; admin : encart sur la barre d'administration (qui suit le thème).
export function MenuCompte({ nom, email, variante = "eleve" }: { nom: string; email: string; variante?: "eleve" | "admin" }) {
  const { theme, setTheme } = useTheme();
  const { liensLegaux } = useMarque();
  const pointeurFin = usePointeurFin();
  const chemin = usePathname();
  const surLeCompte = chemin === "/compte" || chemin.startsWith("/compte/");

  async function seDeconnecter() {
    // La route de Better-Auth, sans son client (lib/auth-client.ts) : ce menu est sur toutes les pages, et le client y
    // pèserait 15 Ko pour ce seul appel.
    const reponse = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    if (!reponse?.ok) {
      toast.error("La déconnexion n’a pas abouti. Réessayez.");
      return;
    }
    // Conversation du chat d'aide gardée par le navigateur : elle reste au compte qui se déconnecte
    oublierChat();
    // Rechargement complet : Next garde sinon les pages visitées en mémoire (Activity), et Retour les réafficherait.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- voulu : vider l'état client à la déconnexion
    window.location.assign("/connexion");
  }

  return (
    <Menu>
      <MenuTrigger
        aria-label={`Menu du compte, ${nom}`}
        aria-current={surLeCompte ? "page" : undefined}
        className={cn(
          "anneau-dedans flex min-h-[52px] w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors active:duration-0",
          // 2026-12-10 : une carte cernée sur la barre, comme un bouton, élève et admin ; le filet se renforce au
          // survol et à l'ouverture, voile de l'accent sur « Mon compte ». L'admin garde seulement sa hauteur plus
          // dense.
          "border border-line bg-surface hover:border-line-strong hover:bg-surface-2 active:bg-surface-2 aria-[current=page]:border-marque-trait/40 aria-[current=page]:bg-marque-voile data-[open]:border-line-strong data-[open]:bg-surface-2",
          variante === "admin" && "min-h-11 py-1.5",
        )}
      >
        <Avatar>
          <AvatarFallback className="bg-surface-2 text-ink ring-1 ring-line-strong ring-inset">{initiales(nom)}</AvatarFallback>
        </Avatar>
        <span className="grid min-w-0 flex-1 leading-tight">
          <span className="truncate text-sm font-semibold text-ink">{nom}</span>
          <span className="truncate text-xs text-ink-3" title={email}>
            {email}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent side="top" align="start" sideOffset={6}>
        {/* 2026-12-10 : seul en tête, il se lisait comme un titre. Une ligne de destination : libellé en encre, ce
            qu'on y trouve dessous, chevron au bout. */}
        <MenuItem render={<Link href="/compte" aria-current={surLeCompte ? "page" : undefined} />} label="Mon compte" className={cn(ELEMENT, "py-2")}>
          <MenuItemIcon>
            <Compte strokeWidth={1.75} />
          </MenuItemIcon>
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="font-medium text-ink">Mon compte</span>
            <span className="truncate text-xs text-ink-3">Profil et documents</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        </MenuItem>
        <MenuSeparator />
        <div className="flex min-h-[42px] items-center justify-between gap-3 py-0.5 pr-0.5 pl-2.5">
          <span className="text-sm text-ink" aria-hidden="true">
            Thème
          </span>
          <MenuRadioGroup
            aria-label="Thème"
            value={theme ?? "system"}
            onValueChange={(valeur) => setTheme(valeur)}
            className="inline-flex gap-0.5 rounded-lg bg-sunken p-[3px]"
          >
            {THEMES.map(({ valeur, libelle, Icone }) => (
              <MenuRadioItem key={valeur} value={valeur} label={libelle} aria-label={libelle} title={libelle} className={SEGMENT}>
                <MenuItemIcon>
                  <Icone strokeWidth={1.75} />
                </MenuItemIcon>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </div>
        <MenuSeparator />
        {/* Clavier seulement : au doigt, pas de raccourcis à montrer. */}
        {pointeurFin ? (
          <MenuItem onSelect={() => ouvrirAideRaccourcis()} className={ELEMENT}>
            <MenuItemIcon>
              <Clavier />
            </MenuItemIcon>
            Raccourcis
            <Kbd className="ml-auto">?</Kbd>
          </MenuItem>
        ) : null}
        <MenuItem onSelect={seDeconnecter} className={ELEMENT}>
          <MenuItemIcon>
            <Sortie strokeWidth={1.75} />
          </MenuItemIcon>
          Se déconnecter
        </MenuItem>
        <div className="-mx-[5px] mt-[5px] -mb-[5px] grid gap-1 border-t border-line bg-surface-2 px-2 pt-1.5 pb-3">
          <MenuGroup aria-label="Pages légales" className="flex flex-wrap gap-x-1">
            {liensLegaux.map((lien) => (
              <MenuItem key={lien.cle} render={<a href={lien.href} target="_blank" rel="noopener noreferrer" />} label={lien.libelle} className={LEGAL}>
                {lien.libelle}
                <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only"> (nouvel onglet)</span>
              </MenuItem>
            ))}
          </MenuGroup>
        </div>
      </MenuContent>
    </Menu>
  );
}
