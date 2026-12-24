import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { bientot, heure, horaire, jourComplet } from "@/components/evenements/dates";
import { type LiveDuMenu, MenuLive } from "@/components/evenements/menu-live";
import { TuileDate } from "@/components/evenements/tuile-date";
import { Tag } from "@/components/tag";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import type { CouleurTag } from "@/generated/prisma/enums";
import type { EvenementDuMois } from "@/lib/evenements";
import { cn } from "@/lib/utils";

const VARIABLE: Record<CouleurTag, string> = {
  SARCELLE: "var(--tag-sarcelle)",
  ORANGE: "var(--tag-orange)",
  BLEU: "var(--tag-bleu)",
  ROSE: "var(--tag-rose)",
  OLIVE: "var(--tag-olive)",
  VIOLET: "var(--tag-violet)",
};
const JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

// Semaines affichées pour un mois : du lundi qui précède le 1er au dimanche qui suit le dernier jour.
export function bornesDuMois(mois: Date) {
  return { debut: startOfWeek(startOfMonth(mois), { weekStartsOn: 1 }), fin: endOfWeek(endOfMonth(mois), { weekStartsOn: 1 }) };
}

// Couleur du point d'une pastille : celle du premier tag, encre 3 sans tag.
const couleur = (e: EvenementDuMois) => (e.tags[0] ? VARIABLE[e.tags[0].couleur] : "var(--ink-3)");

// Données du menu d'un live, écrites ici (serveur, heure de Paris).
function versMenu(e: EvenementDuMois): LiveDuMenu {
  return {
    id: e.id,
    titre: e.titre,
    debut: e.debut.toISOString(),
    fin: e.fin.toISOString(),
    quand: jourComplet(e.debut),
    horaire: horaire(e.debut, e.fin),
    bientot: bientot(e.debut),
    etat: e.etat,
    tags: e.tags,
    rejoindre: e.rejoindre,
    proposerTheme: e.proposerTheme,
    rediffusion: e.rediffusion
      ? { href: e.rediffusion.href, ouvreLe: e.rediffusion.ouvreLe ? format(e.rediffusion.ouvreLe, "do MMMM", { locale: fr }) : null }
      : null,
    rappel: e.rappel ? { etat: e.rappel.etat, envoi: e.rappel.envoi.toISOString(), modifiable: e.rappel.modifiable } : null,
  };
}

const etiquette = (e: EvenementDuMois) =>
  `${e.titre}, ${jourComplet(e.debut)} à ${heure(e.debut)}${e.etat === "direct" ? ", en direct" : e.etat === "passe" ? ", passé" : ""}`;

