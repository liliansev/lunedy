import type { OrigineAcces } from "@/generated/prisma/enums";
import { Etat } from "@/components/etat";
import { FINE, premierDuMois } from "@/lib/typographie";
import { finDesInscriptions, libellePlacesRestantes } from "@/lib/validations/offres";
import type { EtatVentes } from "@/lib/ventes";

// Écritures communes à la liste des offres et à la page d'une offre (administration). Dates à l'heure de Paris quel
// que soit le fuseau du serveur (finDesInscriptions).

const FUSEAU = "Europe/Paris";
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "numeric" });
const JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "numeric", month: "short" });
const JOUR_MOIS_ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "numeric", month: "short", year: "numeric" });
const MOIS_ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, month: "numeric", year: "numeric" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, year: "numeric" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "short", day: "numeric", month: "short" });

// « 14 nov. 2026 »
export const jourParis = (d: Date) => premierDuMois(JOUR_MOIS_ANNEE.format(d));
// « 18:30 », en mono à l'affichage (même écriture que les lives)
export const heureParis = (d: Date) => HEURE.format(d);
// « sam. 14 nov. », l'année en plus si ce n’est pas celle de `maintenant` (« sam. 9 janv. 2027 »)
export const jourSemaineParis = (d: Date, maintenant = new Date()) =>
  ANNEE.format(d) === ANNEE.format(maintenant) ? JOUR_SEMAINE.format(d) : `${JOUR_SEMAINE.format(d)} ${ANNEE.format(d)}`;

// Dates du programme en une ligne : « Du 3 au 14 nov. 2026 », « Du 28 oct. au 3 nov. 2026 », « À partir du 3 nov. 2026 »,
// « Jusqu’au 14 nov. 2026 » ; null sans aucune date.
export function periodeProgramme(debut: Date | null, fin: Date | null) {
  if (debut && fin) {
    const memeAnnee = ANNEE.format(debut) === ANNEE.format(fin);
    if (memeAnnee && JOUR_MOIS_ANNEE.format(debut) === JOUR_MOIS_ANNEE.format(fin)) return `Le ${jourParis(fin)}`;
    const depart = !memeAnnee
      ? jourParis(debut)
      : MOIS_ANNEE.format(debut) === MOIS_ANNEE.format(fin)
        ? premierDuMois(JOUR.format(debut))
        : premierDuMois(JOUR_MOIS.format(debut));
    return `Du ${depart} au ${jourParis(fin)}`;
  }
  if (debut) return `À partir du ${jourParis(debut)}`;
  if (fin) return `Jusqu’au ${jourParis(fin)}`;
  return null;
}

// État des inscriptions d'une offre (lib/ventes.ts) en un point et un mot : ouvertes, ouvertes jusqu'à une date,
// complet (inscrits / places), terminées. Les places restantes en détail quand l'offre en limite le nombre, sauf
// `sansPlaces` (en-tête de l'offre, où « 2 inscrits sur 5 places » les dit déjà).
export function EtatInscriptions({ ventes, sansPlaces = false, className }: { ventes: EtatVentes; sansPlaces?: boolean; className?: string }) {
  if (ventes.raison === "terminees") {
    return (
      <Etat ton="neutre" detail={ventes.fin ? `depuis le ${finDesInscriptions(ventes.fin)}` : undefined} className={className}>
        Terminées
      </Etat>
    );
  }
  if (ventes.raison === "complet") {
    return (
      <Etat ton="attention" className={className}>
        Complet <span className="donnee">{inscritsSurPlaces(ventes)}</span>
      </Etat>
    );
  }
  const restantes = ventes.placesRestantes === null || sansPlaces ? undefined : libellePlacesRestantes(ventes.placesRestantes);
  return (
    <Etat ton="succes" detail={restantes} className={className}>
      {ventes.fin ? `Jusqu’au ${finDesInscriptions(ventes.fin)}` : "Ouvertes"}
    </Etat>
  );
}

// Inscrits sur places : « 3 / 5 », ou « 3 » sans limite. En mono.
export function inscritsSurPlaces(ventes: EtatVentes) {
  return ventes.placesMax === null ? String(ventes.inscrits) : `${ventes.inscrits}${FINE}/${FINE}${ventes.placesMax}`;
}

// Vitrine d'une offre : brouillon (les élèves ne la voient pas) ou publiée (dans le catalogue).
export function EtatVitrine({ publiee }: { publiee: boolean }) {
  return publiee ? <Etat ton="succes">Publiée</Etat> : <Etat ton="neutre">Brouillon</Etat>;
}

// Origine d'une place
export const ORIGINE: Record<OrigineAcces, string> = {
  ACHAT: "Achat",
  MANUEL: "Donné à la main",
  IMPORT_CIRCLE: "Import Circle",
  AUTOMATISATION: "Automatisation",
};
