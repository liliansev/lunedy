"use client";

import { usePathname } from "next/navigation";
import { RangeeOnglets } from "@/components/onglets-pages";
import { type CleSection, type CompteursAdmin, sectionDuChemin } from "@/lib/sections-admin";
import { cn } from "@/lib/utils";

// Rangée d'onglets d'une section de l'administration (lib/sections-admin.ts) : À traiter, Membres, Qualiopi, Réglages.
// Posée par le layout en tête du panneau, au-dessus du titre de la page, sur les pages qui sont un onglet de la section
// (pas sur une page de détail, qui a son lien de retour). Les onglets sont des liens (chaque page garde son adresse) :
// la page ouverte porte aria-current="page". Même dessin que les onglets de UI SDK (components/ui/tabs.tsx) : 46 px, 15
// px, encre 3 au repos, souligné de 2 px et 600 sur la page ouverte. Pas de chiffre à côté du libellé : un onglet qui a
// du travail en attente porte un point d'accent, le compte n'est dit qu'aux lecteurs d'écran (la barre latérale garde
// le total de « À traiter »). Filet sur toute la largeur du panneau ; le texte du premier onglet s'aligne sur le titre
// de la page (même largeur de page, marge d'un onglet). Au téléphone, la rangée défile seule, avec un fondu du côté
// caché, et l'onglet ouvert vient dans la vue. Le dessin de la rangée est partagé avec « Mon compte » de l'élève
// (components/onglets-pages.tsx).
const LARGEUR = { tableau: "max-w-page-tableau", fiche: "max-w-page-fiche" } as const;

// `coupees` : sections d'une fonction coupée dans les réglages (Qualiopi) : leurs pages montrent « fonction coupée »,
// sans rangée d'onglets.
export function OngletsSection({ compteurs = {}, coupees = [] }: { compteurs?: CompteursAdmin; coupees?: CleSection[] }) {
  const chemin = usePathname();
  const trouvee = sectionDuChemin(chemin);
  if (!trouvee || coupees.includes(trouvee.cle)) return null;
  const { section } = trouvee;

  return (
    <nav aria-label={`Pages de la section ${section.libelle}`} className="border-b border-line">
      <div className={cn("mx-auto w-full px-4 sm:px-5", LARGEUR[section.largeur])}>
        <RangeeOnglets
          onglets={section.onglets.map((onglet) => {
            const n = onglet.compteur ? compteurs[onglet.compteur] : undefined;
            return {
              href: onglet.href,
              libelle: onglet.libelle,
              point: Boolean(n),
              pointLu: n ? `${n} ${onglet.compteurEtiquette?.(n) ?? "à traiter"}` : undefined,
            };
          })}
        />
      </div>
    </nav>
  );
}
