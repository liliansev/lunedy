import { PaginationLiens } from "@/components/admin/pagination-liens";
import { formaterNombre } from "@/lib/typographie";

// Pied d'une liste d'admin découpée en pages (élèves, commentaires) : « 51 à 100 sur 132 » en mono à gauche, puis à
// droite la pagination (flèches, numéros compacts « 1 … 4 5 6 … 9 », page courante enfoncée). Une seule page : rien
// (le total est dit ailleurs). `debut` : rang de la première ligne affichée (1 pour la première page). `lienPage` :
// l'adresse d'une page ; sans lui, elle se déduit des adresses précédente et suivante (paramètre `page`).
export function Pagination({
  total,
  debut,
  affiches,
  page,
  pages,
  precedente,
  suivante,
  lienPage,
}: {
  total: number;
  debut: number;
  affiches: number;
  page: number;
  pages: number;
  precedente: string | null;
  suivante: string | null;
  lienPage?: (page: number) => string;
}) {
  const modele = lienPage ? lienPage(1) : (precedente ?? suivante);
  if (!total || pages <= 1 || !modele) return null;
  const fin = debut + affiches - 1;
  return (
    <div className="texte-meta flex flex-wrap items-center justify-between gap-3 text-ink-3">
      <p>
        <span className="donnee text-ink-2">{formaterNombre(debut)}</span>
        {fin > debut ? (
          <>
            {" "}
            à <span className="donnee text-ink-2">{formaterNombre(fin)}</span>
          </>
        ) : null}{" "}
        sur <span className="donnee text-ink-2">{formaterNombre(total)}</span>
      </p>
      <PaginationLiens page={page} pages={pages} modele={modele} />
    </div>
  );
}
