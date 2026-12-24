"use client";

import { ChevronLeft, EyeOff, ExternalLink } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { changerStatutFormation, renommerFormation } from "@/app/(admin)/admin/formations/actions";
import { ControlePublication } from "@/components/admin/constructeur/controle-publication";
import { CouvertureFormation, type ModuleCouverture } from "@/components/admin/constructeur/couverture-formation";
import { IndicateurEnregistrement, useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { TitreSurPlace } from "@/components/admin/constructeur/titre-sur-place";
import { Button, buttonVariants } from "@/components/admin/controles";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toastAnnulable } from "@/components/ui/toast";
import type { StatutPublication } from "@/generated/prisma/enums";
import { FINE, formaterNombre, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Statut affiché tout de suite au clic (optimiste) : il revient en arrière si le serveur refuse, et s'efface dès que
// la page rechargée porte la même valeur.
export function useStatutOptimiste(statut: StatutPublication) {
  const [local, setLocal] = useState<StatutPublication | null>(null);
  if (local !== null && local === statut) setLocal(null);
  return [local ?? statut, setLocal] as const;
}

// Barre collante du constructeur et de l'éditeur de leçon : le fil d'Ariane à gauche (au téléphone, le retour seul), à
// droite l'enregistrement, la publication et l'aperçu (nouvel onglet). Elle reste en haut pendant le défilement : après
// une modification en bas des réglages ou d'un quiz, l'état d'enregistrement reste sous les yeux. Sous la barre haute
// du téléphone (60 px), en haut de la page dès 880 px. Au téléphone (moins de 560 px de contenu), une seule ligne de 48
// px : le retour, puis des boutons icônes. La publication n'y est pas (elle passe sous le grand titre,
// `PublicationSousLeTitre`) : sur deux lignes avec le contrôle « Brouillon | Publiée », la barre recouvrait le haut de
// la liste. `min-w-0` : la barre est un élément de la grille de la page ; sans lui, un fil d'une ligne (« Module 2 -
// Data Transformation · Atelier ») imposait sa largeur à toute la page, qui débordait de 14 à 17 px au téléphone
// (2026-12-16).
export function BarreCollante({ fil, actions }: { fil: ReactNode; actions: ReactNode }) {
  return (
    <div className="sticky top-[60px] z-30 -mx-4 flex min-h-[52px] min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-background/95 px-4 py-1.5 backdrop-blur-sm min-[880px]:top-0 sm:-mx-5 sm:px-5 @max-[560px]:min-h-12 @max-[560px]:flex-nowrap @max-[560px]:gap-x-3">
      <div className="min-w-0 flex-[1_1_8rem]">{fil}</div>
      <div className="relative flex flex-none items-center gap-x-3 gap-y-1 @max-[560px]:gap-x-1">{actions}</div>
    </div>
  );
}

// Au téléphone, la publication sous le grand titre de la formation ou de la leçon, dans le flux de la page : elle ne
// suit pas le défilement (la barre collante reste d'une ligne). Dès 560 px, elle est dans la barre et ceci s'efface.
export function PublicationSousLeTitre({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 @min-[560px]:hidden">{children}</div>;
}

// Lien d'aperçu élève : un nouvel onglet, pour garder l'éditeur ouvert. Au téléphone, l'icône seule.
export function LienApercu({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "@max-[560px]:size-8 @max-[560px]:px-0")}
    >
      <ExternalLink strokeWidth={1.75} aria-hidden="true" />
      <span className="@max-[560px]:sr-only">Aperçu élève</span>
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

// En-tête du constructeur : barre collante (fil « Formations / titre », enregistrement, publication, aperçu), puis la mini-couverture sur la
// scène noire (fil des modules publiés, mot-titre court) et le titre modifiable sur place.
// Garde-fou de la publication : publier ou dépublier se défait par « Annuler » ; dépublier une formation que des élèves
// voient demande d'abord confirmation, avec leur nombre (`eleves`).
export function EnteteFormation({
  formation,
  eleves,
}: {
  formation: { id: string; slug: string; titre: string; statut: StatutPublication; motTitre?: string | null; modules?: ModuleCouverture[] };
  eleves: number;
}) {
  const { suivre } = useEnregistrement();
  const [statut, setStatut] = useStatutOptimiste(formation.statut);
  const [confirmer, setConfirmer] = useState(false);
  // Au téléphone, la barre collante n'a la place que du retour : une fois le grand titre passé sous elle en défilant,
  // le retour prend le titre de la formation (comme les grands titres d'iOS), pour savoir où l'on est au milieu des modules.
  const grandTitre = useRef<HTMLDivElement>(null);
  const [titreCache, setTitreCache] = useState(false);
  useEffect(() => {
    const el = grandTitre.current;
    if (!el) return;
    // Barre haute du téléphone (60 px) et barre collante (48 px) : le titre est caché dès qu'il passe sous elles.
    const observateur = new IntersectionObserver(([entree]) => setTitreCache(!entree?.isIntersecting && (entree?.boundingClientRect.top ?? 0) < 120), {
      rootMargin: "-108px 0px 0px 0px",
    });
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  async function appliquer(valeur: boolean, { annulable = true } = {}) {
    setStatut(valeur ? "PUBLIEE" : "BROUILLON");
    const r = await suivre(() => changerStatutFormation({ id: formation.id, statut: valeur ? "PUBLIEE" : "BROUILLON" }));
    if (!r?.ok) return setStatut(null);
    if (annulable) toastAnnulable(valeur ? "Formation publiée." : "Formation repassée en brouillon.", () => void appliquer(!valeur, { annulable: false }));
  }

  function changer(valeur: boolean) {
    if (!valeur && eleves > 0) return setConfirmer(true);
    void appliquer(valeur);
  }

  return (
    <>
      <BarreCollante
        fil={
          // `truncate` sur le seul titre : posé sur le nav, il rognait l'anneau de focus et la zone tactile du lien
          <nav aria-label="Fil d’Ariane" className="texte-meta flex min-w-0 items-center text-ink-3">
            <Link href="/admin/formations" className="cible-tactile relative inline-flex shrink-0 items-center gap-1 transition-colors hover:text-ink">
              <ChevronLeft className="size-4 @min-[560px]:hidden" strokeWidth={1.75} aria-hidden="true" />
              <span className={cn(titreCache && "@max-[560px]:sr-only")}>Formations</span>
            </Link>
            {/* Le titre, pas l'adresse (qui vit dans Réglages) : il reste sous les yeux quand la barre colle en haut. */}
            <span className="min-w-0 truncate whitespace-pre @max-[560px]:hidden"> / {formation.titre}</span>
            {/* Au téléphone, une fois le grand titre défilé : le titre seul, à côté du retour (le lien garde « Formations » pour les lecteurs d'écran). */}
            <span
              aria-hidden="true"
              className={cn(
                "min-w-0 truncate pl-0.5 text-sm font-semibold text-ink transition-opacity duration-150 ease-fil @min-[560px]:hidden",
                titreCache ? "opacity-100" : "pointer-events-none w-0 opacity-0",
              )}
            >
              {formation.titre}
            </span>
          </nav>
        }
        actions={
          <>
            <IndicateurEnregistrement className="@min-[560px]:min-w-[172px]" />
            <ControlePublication
              statut={statut}
              libelle="Publication de la formation"
              onChange={(valeur) => changer(valeur === "PUBLIEE")}
              className="@max-[560px]:hidden"
            />
            <LienApercu href={`/formations/${formation.slug}`} />
          </>
        }
      />
      <div className="flex min-w-0 items-center gap-4">
        {formation.modules ? (
          <CouvertureFormation titre={formation.titre} motTitre={formation.motTitre} modules={formation.modules} className="hidden sm:flex" />
        ) : null}
        <div ref={grandTitre} className="grid min-w-0 flex-1">
          <h1 className="sr-only">{formation.titre}</h1>
          <TitreSurPlace
            valeur={formation.titre}
            libelle="Titre de la formation"
            cle={`formation:${formation.id}`}
            enregistrer={(titre) => renommerFormation({ id: formation.id, titre })}
            className="titre-page min-h-0 py-1 leading-[1.15]"
          />
        </div>
      </div>
      <PublicationSousLeTitre>
        <ControlePublication statut={statut} libelle="Publication de la formation" onChange={(valeur) => changer(valeur === "PUBLIEE")} />
      </PublicationSousLeTitre>

      <AlertDialog open={confirmer} onOpenChange={(ouvert) => setConfirmer(ouvert)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia ton="neutre">
              <EyeOff strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Retirer {nomCite(formation.titre)} à {formaterNombre(eleves)} élève{eleves > 1 ? "s" : ""}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Repassée en brouillon, elle disparaît de leur accueil et de leur programme, et ses leçons ne s’ouvrent plus. Leur progression est gardée{FINE}:
              republiée, tout revient.
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Garder en ligne</AlertDialogClose>
            <AlertDialogClose value="confirm" action={() => void appliquer(false)} render={<Button />}>
              <EyeOff strokeWidth={1.75} aria-hidden="true" />
              Repasser en brouillon
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
