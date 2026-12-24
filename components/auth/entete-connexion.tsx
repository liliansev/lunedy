import type { ReactNode, Ref } from "react";
import { Skeleton } from "@/components/ui/skeleton";

// En-tête des pages publiques de connexion : titre Inter 700 centré, une phrase en encre 2 qui tient sur une ligne au
// téléphone ; la carte du formulaire suit. Le surligneur jaune (posé par l'appelant) est réservé aux moments positifs :
// l'arrivée (« votre espace », « presque », « revoir »), la boîte mail à ouvrir, un achat confirmé ; jamais sur une
// erreur, une attente, un désabonnement ni une suppression (The Highlighter Is Good News Rule). `titreRef` : le titre
// reçoit le focus quand la vue change (après l'envoi du lien), d'où tabIndex -1 sans anneau.
export function EnTeteConnexion({ titre, children, titreRef }: { titre: ReactNode; children?: ReactNode; titreRef?: Ref<HTMLHeadingElement> }) {
  return (
    <div className="grid justify-items-center gap-3 text-center">
      <h1 ref={titreRef} tabIndex={titreRef ? -1 : undefined} className="titre-page text-balance outline-none">
        {titre}
      </h1>
      {/* Pleine largeur et taille contenue : une adresse coupée (PhraseAdresse) ne pousse jamais la page en largeur. */}
      {children ? <p className="w-full max-w-[44ch] text-balance text-ink-2 [contain:inline-size]">{children}</p> : null}
    </div>
  );
}

// Squelette de l'en-tête, aux dimensions du titre sur deux lignes au téléphone et de la phrase.
export function SqueletteEnTete() {
  return (
    <div className="grid justify-items-center gap-3" aria-hidden="true">
      <Skeleton className="h-10 w-72 max-w-full" />
      <Skeleton className="h-5 w-80 max-w-full" />
    </div>
  );
}

// Phrase d'en-tête qui cite une adresse (« Connexion avec prenom@exemple.fr ») : elle reste sur une ligne, une adresse
// trop longue se coupe d'une ellipse (entière au survol et pour les lecteurs d'écran, qui lisent tout le texte).
export function PhraseAdresse({ avant = "", adresse, apres = "" }: { avant?: string; adresse: string; apres?: string }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-baseline">
      {avant ? <span className="shrink-0 whitespace-pre">{avant}</span> : null}
      <strong className="min-w-0 truncate font-semibold text-ink" title={adresse}>
        {adresse}
      </strong>
      {apres ? <span className="shrink-0">{apres}</span> : null}
    </span>
  );
}
