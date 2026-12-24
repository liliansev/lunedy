import type { ReactNode } from "react";
import { FilOffre } from "@/components/eleve/boutique/fil-offre";
import { faitsOffre, groupesFil } from "@/components/eleve/boutique/format-offre";
import { MARGES_ENTETE, MARGES_PANNEAU_SCENE } from "@/components/eleve/gabarit";
import { Mesure } from "@/components/eleve/mesure";
import { tailleAjustee } from "@/components/eleve/titre-ajuste";
import { sceneClasses } from "@/components/scene";
import type { OffreBoutique } from "@/lib/boutique";
import { cn } from "@/lib/utils";

// En-tête de la vitrine d'une offre, sur la scène (refonte du 2026-12-06, « le programme en fil ») : en haut, le titre
// (h1) réglé sur sa longueur et l'accroche (deux lignes au plus) ; en bas, le fil de ce que l'offre contient (modules
// ou formations, lives, livrables) avec sa légende, puis trois faits au plus (dates, contenu, lives, accès), chacun
// avec son libellé : le même ordre que la carte de l'offre. Rien au-dessus du titre (The No Eyebrow Rule) ; prix,
// places et date limite ne sont que dans la carte des formules.
// `aside` : ce que l'élève peut faire. Offre ouverte (`ouverte`) : le prix et « Choisir ma formule », à droite de 860 à
// 1 000 px de contenu ; plus étroit, la barre collante du bas le dit déjà (BarreVitrine) ; retiré dès 1 000 px, où la carte des formules est à droite de la page
// (le prix ne se dit qu'une fois à l'écran). Offre fermée ou déjà acquise : le panneau qui le dit, à droite dès 860 px.
// La scène est elle-même un conteneur : les requêtes qui visent la page passent par `/espace` (app/(eleve)/layout.tsx).
export function EnteteOffre({ offre, aside, ouverte }: { offre: OffreBoutique; aside?: ReactNode; ouverte: boolean }) {
  const faits = faitsOffre(offre);
  return (
    <header
      className={cn(
        sceneClasses({ coins: "affiche", reliure: true }),
        "grid @min-[860px]/espace:min-h-[300px]",
        aside && "@min-[860px]/espace:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]",
        aside && ouverte && "@min-[1000px]/espace:grid-cols-1",
      )}
    >
      <div className={cn("@container flex min-w-0 flex-col gap-5 @min-[34rem]:gap-7", MARGES_ENTETE)}>
        <div className="grid justify-items-start gap-3">
          <h1
            lang="fr"
            className="titre-poster text-balance text-on-canvas hyphens-none [overflow-wrap:normal]"
            style={{ fontSize: tailleAjustee(offre.titre, { max: "4.25rem", cqi: 9, lignes: 3, plancher: "1.75rem" }) }}
          >
            {offre.titre}
          </h1>
          {/* Jamais coupée en plein mot (au doigt, aucun survol ne rendait la suite), deux lignes au plus : la limite de
              longueur se règle à la saisie. */}
          {offre.accroche ? <p className="line-clamp-2 max-w-texte text-pretty text-on-canvas-2">{offre.accroche}</p> : null}
        </div>
        <div className="mt-auto grid gap-5">
          <FilOffre groupes={groupesFil(offre)} taille="entete" />
          {/* Faits : en colonnes dès 34rem de scène ; plus étroit, une ligne chacun, le libellé à gauche et la valeur à
              droite, pour qu'une valeur (« 33 leçons · 5 h 03 de vidéo ») ne se coupe pas en plein groupe. */}
          {faits.length ? (
            <dl className="grid gap-y-2.5 border-t border-canvas-line pt-4 @min-[34rem]:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] @min-[34rem]:gap-x-6 @min-[34rem]:gap-y-3.5">
              {faits.map((fait) => (
                <div
                  key={fait.libelle}
                  className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 @min-[34rem]:grid-cols-1 @min-[34rem]:content-start @min-[34rem]:gap-y-1"
                >
                  <dt className="surtitre text-on-canvas-2">{fait.libelle}</dt>
                  <dd className="text-right text-[0.9375rem] leading-snug font-medium text-pretty text-on-canvas @min-[34rem]:text-left">
                    <Mesure texte={fait.valeur} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
      {aside ? <div className={cn(MARGES_PANNEAU_SCENE, "self-end", ouverte && "@max-[859px]/espace:hidden @min-[1000px]/espace:hidden")}>{aside}</div> : null}
    </header>
  );
}
