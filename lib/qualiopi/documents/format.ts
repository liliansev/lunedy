import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { partiesParis } from "@/lib/heure-paris";
import { slugifier } from "@/lib/validations/formation";

// Mise en forme des documents Qualiopi (PDF et CSV) : dates et heures de Paris, durées, nombres à la française.

// Les polices embarquées (Inter, sous-ensembles latin de @fontsource) n'ont ni l'espace fine insécable (U+202F) ni le
// trait d'union insécable (U+2011) : dans un PDF, l'espace insécable ordinaire (U+00A0) et le trait d'union les remplacent.
// Une espace ordinaire avant « : ; ! ? % » ou après « devient insécable (la ponctuation ne part jamais seule à la ligne).
export function textePdf(texte: string) {
  return texte
    .replace(/ /g, " ")
    .replace(/‑/g, "-")
    .replace(/ ([:;!?%»])/g, " $1")
    .replace(/« /g, "« ");
}

const NBSP = " ";

// Jour de Paris d'un instant, en date UTC à midi (mise en forme par date-fns sans glisser d'un jour).
const midiParis = (d: Date) => new Date(`${partiesParis(d).jour}T12:00:00Z`);

// « 1er décembre 2026 », « 14 novembre 2026 »
export function jourLong(d: Date) {
  const m = midiParis(d);
  const jour = m.getUTCDate() === 1 ? "1er" : String(m.getUTCDate());
  return `${jour}${NBSP}${format(m, "MMMM", { locale: fr })}${NBSP}${m.getUTCFullYear()}`;
}

// « 14/11/2026 »
export function jourCourt(d: Date) {
  const { jour } = partiesParis(d);
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;
}

// Jour stocké en @db.Date (minuit UTC = le jour de Paris lui-même)
export function jourCourtDate(d: Date) {
  const iso = d.toISOString().slice(0, 10);
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

// « lundi 14 novembre 2026 » pour un jour stocké en @db.Date
export function jourSemaineDate(d: Date) {
  const m = new Date(`${d.toISOString().slice(0, 10)}T12:00:00Z`);
  const jour = m.getUTCDate() === 1 ? "1er" : String(m.getUTCDate());
  return `${format(m, "EEEE", { locale: fr })} ${jour}${NBSP}${format(m, "MMMM", { locale: fr })}${NBSP}${m.getUTCFullYear()}`;
}

// « 18 h 30 »
export function heure(d: Date) {
  const { heure: h } = partiesParis(d);
  return `${Number(h.slice(0, 2))}${NBSP}h${NBSP}${h.slice(3, 5)}`;
}

// « 2 h 05 », « 45 min », « 0 min »
export function duree(secondes: number) {
  const minutes = Math.round(Math.max(0, secondes) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}${NBSP}min`;
  return `${h}${NBSP}h${NBSP}${String(m).padStart(2, "0")}`;
}

// Durée en h:mm:ss, qu'un tableur additionne
export function dureeTableur(secondes: number) {
  const s = Math.max(0, Math.round(secondes));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

// « 12,25 » (heures au quart d'heure), « 1 240 »
export function nombre(n: number) {
  return NOMBRE.format(n).replace(/ /g, NBSP);
}

// « 12,25 heures », « 1 heure », « 0 heure »
export function heures(n: number) {
  return `${nombre(n)}${NBSP}${n >= 2 ? "heures" : "heure"}`;
}

// « 87,5 % »
export function pourcent(n: number) {
  return `${nombre(n)}${NBSP}%`;
}

// Nom de fichier ASCII : « certificat-realisation-jeanne-martin-2026-11-14.pdf »
export function nomFichier(...parties: string[]) {
  return parties
    .map((p) =>
      slugifier(
        p
          .replace(/[łŁ]/g, (c) => (c === "ł" ? "l" : "L"))
          .replace(/[øØ]/g, "o")
          .replace(/ß/g, "ss"),
      )
        .slice(0, 60)
        .replace(/-+$/g, ""),
    )
    .filter(Boolean)
    .join("-");
}

export function aujourdhuiIso(maintenant = new Date()) {
  return partiesParis(maintenant).jour;
}

// Jour de Paris d'un instant, en date @db.Date (minuit UTC), pour comparer avec TempsLecon.jour
export function jourDate(d: Date) {
  return new Date(`${partiesParis(d).jour}T00:00:00Z`);
}

// Markdown simple (objectifs d'une fiche) en blocs lisibles dans un PDF : paragraphes et puces, sans balises.
export type BlocTexte = { puce: boolean; texte: string };
export function blocsMarkdown(md: string | null | undefined): BlocTexte[] {
  if (!md) return [];
  const blocs: BlocTexte[] = [];
  let paragraphe: string[] = [];
  const fermer = () => {
    if (paragraphe.length) blocs.push({ puce: false, texte: paragraphe.join(" ") });
    paragraphe = [];
  };
  const nettoyer = (t: string) =>
    t
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/(\*\*|__|`)/g, "")
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:!?])/g, "$1$2")
      .trim();
  for (const ligne of md.split(/\r?\n/)) {
    const l = ligne.trim();
    if (!l) {
      fermer();
      continue;
    }
    const puce = l.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (puce) {
      fermer();
      blocs.push({ puce: true, texte: nettoyer(puce[1]) });
      continue;
    }
    paragraphe.push(nettoyer(l.replace(/^#+\s*/, "")));
  }
  fermer();
  return blocs.filter((b) => b.texte);
}

const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

// « 1 450,00 € » (centimes)
export function euros(centimes: number) {
  return EUROS.format(centimes / 100).replace(/[  ]/g, NBSP);
}

// « mardi 5 janvier 2027, 09:00 à 12:30 », heure de Paris
export function plageJour(debut: Date, fin: Date) {
  return `${format(midiParis(debut), "EEEE", { locale: fr })} ${jourLong(debut)}, ${partiesParis(debut).heure} à ${partiesParis(fin).heure}`;
}
