import { Calendrier, EnveloppeOuverte, type Icone as TypeIcone, Outil } from "@/components/icones";
import Link from "next/link";
import type { ReactNode } from "react";
import { insecable, pluriel, suite } from "@/components/eleve/format";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { bientot, heure } from "@/components/evenements/dates";
import type { CeQuiReste } from "@/lib/catalogue";
import { INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Une ligne de la carte : tuile d'icône de 28 px sur pierre, surtitre de ce dont il s'agit (en texte méta), valeur en
// titre de ligne, détail en méta. Lien vers la leçon ou le live quand il y en a un : toute la ligne se presse.
function Ligne({ Icone, quoi, valeur, detail, href }: { Icone: TypeIcone; quoi: ReactNode; valeur: ReactNode; detail?: ReactNode; href?: string }) {
  const contenu = (
    <>
      <span className="mt-0.5 grid size-7 flex-none place-items-center rounded-tuile bg-accent-soft text-ink-2 [&_svg]:size-4" aria-hidden="true">
        <Icone strokeWidth={1.75} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="texte-meta flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ink-3">{quoi}</span>
        <span className="text-[0.9375rem] leading-snug font-semibold text-ink">{valeur}</span>
        {detail ? <span className="texte-meta text-ink-3">{detail}</span> : null}
      </span>
    </>
  );
  const ligne = "grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3 py-3";
  return (
    <li className="border-t border-line first:border-t-0">
      {href ? (
        <Link href={href} className={cn(ligne, "anneau-dedans -mx-2 rounded-[10px] px-2 transition-colors duration-150 hover:bg-hover active:bg-hover")}>
          {contenu}
        </Link>
      ) : (
        <div className={ligne}>{contenu}</div>
      )}
    </li>
  );
}

// « Ce qui reste » à droite du programme, sur la page d'une formation (collante au-delà de 1 000 px de contenu, sous
// l'en-tête en dessous) : seulement ce qui demande une action hors du programme, le livrable à rendre ou en correction et
// le prochain live lié à la formation par ses tags (2026-11-13 : le temps restant est dans l'en-tête, le jalon dans le
// programme). Rien à dire : la carte ne s'affiche pas.
export function CarteCeQuiReste({ reste, slugFormation, className }: { reste: CeQuiReste; slugFormation: string; className?: string }) {
  const lecon = (slug: string) => `/formations/${slugFormation}/${slug}`;
  const lignes: ReactNode[] = [];

  if (reste.aRendre[0]) {
    const autres = reste.aRendre.length - 1;
    lignes.push(
      <Ligne
        key="a-rendre"
        Icone={Outil}
        quoi={reste.aRendre.length > 1 ? `${reste.aRendre.length} livrables à rendre` : "Livrable à rendre"}
        valeur={reste.aRendre[0].titre}
        detail={autres ? `Et ${pluriel(autres, "autre")}` : null}
        href={lecon(reste.aRendre[0].slug)}
      />,
    );
  }
  if (reste.enCorrection[0]) {
    lignes.push(
      <Ligne
        key="correction"
        Icone={EnveloppeOuverte}
        quoi={reste.enCorrection.length > 1 ? `${reste.enCorrection.length} livrables en correction` : "Livrable en correction"}
        valeur={reste.enCorrection[0].titre}
        detail="Le retour de l’équipe arrive par e-mail"
        href={lecon(reste.enCorrection[0].slug)}
      />,
    );
  }
  if (reste.live) {
    const { live } = reste;
    lignes.push(
      <Ligne
        key="live"
        Icone={Calendrier}
        quoi={
          live.direct ? (
            <BadgeDirect />
          ) : (
            <span>
              {suite("Prochain live", insecable(bientot(live.debut)))}
              {`${INSECABLE}· `}
              <span className="donnee text-ink-2">{heure(live.debut)}</span>
            </span>
          )
        }
        valeur={live.titre}
        href={`/evenements#evenement-${live.id}`}
      />,
    );
  }

  if (!lignes.length) return null;
  return (
    <section
      aria-labelledby="titre-ce-qui-reste"
      className={cn("grid rounded-panneau border border-line bg-card px-4", lignes.length > 1 ? "pt-3.5 pb-1" : "py-0.5", className)}
    >
      {/* Une seule ligne se nomme déjà (« Prochain live », « Livrable à rendre ») : le titre ne sert qu'à l'oreille */}
      <h2 id="titre-ce-qui-reste" className={cn("surtitre", lignes.length > 1 ? "pb-1" : "sr-only")}>
        Ce qui reste
      </h2>
      <ul>{lignes}</ul>
    </section>
  );
}
