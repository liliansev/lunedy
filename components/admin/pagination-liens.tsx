"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { Pagination, PaginationEllipsis, PaginationItem, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";

// Numéros et flèches du pied de liste, en liens (l'adresse porte la page). Ordinateur : la courante et ses voisines ;
// téléphone (conteneur de moins de 560 px) : la courante seule entre la première et la dernière. Une ancre dans le modèle
// (liste loin du haut de la page) est gardée.
export function PaginationLiens({ page, pages, modele }: { page: number; pages: number; modele: string }) {
  const adresse = (n: number) => {
    const url = new URL(modele, "http://x");
    if (n === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(n));
    const requete = url.searchParams.toString();
    return `${url.pathname}${requete ? `?${requete}` : ""}${url.hash}`;
  };
  return (
    <>
      <Liens page={page} pages={pages} adresse={adresse} siblings={1} className="@max-[560px]:hidden" />
      <Liens
        page={page}
        pages={pages}
        adresse={adresse}
        siblings={0}
        className="@min-[560px]:hidden @max-[340px]:[&_a]:w-9 @max-[340px]:[&_a]:min-w-0 @max-[340px]:[&_a]:px-0"
      />
    </>
  );
}

// L'adresse vient de getHref : un <Link href=""> passé en élément l'écraserait. Au bout de la liste, l'étape la perd :
// une ancre sans href plutôt qu'un <Link> qui en exige une.
const lien = ({ href, ...props }: ComponentProps<"a">) => (href ? <Link href={href} {...props} /> : <a {...props} />);

function Liens({
  page,
  pages,
  adresse,
  siblings,
  className,
}: {
  page: number;
  pages: number;
  adresse: (n: number) => string;
  siblings: number;
  className: string;
}) {
  return (
    <Pagination page={page} pageCount={pages} siblings={siblings} getHref={adresse} className={className}>
      <PaginationList>
        {({ items }) => (
          <>
            <PaginationItem>
              <PaginationPrevious render={lien} />
            </PaginationItem>
            {items.map((item) => (
              <PaginationItem key={item}>{typeof item === "number" ? <PaginationLink page={item} render={lien} /> : <PaginationEllipsis />}</PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext render={lien} />
            </PaginationItem>
          </>
        )}
      </PaginationList>
    </Pagination>
  );
}
