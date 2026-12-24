"use client";

import * as React from "react";
import { cn } from "cn";

// Tableau : en-têtes mono 11 px capitales sur papier gris, cellules 11 × 14 px, survol de ligne, chiffres tabulaires
// partout (les colonnes de nombres s'alignent, même en Inter). `etiquette` nomme le conteneur qui défile
// (role="region") ; il ne devient un arrêt de tabulation que s'il déborde vraiment (760 px minimum sur téléphone),
// sinon on tabulerait sur une zone qui ne défile pas. Son anneau est tracé vers l'intérieur et suit les coins du parent
// : posé dans une carte cadre (overflow-hidden), un anneau extérieur serait rogné (constat NOUVEAU-F-3).
function Table({ className, etiquette, ...props }: React.ComponentProps<"table"> & { etiquette?: string }) {
  const [deborde, setDeborde] = React.useState(false);

  const suivre = React.useCallback(
    (el: HTMLDivElement | null) => {
      if (!el || !etiquette) return;
      const mesurer = () => setDeborde(el.scrollWidth > el.clientWidth + 1);
      mesurer();
      const observateur = new ResizeObserver(mesurer);
      observateur.observe(el);
      if (el.firstElementChild) observateur.observe(el.firstElementChild);
      return () => observateur.disconnect();
    },
    [etiquette],
  );

  return (
    <div
      ref={suivre}
      data-slot="table-container"
      className="relative w-full overflow-x-auto rounded-[inherit] focus-visible:-outline-offset-2"
      {...(etiquette ? { role: "region", "aria-label": etiquette, tabIndex: deborde ? 0 : undefined } : {})}
    >
      <table data-slot="table" className={cn("w-full caption-bottom text-sm tabular-nums", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b [&_tr]:border-line", className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return <tfoot data-slot="table-footer" className={cn("border-t border-line bg-surface-2 font-medium [&>tr]:last:border-b-0", className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-line transition-colors duration-150 ease-fil hover:bg-hover has-aria-expanded:bg-hover data-[state=selected]:bg-choisi",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn("surtitre h-(--entete-tableau) bg-surface-2 px-3.5 text-left align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td data-slot="table-cell" className={cn("px-3.5 py-(--cellule-y) align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0", className)} {...props} />
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn("texte-meta mt-4 text-ink-3", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
