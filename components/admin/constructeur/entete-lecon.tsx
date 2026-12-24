"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { changerStatutLecon, renommerLecon } from "@/app/(admin)/admin/formations/actions";
import { ControlePublication } from "@/components/admin/constructeur/controle-publication";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { useStatutOptimiste } from "@/components/admin/constructeur/entete-formation";
import { TitreSurPlace } from "@/components/admin/constructeur/titre-sur-place";
import { buttonVariants } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { useRaccourci } from "@/components/raccourcis/registre";
import type { StatutPublication } from "@/generated/prisma/enums";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export function TitreLecon({ id, titre }: { id: string; titre: string }) {
  return (
    <TitreSurPlace
      valeur={titre}
      libelle="Titre de la leçon"
      cle={`lecon:${id}`}
      enregistrer={(nouveau) => renommerLecon({ id, titre: nouveau })}
      className="titre-page min-h-0 py-1 leading-[1.15]"
    />
  );
}

// `raison` : ce qui manque pour publier (vidéo, questions, étapes, consigne) ; « Publiée » est alors grisée et la raison
// écrite à côté (au téléphone, lue seulement par les lecteurs d'écran), reliée au contrôle (le serveur refuse aussi). Une
// leçon déjà publiée à qui il manque quelque chose reste dépubliable. Le statut change tout de suite et revient en
// arrière si le serveur refuse.
// `emplacement` : « barre » (barre collante, dès 560 px de contenu) ou « page » (sous le grand titre, au téléphone,
// avec la raison écrite après le contrôle). Une seule des deux se voit à la fois.
export function StatutLecon({
  id,
  statut: initial,
  raison,
  emplacement = "barre",
}: {
  id: string;
  statut: StatutPublication;
  raison: string | null;
  emplacement?: "barre" | "page";
}) {
  const { suivre } = useEnregistrement();
  const [statut, setStatut] = useStatutOptimiste(initial);
  const grise = raison !== null && statut !== "PUBLIEE";
  const idRaison = `raison-${emplacement}-${id}`;
  const motif = grise ? (
    <Etat ton="attention">
      <span id={idRaison}>{raison}</span>
    </Etat>
  ) : null;
  return (
    <span className={cn("flex items-center gap-2.5", emplacement === "barre" ? "@max-[560px]:hidden" : "flex-wrap gap-y-1.5 @min-[560px]:hidden")}>
      {emplacement === "barre" ? motif : null}
      <ControlePublication
        statut={statut}
        raison={raison}
        idRaison={idRaison}
        libelle="Publication de la leçon"
        onChange={async (valeur) => {
          setStatut(valeur);
          const r = await suivre(() => changerStatutLecon({ id, statut: valeur }));
          if (!r?.ok) setStatut(null);
        }}
      />
      {emplacement === "page" ? motif : null}
    </span>
  );
}

type Voisine = { href: string; titre: string } | null;

// Leçon précédente et suivante dans l'ordre de la formation (tous modules), avec les touches K et J hors d'un champ :
// on enchaîne les 171 leçons sans repasser par le constructeur. Quitter l'éditeur envoie ce qui attend (enregistrement
// automatique) ; un brouillon de modification reste gardé.
export function VoisinesLecon({ precedente, suivante }: { precedente: Voisine; suivante: Voisine }) {
  const router = useRouter();
  // Une modification ni publiée ni gardée retient le départ (confirmation du suivi d'enregistrement).
  const { retenirNavigation } = useEnregistrement();
  const aller = (voisine: Voisine) => {
    if (voisine && !retenirNavigation(voisine.href)) router.push(voisine.href);
  };
  useRaccourci("j", () => aller(suivante), { description: "Leçon suivante", actif: suivante !== null });
  useRaccourci("k", () => aller(precedente), { description: "Leçon précédente", actif: precedente !== null });

  const bouton = (voisine: Voisine, sens: "precedente" | "suivante") => {
    const Icone = sens === "precedente" ? ChevronLeft : ChevronRight;
    const nom = sens === "precedente" ? "Leçon précédente" : "Leçon suivante";
    const touche = sens === "precedente" ? "K" : "J";
    const classes = cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "size-8");
    return voisine ? (
      <AvecRaccourci libelle={`${nom}${FINE}: ${voisine.titre}`} touches={touche.toLowerCase()} side="bottom">
        <Link href={voisine.href} className={classes} aria-label={`${nom}${FINE}: ${guillemets(voisine.titre)}`}>
          <Icone strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </AvecRaccourci>
    ) : (
      <span className={cn(classes, "pointer-events-none opacity-45")} aria-hidden="true">
        <Icone strokeWidth={1.75} />
      </span>
    );
  };

  return (
    <nav aria-label="Leçons voisines" className="flex items-center">
      {bouton(precedente, "precedente")}
      {bouton(suivante, "suivante")}
    </nav>
  );
}
