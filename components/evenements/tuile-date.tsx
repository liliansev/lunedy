import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { styleMatiere } from "@/lib/matiere";
import { cn } from "@/lib/utils";

// Tuile date d'un rendez-vous, partagée par la liste et le calendrier des lives, le bandeau de l'accueil et l'admin.
// Même teinte que les créneaux d'une session : bleu à venir (rubrique des rendez-vous), papier éteint une fois passé,
// corail plein pendant le direct. Mois et jour de la semaine abrégés en minuscules, 71 px de haut (les squelettes des
// listes de lives en dépendent), 44 px en `taille="compacte"`, sans jour de la semaine. Décorative : la ligne dit la
// date en entier aux lecteurs d'écran. Heure du serveur (Europe/Paris) : à rendre côté serveur.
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
      style={direct || passe ? undefined : styleMatiere("bleu")}
      className={cn(
        "grid self-start rounded-tuile border text-center",
        compacte ? "w-11 gap-0.5 py-1.5" : "w-[60px] gap-1 pt-[7px] pb-1.5 max-sm:w-11 max-sm:gap-0.5 max-sm:py-1.5",
        direct ? "border-live bg-live text-on-live" : passe ? "border-line bg-surface-2 text-ink-2" : "border-transparent bg-(--matiere) text-encre-matiere",
        className,
      )}
    >
      <span className={cn("text-xs leading-none font-medium", direct ? "font-semibold text-on-live" : passe ? "text-ink-3" : "text-encre-matiere")}>
        {format(date, "MMM", { locale: fr }).replace(".", "")}
      </span>
      <span className={cn("leading-none font-semibold tracking-[-0.02em] tabular-nums", compacte ? "text-lg" : "text-2xl max-sm:text-lg")}>
        {format(date, "d")}
      </span>
      {compacte ? null : (
        <span className={cn("text-xs leading-none font-medium", direct ? "font-semibold text-on-live" : passe ? "text-ink-3" : "text-encre-matiere")}>
          {format(date, "EEE", { locale: fr }).replace(".", "")}
        </span>
      )}
    </div>
  );
}
