import { AtSign, Check, LogIn, Mail, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const ETAPES: { libelle: string; Icone: LucideIcon }[] = [
  { libelle: "Votre adresse", Icone: AtSign },
  { libelle: "Votre boîte mail", Icone: Mail },
  { libelle: "Votre espace", Icone: LogIn },
];

// Le parcours de connexion dessiné comme le fil d'une formation : trois nœuds de 22 px aux coins de 7 px reliés par un
// trait de 2 px. Étape faite : nœud plein (encre ; clair en sombre, comme le programme de la planche B) et fil tracé ;
// étape en cours : nœud jaune cerclé d'encre (un repère jaune sur du clair porte un contour encre) ; à venir : nœud
// vide cerclé du filet de contrôle (control-line, 3,8:1 sur la carte dans les deux thèmes, comme les nœuds à venir du
// programme). Dit d'un coup d'œil comment marche une connexion sans mot de passe. Montré une fois l'action faite (lien
// envoyé, lien ouvert), là où il rassure ; jamais sur la première vue, dont le champ doit venir en premier (lecteur
// d'écran compris). L'étape 2 nomme un lieu, pas un état : rien n'est encore reçu.
export function EtapesConnexion({ etape }: { etape: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Connexion en trois étapes" className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-1.5">
      {ETAPES.map(({ libelle, Icone }, i) => {
        const rang = i + 1;
        const faite = rang < etape;
        const courante = rang === etape;
        return (
          <li
            key={libelle}
            aria-current={courante ? "step" : undefined}
            className={cn(
              "relative grid justify-items-start gap-2",
              // Fil vers l'étape suivante, du bord du nœud au début de la colonne d'après
              rang < ETAPES.length && "after:absolute after:top-[10px] after:right-0 after:left-[28px] after:h-0.5 after:rounded-full after:bg-wire-idle",
              faite && "after:bg-wire",
            )}
          >
            <span
              className={cn(
                "relative grid size-[22px] place-items-center rounded-noeud border-[1.5px] border-control-line bg-surface text-ink-3",
                faite && "border-wire bg-wire text-on-marque",
                courante && "border-2 border-marque-trait bg-surface text-ink shadow-[0_0_0_3px_var(--focus-ring)]",
              )}
              aria-hidden="true"
            >
              {faite ? <Check className="size-3" strokeWidth={2.5} /> : <Icone className="size-3" strokeWidth={1.75} />}
            </span>
            <span className={cn("legende text-ink-3", courante && "font-semibold text-ink")}>
              {libelle}
              <span className="sr-only">{faite ? ", faite" : courante ? ", étape en cours" : ", à venir"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