// Vue calendrier des lives : grille claire de 7 colonnes, jours hors du mois sur papier gris, jour courant en pastille
// noire au chiffre jaune (jaune plein au chiffre noir en sombre), pastilles de live sur papier gris avec le point du
// tag, voile corail pour un live en cours, contour seul une fois passé. Chaque pastille ouvre le menu des actions du
// live. Sous 640 px, les pastilles deviennent des points et toute la case du jour mène aux lives de ce jour, listés
// seuls sous la grille, chacun avec le même menu. Dès 640 px, pas de liste sous la grille : les pastilles disent déjà
// l'heure et le titre (2026-11-13, une information dite une fois). `masquerTag` : le groupe du filtre en cours, que la
// liste ne répète pas.
export function Calendrier({
  mois,
  evenements,
  adresse,
  lienPage,
  prochain,
  masquerTag,
}: {
  mois: Date;
  evenements: EvenementDuMois[];
  adresse: (mois: Date) => string;
  // Adresse absolue de la page des événements (texte joint aux agendas)
  lienPage: string;
  // Début du prochain live (en cours ou à venir), pour un mois sans live
  prochain?: Date | null;
  masquerTag?: string;
}) {
  const { debut, fin } = bornesDuMois(mois);
  const jours = eachDayOfInterval({ start: debut, end: fin });
  const aujourdhui = new Date();
  const titre = format(mois, "MMMM yyyy", { locale: fr });
  const menus = new Map(evenements.map((e) => [e.id, versMenu(e)]));

  return (
    <section aria-labelledby="mois-affiche" className={cardVariants()}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 pr-3 pl-ligne">
        <h2 id="mois-affiche" aria-live="polite" className="titre-section first-letter:uppercase">
          {titre}
        </h2>
        <nav aria-label="Changer de mois" className="flex items-center gap-0.5">
          {isSameMonth(mois, aujourdhui) ? null : (
            <Link href={adresse(aujourdhui)} scroll={false} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Aujourd’hui
            </Link>
          )}
          <Link
            href={adresse(addMonths(mois, -1))}
            scroll={false}
            aria-label="Mois précédent"
            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          >
            <ChevronLeft strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link href={adresse(addMonths(mois, 1))} scroll={false} aria-label="Mois suivant" className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
            <ChevronRight strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </nav>
      </div>

      <div className="grid grid-cols-7 border-b border-line" aria-hidden="true">
        {JOURS.map((j) => (
          <span key={j} className="surtitre px-2.5 py-2 @max-[640px]:px-1 @max-[640px]:py-1.5 @max-[640px]:text-center">
            {j}
          </span>
        ))}
      </div>

      <ol className="grid grid-cols-7">
        {jours.map((jour) => {
          const duJour = evenements.filter((e) => isSameDay(e.debut, jour));
          const horsMois = !isSameMonth(jour, mois);
          const estAujourdhui = isSameDay(jour, aujourdhui);
          return (
            <li
              key={jour.toISOString()}
              className={cn(
                "relative grid min-h-16 content-start gap-1 border-b border-l border-line p-1 first:border-l-0 nth-[7n+1]:border-l-0 @min-[640px]:min-h-[108px] @min-[640px]:p-1.5",
                horsMois && "bg-surface-2",
              )}
            >
              <span
                className={cn(
                  "grid h-6 min-w-6 place-items-center justify-self-start rounded-full px-1 text-xs tabular-nums @max-[640px]:justify-self-center",
                  // Jour courant : noir et jaune (11:1), comme la tuile date ; jaune plein et chiffre noir en sombre.
                  // Hors du mois : encre 3 (4,9:1 sur le papier gris) ; la case grisée dit déjà « hors du mois ».
                  estAujourdhui ? "bg-primary font-semibold text-primary-foreground" : horsMois ? "text-ink-3" : "text-ink-2",
                  // Au téléphone, un jour qui a un live se lit comme pressable : chiffre en encre, en gras.
                  duJour.length > 0 && !estAujourdhui && "@max-[639px]:font-semibold @max-[639px]:text-ink",
                )}
              >
                <span className="sr-only">{jourComplet(jour)}</span>
                <span aria-hidden="true">{format(jour, "d")}</span>
                {estAujourdhui ? <span className="sr-only"> (aujourd’hui)</span> : null}
              </span>
              {duJour.length ? (
                <>
                  {/* Large : une pastille par live, qui ouvre ses actions */}
                  <ul className="hidden gap-1 @min-[640px]:grid">
                    {duJour.map((e) => (
                      <li key={e.id} className="min-w-0">
                        <Pastille e={e} live={menus.get(e.id)!} lienPage={lienPage} />
                      </li>
                    ))}
                  </ul>
                  {/* Étroit : des points, et toute la case (64 px de haut au moins) mène aux lives du jour sous la grille */}
                  <span aria-hidden="true" className="flex flex-wrap justify-center gap-1.5 @min-[640px]:hidden">
                    {duJour.map((e) => (
                      <i
                        key={e.id}
                        style={{ "--tag": couleur(e) } as React.CSSProperties}
                        className={cn("size-[7px] rounded-full", e.etat === "direct" ? "bg-live" : "bg-(--tag)", e.etat === "passe" && "opacity-55")}
                      />
                    ))}
                  </span>
                  {/* Un jour d'un autre mois mène à ce mois-là (sa liste porte le live) ; sinon, aux lives du jour sous la grille. */}
                  <a
                    href={`${horsMois ? adresse(jour) : ""}#${idJour(jour)}`}
                    aria-label={`${duJour.length > 1 ? `${duJour.length} lives` : "1 live"}, ${jourComplet(jour)}`}
                    className="anneau-dedans absolute inset-0 @min-[640px]:hidden"
                  />
                </>
              ) : null}
            </li>
          );
        })}
      </ol>

      <ListeDuMois mois={mois} evenements={evenements.filter((e) => isSameMonth(e.debut, mois))} menus={menus} lienPage={lienPage} masquerTag={masquerTag}>
        {prochain && !isSameMonth(prochain, mois) ? (
          <Link href={adresse(prochain)} scroll={false} className="lien">
            Prochain live le {format(prochain, "do MMMM", { locale: fr })}
          </Link>
        ) : null}
      </ListeDuMois>
    </section>
  );
}

// « Lives d'octobre », « Lives de novembre »
const titreListe = (mois: Date) => {
  const nom = format(mois, "MMMM", { locale: fr });
  return `Lives ${/^[aeiouyh]/i.test(nom) ? "d’" : "de "}${nom}`;
};

// Ancre des lives d'un jour sous la grille, visée par la case du jour au téléphone.
const idJour = (jour: Date) => `cal-jour-${format(jour, "yyyy-MM-dd")}`;

