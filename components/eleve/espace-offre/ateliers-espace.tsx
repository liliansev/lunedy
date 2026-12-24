import { ArrowRight, Lock, Wrench } from "lucide-react";
import Link from "next/link";
import { dateCourte, insecable, suite } from "@/components/eleve/format";
import { Mesure } from "@/components/eleve/mesure";
import { Etat, type TonEtat } from "@/components/etat";
import { cardVariants } from "@/components/ui/card";
import { formaterMinutes } from "@/lib/duree";
import type { AtelierEspace, EtatAtelier } from "@/lib/espace-offre";

// État d'un exercice en un point et un mot : à rendre (l'élève agit), déposé et en attente du retour, corrigé (le retour
// est dans la leçon), ou dans un module pas encore ouvert (« Pas encore ouvert, dès le 5 nov. »).
const ETATS: Record<EtatAtelier, { ton: TonEtat; texte: string }> = {
  a_faire: { ton: "attention", texte: "À rendre" },
  depose: { ton: "creux", texte: "En correction" },
  corrige: { ton: "succes", texte: "Corrigé" },
  ferme: { ton: "neutre", texte: "Pas encore ouvert" },
};

// Date en détail : dépôt (« déposé le 31 oct. »), correction ou ouverture du module (« le 5 nov. »).
function detail(a: AtelierEspace) {
  if (!a.le) return null;
  if (a.etat === "ferme") return `dès le ${dateCourte(a.le)}`;
  return a.etat === "depose" ? `déposé le ${dateCourte(a.le)}` : `le ${dateCourte(a.le)}`;
}

// Livrables des formations du tag (un par leçon ATELIER), dans l'ordre du programme, quel que soit leur état (à rendre,
// en correction, corrigé, pas encore ouvert) : la section s'appelle donc « Livrables », et son compteur dit ce qui
// reste à rendre (« 1 à rendre sur 3 ») ou, s'il n'y a rien à rendre, le nombre de livrables. Chaque ligne mène à la
// leçon, où se fait le dépôt et se lit la correction ; l'atelier d'un module fermé reste visible, sans lien.
export function AteliersEspace({ ateliers }: { ateliers: AtelierEspace[] }) {
  if (!ateliers.length) return null;
  const aRendre = ateliers.filter((a) => a.etat === "a_faire").length;
  return (
    <section aria-labelledby="titre-ateliers" className="grid gap-3.5">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 id="titre-ateliers" className="titre-section">
          Livrables
        </h2>
        {aRendre ? (
          <span className="texte-meta text-ink-3">
            <span className="donnee">{aRendre}</span> à rendre sur <span className="donnee">{ateliers.length}</span>
          </span>
        ) : ateliers.length > 1 ? (
          <span className="donnee text-ink-3">{ateliers.length}</span>
        ) : null}
      </div>
      <ul className={cardVariants()}>
        {ateliers.map((a) => {
          const etat = ETATS[a.etat];
          const duree = formaterMinutes(a.dureeEstimee);
          const contenu = (
            <>
              <span className="grid size-9 flex-none place-items-center rounded-tuile bg-marque-voile text-marque-texte [&_svg]:size-4" aria-hidden="true">
                {a.etat === "ferme" ? <Lock strokeWidth={1.75} /> : <Wrench strokeWidth={1.75} />}
              </span>
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="text-[0.9375rem] leading-snug font-semibold text-pretty text-ink">{a.titre}</span>
                <span className="texte-meta text-ink-3">
                  <Mesure texte={suite(a.formation, duree ? insecable(`Atelier · ${duree}`) : "Atelier")} />
                </span>
                <Etat ton={etat.ton} detail={detail(a)} className="text-ink-2 @min-[640px]:hidden">
                  {etat.texte}
                </Etat>
              </span>
              <Etat ton={etat.ton} detail={detail(a)} className="hidden flex-none text-ink-2 @min-[640px]:inline-flex">
                {etat.texte}
              </Etat>
              {a.etat === "ferme" ? null : <ArrowRight data-fleche="" className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />}
            </>
          );
          const ligne = "flex min-h-14 items-center gap-3.5 border-t border-line px-ligne py-3";
          return (
            <li key={a.id} className="grid first:[&>*]:border-t-0">
              {a.etat === "ferme" ? (
                <div className={ligne}>{contenu}</div>
              ) : (
                <Link href={a.href} className={`${ligne} transition-colors duration-150 ease-fil hover:bg-hover`}>
                  {contenu}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
