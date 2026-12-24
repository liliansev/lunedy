import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { FilOffre, FormeNoeud } from "@/components/eleve/boutique/fil-offre";
import { enMots, etatInscriptions, faitCle, groupesFil, type NatureFil, prixDAppel } from "@/components/eleve/boutique/format-offre";
import { MotTitre } from "@/components/eleve/couverture";
import { dateCourte, heure, insecable, metaFormation, pluriel, suite } from "@/components/eleve/format";
import { Mesure } from "@/components/eleve/mesure";
import { Etat } from "@/components/etat";
import { Scene } from "@/components/scene";
import { cardVariants } from "@/components/ui/card";
import type { OffreBoutique } from "@/lib/boutique";
import { formaterMinutes } from "@/lib/duree";
import { libelleDuree } from "@/lib/durees-offre";
import { cn } from "@/lib/utils";

const minuscule = (texte: string) => texte.charAt(0).toLowerCase() + texte.slice(1);

// La mesure de la carte, sous la scène : leçons et vidéo des formations, puis les lives quand l'accès en a une durée
// que le fait clé ne dit pas déjà ; une offre de lives seuls dit son prochain live.
function mesureCarte(offre: OffreBoutique, fait: string | null) {
  const { formations, lives, accesLives } = offre;
  if (formations.length) {
    const lecons = formations.reduce((total, f) => total + f.totalLecons, 0);
    const video = formations.reduce((total, f) => total + f.dureeVideo, 0);
    const livesDates = accesLives?.jours && !fait?.startsWith("Accès pendant") ? insecable(`lives pendant ${libelleDuree(accesLives.jours)}`) : null;
    return suite(metaFormation(lecons, video), livesDates);
  }
  return lives[0] ? `Prochain live le ${dateCourte(lives[0].debut)} à ${heure(lives[0].debut)}` : null;
}

// Les premières étapes du parcours, pour la carte en ligne du catalogue : les modules (ou les formations d'un pack),
// puis le prochain live ; trois au plus. La vitrine montre le parcours entier.
type Etape = { nature: NatureFil; titre: string; mesure: string | null };
function apercuParcours(offre: OffreBoutique, n = 3): Etape[] {
  const contenus: Etape[] =
    offre.formations.length > 1
      ? offre.formations.map((f) => ({ nature: "formation", titre: f.titre, mesure: metaFormation(f.totalLecons, f.dureeVideo) }))
      : (offre.formations[0]?.modules ?? []).map((m) => ({
          nature: "module",
          titre: m.titre,
          mesure: suite(pluriel(m.lecons, "leçon"), formaterMinutes(m.dureeVideo)),
        }));
  const lives: Etape[] = offre.lives.map((l) => ({ nature: "live", titre: l.titre, mesure: `${dateCourte(l.debut)}, ${heure(l.debut)}` }));
  if (contenus.length && lives.length) return [...contenus.slice(0, n - 1), lives[0]];
  return (contenus.length ? contenus : lives).slice(0, n);
}

