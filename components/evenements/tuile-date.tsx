import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { cn } from "@/lib/utils";

// Tuile date d'un live, partagée par la liste et le calendrier de l'élève, le bandeau de l'accueil et l'admin : un
// morceau de scène, du même noir dans les deux thèmes (The Constant Stage Rule) ; en sombre, son filet de scène suffit
// à la détacher de la carte. Mois et jour de la semaine abrégés en minuscules, Inter 12 px 500 en texte secondaire de
// la scène (les capitales espacées et le jaune criaient sur chaque tuile : le jaune reste à la progression et au
// courant), jour du mois en Inter 600. Coins de 12 px, 71 px de haut (les squelettes des listes de lives en dépendent).
// - `direct` : live en cours, tuile corail plein et texte « sur corail » en 600 (on-live : 4,75:1 en clair, 6,5:1 en
// sombre), seul corail de la ligne avec le badge (The Live Only Rule) ; - `passe` : live terminé, tuile éteinte sur
// papier gris (le noir reste aux lives qui viennent) ; - `taille="compacte"` : 44 px, sans jour de la semaine (liste du
// mois sous le calendrier). Décorative : la ligne dit la date en entier aux lecteurs d'écran. Heure du serveur
// (Europe/Paris), comme le reste de la ligne : à rendre côté serveur.
export function TuileDate({
  date,
  direct = false,
  passe = false,
  taille = "defaut",
  className,
}: {
  date: Date;
  direct?: boolean;
  passe?: boolean;
  taille?: "defaut" | "compacte";
  className?: string;
}) {
  const compacte = taille === "compacte";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid self-start rounded-tuile border text-center",
        compacte ? "w-11 gap-0.5 py-1.5" : "w-[60px] gap-1 pt-[7px] pb-1.5 max-sm:w-11 max-sm:gap-0.5 max-sm:py-1.5",
        direct
          ? "border-live bg-live text-on-live"
          : passe
            ? "border-line bg-surface-2 text-ink-2"
            : "border-canvas-line bg-canvas text-on-canvas dark:border-line-strong",
        className,
      )}
    >
      <span className={cn("text-xs leading-none font-medium", direct ? "font-semibold text-on-live" : passe ? "text-ink-3" : "text-on-canvas-2")}>
        {format(date, "MMM", { locale: fr }).replace(".", "")}
      </span>
      <span className={cn("leading-none font-semibold tracking-[-0.02em] tabular-nums", compacte ? "text-lg" : "text-2xl max-sm:text-lg")}>
        {format(date, "d")}
      </span>
      {compacte ? null : (
        <span className={cn("text-xs leading-none font-medium", direct ? "font-semibold text-on-live" : passe ? "text-ink-3" : "text-on-canvas-2")}>
          {format(date, "EEE", { locale: fr }).replace(".", "")}
        </span>
      )}
    </div>
  );
}
