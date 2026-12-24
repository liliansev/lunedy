import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// En-tête d'une page de l'espace élève (Accueil, Lives, Aide, Recherche, Mon compte, Espace d'un groupe), le pendant de
// components/admin/entete-page.tsx : une seule façon de composer titre, chapô et méta. - titre : h1 en voix Display
// (titre-page, 28 à 40 px), équilibré ; il peut porter un surligneur (Accueil) ; - chapô : facultatif, une phrase qui
// tient sur une ligne au téléphone ; jamais une redite du titre. Le titre suffit souvent ; - méta : ce qui situe la
// page (« Membre depuis le 28 octobre », « 2 formations · 1 live à venir »), en texte méta (13 px, ink-3) ; ce qui se
// compte passe en mono par <span className="donnee">, pas toute la ligne ; - action : à droite du titre dès 560 px de
// conteneur, dessous avant (bouton, lien « Présentation et programme ») ; - children : ce qui suit l'en-tête et lui
// appartient (champ de recherche), sous le chapô. Pas de surtitre au-dessus du titre : la barre latérale dit déjà où
// l'on est.
export function EntetePageEleve({
  titre,
  chapo,
  meta,
  action,
  compacte = false,
  titreId,
  className,
  children,
}: {
  titre: ReactNode;
  chapo?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  // Action réduite à son icône au téléphone : elle reste à droite du titre au lieu de prendre une ligne
  compacte?: boolean;
  // Identifiant du h1 (aria-labelledby d'une section, focus après une action)
  titreId?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={cn("grid gap-4", className)}>
      <div className={cn("flex items-end justify-between gap-x-6 gap-y-3", compacte ? "@max-[559px]:items-start" : "flex-wrap")}>
        <div className="grid min-w-0 flex-[1_1_20rem] justify-items-start gap-2 max-sm:gap-0.5">
          <h1 id={titreId} className="titre-page max-w-full text-balance break-words">
            {titre}
          </h1>
          {chapo ? <p className="max-w-texte text-pretty text-ink-2">{chapo}</p> : null}
          {meta ? <p className="texte-meta text-pretty text-ink-3">{meta}</p> : null}
        </div>
        {action ? <div className={cn("flex flex-wrap items-center gap-2", compacte && "flex-none")}>{action}</div> : null}
      </div>
      {children}
    </header>
  );
}
