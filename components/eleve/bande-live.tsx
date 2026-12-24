import { ArrowRight, Radio } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { bientot, dateLongue, heure, insecable, suite } from "@/components/eleve/format";
import { RappelLive } from "@/components/eleve/rappel-live";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { TuileDate } from "@/components/evenements/tuile-date";
import { buttonVariants } from "@/components/ui/button";
import type { EvenementAffiche } from "@/lib/evenements";
import { cn } from "@/lib/utils";

// Grille de la bande : tuile date de 60 px et texte ; les actions à droite dès 700 px de contenu, en dessous avant sur
// toute la largeur (sous la tuile et le texte, pas décalées dans la colonne du texte).
const GRILLE =
  "grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-[18px] py-3.5 max-sm:grid-cols-[44px_minmax(0,1fr)] max-sm:gap-x-3 max-sm:px-4 @min-[700px]:grid-cols-[60px_minmax(0,1fr)_auto]";

// Bande « Prochain live » ou « En direct » de l'accueil et de l'espace d'un tag. La tuile date est celle de la page des
// lives (une seule tuile partout, NOUVEAU-C-G-2) ; un surtitre (« Prochain live · Demain · 18:30 », « Demain · 18:30 »
// au téléphone : la tuile dit la date) au-dessus du titre du live, qui est le titre (h2) de la bande : qui navigue par
// titres entend le nom du live. Puis « Me rappeler » et le lien vers les lives, sur une carte blanche aux coins de 18
// px, la même à l'accueil et dans l'espace d'un tag (2026-12-05). En direct seulement, l’heure de fin remplace la tuile
// date pour laisser la reprise visible au téléphone. « Rejoindre le live » passe par /lives/<id>/rejoindre, qui note la
// présence puis mène à la visio : un simple <a>, jamais préchargé. `suite` : le lien secondaire (« Voir les lives » par
// défaut ; l'espace d'un tag mène à sa propre liste des lives).
export function BandeLive({
  evenement,
  suite: lienSuite = { href: "/evenements", libelle: "Voir les lives" },
}: {
  evenement: EvenementAffiche;
  suite?: { href: string; libelle: string };
}) {
  const direct = evenement.etat === "direct";
  const voirLesLives = (
    <Link href={lienSuite.href} className={cn(buttonVariants({ variant: evenement.rejoindre ? "ghost" : "outline" }), direct && "min-h-11 @max-[390px]:px-2")}>
      {lienSuite.libelle}
      <ArrowRight data-icon="inline-end" className={direct ? "@max-[360px]:hidden" : undefined} strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );

  let actions: ReactNode;
  if (evenement.rejoindre) {
    actions = (
      <div className="flex flex-wrap items-center gap-1">
        <a href={evenement.rejoindre} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline" }), "min-h-11 px-3")}>
          <Radio className={direct ? "icone-arcs" : undefined} strokeWidth={1.75} aria-hidden="true" />
          <span>
            Rejoindre<span className="@max-[600px]:sr-only"> le live</span>
          </span>
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
        {voirLesLives}
      </div>
    );
  } else if (direct) {
    actions = (
      <div className="flex flex-wrap items-center gap-2">
        {voirLesLives}
        <span className="text-xs text-ink-3">Le lien de la visio arrive</span>
      </div>
    );
  } else if (evenement.rappel) {
    // Au téléphone, la rangée passe sous le titre : « Me rappeler » garde son libellé (une cloche seule ne se devine pas).
    actions = (
      <RappelLive
        key={`${evenement.rappel.etat}-${evenement.rappel.modifiable}`}
        evenementId={evenement.id}
        titre={evenement.titre}
        etat={evenement.rappel.etat}
        envoi={evenement.rappel.envoi.toISOString()}
        modifiable={evenement.rappel.modifiable}
        voisin={voirLesLives}
        className="@min-[700px]:flex-nowrap @min-[700px]:justify-end"
      />
    );
  } else {
    actions = voirLesLives;
  }

  return (
    <section
      aria-labelledby={`titre-bande-live-${evenement.id}`}
      className={cn(
        "rounded-panneau border border-line bg-card",
        direct ? "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-[18px] py-3" : GRILLE,
      )}
    >
      {direct ? null : <TuileDate date={evenement.debut} className="@min-[700px]:self-center" />}
      <div className={cn("grid min-w-0 gap-1", direct && "flex-[1_1_18rem]")}>
        {direct ? (
          <p className="texte-meta flex flex-wrap items-center gap-2 text-ink-3">
            <BadgeDirect />
            <span className="tabular-nums">Jusqu’à {heure(evenement.fin)}</span>
          </p>
        ) : (
          <p className="surtitre text-xs">
            <span className="@max-[559px]:hidden">{insecable("Prochain live")} · </span>
            {suite(insecable(bientot(evenement.debut)), heure(evenement.debut))}
          </p>
        )}
        <h2 id={`titre-bande-live-${evenement.id}`} className="titre-carte text-pretty text-ink">
          {evenement.titre}
          <span className="sr-only">
            , {direct ? "en direct, " : ""}
            {dateLongue(evenement.debut)} de {heure(evenement.debut)} à {heure(evenement.fin)}
          </span>
        </h2>
      </div>
      <div className="col-span-full grid justify-items-start gap-1.5 @min-[700px]:col-span-1 @min-[700px]:col-start-3 @min-[700px]:justify-items-end">
        {actions}
      </div>
    </section>
  );
}
