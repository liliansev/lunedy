import type { ReactNode } from "react";
import type { OrigineAcces, SourcePresence, StatutSujet } from "@/generated/prisma/enums";
import { Etat } from "@/components/etat";
import { cardVariants } from "@/components/ui/card";
import { formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Écritures et gabarits communs à la page d'un groupe d'accès (/admin/groupes/<id>), côté serveur comme dans les composants clients.
// Dates à l'heure de Paris quel que soit le fuseau du serveur ou du navigateur (même rendu des deux côtés, pas d'écart
// à l'hydratation).

const FUSEAU = "Europe/Paris";
const JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "numeric", month: "short" });
const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "short", day: "numeric", month: "short" });
const JOUR_COMPLET = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, year: "numeric" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const avecAnnee = (texte: string, d: Date, maintenant: Date) => (ANNEE.format(d) === ANNEE.format(maintenant) ? texte : `${texte} ${ANNEE.format(d)}`);

// « 3 nov. » (en-tête de la grille de présence), l'année en plus si ce n'est pas celle de `maintenant`
export const jourCourt = (d: Date, maintenant: Date) => avecAnnee(JOUR_MOIS.format(d), d, maintenant);
// « mar. 3 nov. »
export const jourSemaine = (d: Date, maintenant: Date) => avecAnnee(JOUR_SEMAINE.format(d), d, maintenant);
// « mardi 3 novembre » (lecteurs d'écran)
export const jourLong = (d: Date) => JOUR_COMPLET.format(d);
// « 18:30 », en mono à l'affichage (même écriture que les lives)
export const heureParis = (d: Date) => HEURE.format(d);

// Même formule que LIBELLE_ORIGINE (lib/eleves.ts), en début de cellule
export const ORIGINE_ACCES: Record<OrigineAcces, string> = {
  ACHAT: "Achat",
  MANUEL: "Donné à la main",
  IMPORT_CIRCLE: "Import Circle",
  AUTOMATISATION: "Automatisation",
};
// Origine d'une présence : dite en clair (survol, lecteurs d'écran, relevé), jamais par la seule forme de la case.
export const ORIGINE_PRESENCE: Record<SourcePresence, string> = { REJOINDRE: "a rejoint", ADMIN: "noté à la main" };

export const pluriel = (n: number, mot: string, forme = `${mot}s`) => (n > 1 ? forme : mot);

// Panneau des sections (filet seul, 18 px), comme les autres tableaux de l'admin.
export const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Statut d'un sujet de projet en un point et un mot : à valider (l'admin a la main), à revoir (le participant a la
// main), validé.
export function EtatSujet({ statut, detail }: { statut: StatutSujet | null; detail?: ReactNode }) {
  if (statut === "VALIDE")
    return (
      <Etat ton="succes" detail={detail}>
        Validé
      </Etat>
    );
  if (statut === "A_REVOIR")
    return (
      <Etat ton="neutre" detail={detail}>
        À revoir
      </Etat>
    );
  if (statut === "EN_ATTENTE")
    return (
      <Etat ton="attention" detail={detail}>
        À valider
      </Etat>
    );
  return (
    <Etat ton="creux" detail={detail}>
      Pas encore déposé
    </Etat>
  );
}

// Une section de la page : titre et phrase facultative au-dessus (rien quand le titre suffit), action éventuelle à droite (un lien sans marge, aligné sur le
// texte, ou un bouton), puis la carte (cadre de 18 px), comme les réglages. `compteur` : pastille à côté du titre
// (thèmes à traiter). La section prend la largeur de la page (page fiche).
export function Section({
  id,
  titre,
  titreCache = false,
  description,
  action,
  compteur,
  children,
}: {
  id: string;
  titre: string;
  // Titre dit aux lecteurs d'écran seulement : l'onglet du volet le porte déjà (2026-12-11)
  titreCache?: boolean;
  description?: ReactNode;
  action?: ReactNode;
  compteur?: ReactNode;
  children: ReactNode;
}) {
  const entete = !titreCache || description || action || compteur;
  return (
    <section aria-labelledby={id} className="grid scroll-mt-4 gap-2.5">
      {entete ? (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="grid min-w-0 gap-0.5">
            <div className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1", titreCache && !compteur && "contents")}>
              <h2 id={id} className={cn("titre-section", titreCache && "sr-only")}>
                {titre}
              </h2>
              {compteur}
            </div>
            {description ? <div className="texte-meta max-w-texte text-pretty text-ink-3">{description}</div> : null}
          </div>
          {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      ) : (
        <h2 id={id} className="sr-only">
          {titre}
        </h2>
      )}
      <div className={cn(CADRE, "@container")}>{children}</div>
    </section>
  );
}

// Une partie d'une carte (Contenu) : intitulé et compte, action à droite, puis les lignes.
export function Partie({ titre, compte, action, children }: { titre: string; compte?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid border-b border-line last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-2">
        <h3 className="text-[0.9375rem] font-semibold">
          {/* L'espace finit le même nœud de texte que le mot : seule, Chrome l'ignore et le nom accessible colle le compte
              au mot (« Lives0 ») */}
          {compte !== undefined ? `${titre} ` : titre}
          {compte !== undefined ? <span className="donnee ml-1 text-xs text-ink-3">{formaterNombre(compte)}</span> : null}
        </h3>
        {action}
      </div>
      {children}
    </div>
  );
}
