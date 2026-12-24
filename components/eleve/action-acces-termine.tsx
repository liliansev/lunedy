import { ArrowDown, ArrowRight, Mail } from "lucide-react";
import Link from "next/link";
import { enMots, prixDAppel } from "@/components/eleve/boutique/format-offre";
import { LienContact } from "@/components/contact";
import { buttonVariants } from "@/components/ui/button";
import type { OffreBoutique } from "@/lib/boutique";
import { guillemets, INSECABLE, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Prix court d'une offre dans le libellé de l'action : la première partie du prix d'appel (« 120 € », « À partir de
// 197 € », « 3 × 99 € »), sans la seconde formule qui allongerait le bouton.
function prixCourt(offre: OffreBoutique) {
  return prixDAppel(offre.formules)?.split(" ou ")[0] ?? null;
}

// L'action d'une formation dont l'accès a pris fin, la même sur la carte de l'accueil et sur la page de la formation,
// nommée pour ce qu'elle est : - une offre ouverte la contient : « Voir l'offre « Bootcamp n8n en 5 jours » · 120 € »,
// vers sa vitrine ; - plusieurs : « Voir les 2 offres », vers leur liste sous le programme de la formation ; - aucune :
// « Écrire à l’équipe » (l'adresse de contact des réglages). `forme` : "bouton" (panneau de l'en-tête, sur la scène :
// jaune) ou "lien" (pied de la carte : lien de texte fléché).
export function ActionAccesTermine({
  slugFormation,
  offres,
  forme,
  className,
}: {
  slugFormation: string;
  offres: OffreBoutique[];
  forme: "bouton" | "lien";
  className?: string;
}) {
  const classes = cn(
    forme === "bouton"
      ? // Le nom de l'offre peut être long : le bouton passe à la ligne dans le panneau au lieu de déborder.
        cn(buttonVariants({ variant: "jaune", size: "lg" }), "h-auto min-h-12 max-w-full min-w-0 shrink py-2.5 text-left whitespace-normal")
      : "relative cible-tactile inline-flex items-center gap-1.5 font-semibold text-pretty text-ink",
    className,
  );
  const fleche = (Icone: typeof ArrowRight) => (
    <Icone data-icon="inline-end" data-fleche="" className={forme === "lien" ? "size-4 flex-none" : undefined} strokeWidth={1.75} aria-hidden="true" />
  );

  if (offres.length === 1) {
    const [offre] = offres;
    const prix = prixCourt(offre);
    return (
      <Link href={`/offres/${offre.slug}`} className={classes} aria-label={`Voir l’offre ${guillemets(offre.titre)}${prix ? `, ${enMots(prix)}` : ""}`}>
        <span>
          Voir l’offre {nomCite(offre.titre)}
          {prix ? <span className="font-semibold whitespace-nowrap tabular-nums">{`${INSECABLE}· ${prix}`}</span> : null}
        </span>
        {fleche(ArrowRight)}
      </Link>
    );
  }
  if (offres.length > 1) {
    return (
      <Link href={`/formations/${slugFormation}#titre-rouvrir`} className={classes}>
        Voir les {offres.length}
        {INSECABLE}offres
        {fleche(forme === "bouton" ? ArrowDown : ArrowRight)}
      </Link>
    );
  }
  // Le nom de la personne qui répond, l'adresse des réglages derrière (mailto).
  return (
    <LienContact className={classes}>
      <Mail data-icon="inline-start" className={forme === "lien" ? "size-4 flex-none" : undefined} strokeWidth={1.75} aria-hidden="true" />
      Écrire à l’équipe
    </LienContact>
  );
}