// Carte d'une offre : la scène dit ce qu'elle est (titre, dates ou durée d'accès, son parcours en fil avec la légende),
// la carte dit ce qu'il faut savoir pour choisir (mesure, inscriptions ou accès en cours) et le pied le prix d'appel et
// « Découvrir ». Toute la carte mène à la vitrine ; trois changements au survol (Card interactive). - `carte` (accueil,
// page d'une formation) : en colonne, pour une grille ou un carrousel ; - `ligne` (catalogue) : dès 760 px de contenu,
// la scène à gauche et, à droite, les trois premières étapes du parcours ; en colonne en dessous, avec deux étapes. La
// scène a une hauteur minimale qui tient un titre de deux lignes (MotTitre s'arrête à deux) : dans le carrousel de
// l'accueil, le fil, le corps et le pied des cartes voisines restent à la même hauteur. Pas d'accroche. Offre que
// l'élève a en cours et qui se reprend pour prolonger (`finAcces`) : jusqu'à quand son accès court, et « Prolonger ».
export function CarteOffre({ offre, disposition = "carte", className }: { offre: OffreBoutique; disposition?: "carte" | "ligne"; className?: string }) {
  const fait = faitCle(offre);
  const prix = prixDAppel(offre.formules);
  const ventes = etatInscriptions(offre.ventes);
  // Complet ou terminé passe avant ; sinon l'accès en cours de l'élève, puis l'état des inscriptions.
  const etat =
    offre.finAcces && !offre.ventes.raison ? { ton: "succes" as const, texte: `Accès en cours jusqu’au ${dateCourte(offre.finAcces)}`, detail: null } : ventes;
  const mesure = mesureCarte(offre, fait);
  const complet = offre.ventes.raison !== null;
  const ligne = disposition === "ligne";
  const etapes = ligne ? apercuParcours(offre) : [];
  // Nom court pour les lecteurs d'écran : titre, dates ou accès, inscriptions, prix (la scène n'est pas relue).
  const nom = [
    offre.titre,
    fait ? minuscule(fait) : null,
    etat ? `${minuscule(etat.texte)}${etat.detail ? `, ${minuscule(etat.detail)}` : ""}` : null,
    prix ? enMots(prix) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Link
      href={`/offres/${offre.slug}`}
      aria-label={nom}
      className={cn(
        cardVariants({ variant: "interactive" }),
        "grid scroll-my-6 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] text-ink",
        ligne && "@min-[760px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @min-[760px]:grid-rows-[1fr_auto]",
        className,
      )}
    >
      <Scene
        coins="aucun"
        reliure
        aria-hidden="true"
        className={cn(
          "flex min-h-[188px] min-w-0 flex-col justify-between gap-5 px-5 pt-[18px] pb-4",
          ligne && "@min-[760px]:row-span-2 @min-[760px]:min-h-[208px] @min-[760px]:px-6 @min-[760px]:pt-6 @min-[760px]:pb-5",
        )}
      >
        <div className="grid min-w-0 gap-1.5">
          <MotTitre className={complet ? "text-on-canvas-2" : undefined}>{offre.titre}</MotTitre>
          {fait ? <p className="texte-meta truncate text-on-canvas-2">{fait}</p> : null}
        </div>
        <FilOffre groupes={groupesFil(offre)} className={complet ? "opacity-70" : undefined} />
      </Scene>

      <div className={cn("grid content-start gap-2.5 px-5 pt-4 pb-[18px]", ligne && "@min-[760px]:gap-4 @min-[760px]:px-6 @min-[760px]:pt-5")}>
        <h3 className="sr-only">{offre.titre}</h3>
        {etapes.length ? (
          <ol className="grid gap-2">
            {etapes.map((etape, i) => (
              <li
                key={i}
                className={cn(
                  "grid grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-3 text-[0.9375rem] leading-snug",
                  i > 1 && "hidden @min-[760px]:grid",
                )}
              >
                <span className="grid place-items-center">
                  <FormeNoeud nature={etape.nature} petite sur="page" />
                </span>
                <span className="truncate font-medium text-ink">{etape.titre}</span>
                {etape.mesure ? (
                  <span className="texte-meta whitespace-nowrap text-ink-3">
                    <Mesure texte={etape.mesure} />
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
        {mesure ? (
          <p className={cn("texte-meta text-ink-3", ligne && "@min-[760px]:border-t @min-[760px]:border-line @min-[760px]:pt-3.5")}>
            <Mesure texte={mesure} />
          </p>
        ) : null}
        {etat ? (
          <Etat ton={etat.ton} detail={etat.detail} className="flex-wrap gap-y-0.5 whitespace-normal text-ink-2">
            {etat.texte}
          </Etat>
        ) : null}
      </div>
      <div className={cn("flex min-w-0 items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm", ligne && "@min-[760px]:px-6")}>
        {prix ? <span className="min-w-0 font-semibold text-ink tabular-nums">{prix}</span> : <span />}
        <span className="inline-flex flex-none items-center gap-1.5 font-semibold text-ink">
          {offre.finAcces ? "Prolonger" : "Découvrir"}
          <ArrowRight data-fleche="" className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