// Les lives du mois sous la grille, au téléphone seulement (la grille n'y montre que des points) : groupés par jour, et
// réduits au jour touché (la case vise son groupe, `:target` cache les autres ; « Tout le mois » les rend). Chaque ligne
// ouvre le même menu qu'une pastille. Pas de « Passé » au-dessus d'un live passé : la date le dit, la tuile s'éteint.
// Mois sans live : la phrase reste à toutes les tailles, avec le lien vers le prochain live.
function ListeDuMois({
  mois,
  evenements,
  menus,
  lienPage,
  masquerTag,
  children,
}: {
  mois: Date;
  evenements: EvenementDuMois[];
  menus: Map<string, LiveDuMenu>;
  lienPage: string;
  masquerTag?: string;
  // Lien vers le prochain live, pour un mois sans live
  children?: React.ReactNode;
}) {
  if (!evenements.length) {
    return (
      <p className="px-ligne py-3.5 text-sm text-ink-3">
        Aucun live ce mois-ci.{children ? " " : null}
        {children}
      </p>
    );
  }
  const jours = [...Map.groupBy(evenements, (e) => idJour(e.debut))];
  return (
    <div className="group/liste @min-[640px]:hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 py-1 pr-2 pl-ligne">
        <h3 className="surtitre py-1">{titreListe(mois)}</h3>
        <a href="#mois-affiche" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden group-has-[li:target]/liste:inline-flex")}>
          Tout le mois
        </a>
      </div>
      <ul className="grid has-[>li:target]:[&>li:not(:target)]:hidden">
        {jours.map(([id, duJour]) => (
          <li key={id} id={id} className="scroll-mt-24 border-b border-line last:border-b-0">
            <ul className="grid divide-y divide-line">
              {duJour.map((e) => {
                const passe = e.etat === "passe";
                const tags = e.tags.filter((t) => t.nom !== masquerTag);
                return (
                  <li key={e.id}>
                    <MenuLive
                      live={menus.get(e.id)!}
                      adresse={lienPage}
                      aria-label={`${etiquette(e)}, voir les actions`}
                      className="anneau-dedans grid w-full grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-4 px-ligne py-3 text-left transition-colors hover:bg-hover aria-expanded:bg-hover"
                    >
                      <TuileDate date={e.debut} direct={e.etat === "direct"} passe={passe} taille="compacte" />
                      <span className="grid min-w-0 gap-1">
                        {e.etat === "direct" || tags.length || !passe ? (
                          <span className="flex flex-wrap items-center gap-1.5">
                            {e.etat === "direct" ? <BadgeDirect /> : passe ? null : <span className="surtitre">{bientot(e.debut)}</span>}
                            {tags.map((t) => (
                              <Tag key={t.nom} nom={t.nom} couleur={t.couleur} />
                            ))}
                          </span>
                        ) : null}
                        <span className={cn("titre-carte", passe ? "text-ink-2" : "text-ink")}>{e.titre}</span>
                        <span className={cn("donnee", passe ? "text-ink-3" : "text-ink-2")}>{horaire(e.debut, e.fin)}</span>
                      </span>
                      <ChevronDown className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                    </MenuLive>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Pastille d'un live : bloc aux coins de 10 px sur papier gris cerclé d'un filet (visible aussi sur une case hors du
// mois) ; en haut le point du tag de 7 px et l'heure en mono, dessous le titre sur deux lignes au plus (une case de 160
// px tronquait « Atelier Mak… » sur une seule). La couleur du tag ne teinte jamais le fond. Live en cours : voile
// corail, corail encre (lisible en clair et en sombre). Passé : filet seul, texte en encre 2 et 3.
function Pastille({ e, live, lienPage }: { e: EvenementDuMois; live: LiveDuMenu; lienPage: string }) {
  const direct = e.etat === "direct";
  const passe = e.etat === "passe";
  return (
    <MenuLive
      live={live}
      adresse={lienPage}
      aria-label={etiquette(e)}
      style={{ "--tag": couleur(e) } as React.CSSProperties}
      className={cn(
        "anneau-dedans grid w-full min-w-0 gap-0.5 rounded-md border px-2 py-1.5 text-left text-xs leading-tight transition-colors",
        direct
          ? "border-transparent bg-live-soft font-semibold text-live-text hover:bg-[color-mix(in_srgb,var(--live)_22%,var(--surface))] aria-expanded:bg-[color-mix(in_srgb,var(--live)_22%,var(--surface))]"
          : passe
            ? "border-line text-ink-2 hover:bg-hover aria-expanded:bg-hover"
            : "border-line bg-surface-2 font-medium text-ink hover:bg-hover aria-expanded:bg-hover dark:bg-hover dark:hover:bg-line-strong dark:aria-expanded:bg-line-strong",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <i className={cn("size-[7px] flex-none rounded-full", direct ? "bg-live" : "bg-(--tag)", passe && "opacity-55")} aria-hidden="true" />
        <span className={cn("font-medium tabular-nums", direct ? "text-live-text" : passe ? "text-ink-3" : "text-ink-2")}>{heure(e.debut)}</span>
      </span>
      <span className="line-clamp-2 min-w-0 break-words">{e.titre}</span>
    </MenuLive>
  );
}
