// Écritures d'une offre (catalogue, vitrine, page d'une formation) : prix, formules, dates et inscriptions. Dates à
// l'heure de Paris, comme le reste de l'espace élève. Tout ce qui se compte se pose en mono par l'appelant (donnee), sauf les montants : en Inter, chiffres tabulaires.

import { dateCourte, heure, insecable, pluriel, suite } from "@/components/eleve/format";
import type { TonEtat } from "@/components/etat";
import type { DureeIncluse, FormuleVente, OffreBoutique } from "@/lib/boutique";
import { formaterMinutes } from "@/lib/duree";
import { libelleDuree } from "@/lib/durees-offre";
import { FINE, INSECABLE, premierDuMois } from "@/lib/typographie";
import { finApresJours } from "@/lib/validations/acces";
import { formaterPrix, joursOfferts, LIBELLE_MODE, montantEcheance } from "@/lib/validations/offres";
import type { EtatVentes } from "@/lib/ventes";

const JOUR = 86_400_000;

// « 3 × 99 € » : une échéance, arrondie au centime inférieur comme le prélèvement réel (lib/validations/offres.ts).
const fois = (n: number, total: number) => `${n}${INSECABLE}×${INSECABLE}${formaterPrix(montantEcheance(total, n))}`;

// Prix d'appel d'une offre, en une ligne : « 297 € ou 3 × 99 € », « À partir de 197 € », « 3 × 99 € », « 29 € par mois ».
// Le paiement unique et le paiement en plusieurs fois (le plus petit prélèvement) d'abord ; les abonnements seulement
// s'il n'y a rien d'autre. Null sans formule.
export function prixDAppel(formules: FormuleVente[]): string | null {
  const uniques = formules.filter((f) => f.mode === "UNIQUE").toSorted((a, b) => a.prixCentimes - b.prixCentimes);
  const echeances = formules
    .filter((f) => f.mode === "ECHEANCES" && f.nbEcheances)
    .toSorted((a, b) => montantEcheance(a.prixCentimes, a.nbEcheances!) - montantEcheance(b.prixCentimes, b.nbEcheances!));
  const parties: string[] = [];
  if (uniques[0]) parties.push(`${uniques.length > 1 ? "À partir de " : ""}${formaterPrix(uniques[0].prixCentimes)}`);
  if (echeances[0]) parties.push(fois(echeances[0].nbEcheances!, echeances[0].prixCentimes));
  if (!parties.length) {
    const mois = formules.filter((f) => f.mode === "MENSUEL").toSorted((a, b) => a.prixCentimes - b.prixCentimes)[0];
    const an = formules.filter((f) => f.mode === "ANNUEL").toSorted((a, b) => a.prixCentimes - b.prixCentimes)[0];
    if (mois) parties.push(`${formaterPrix(mois.prixCentimes)} par mois`);
    if (an) parties.push(`${formaterPrix(an.prixCentimes)} par an`);
  }
  return parties.length ? parties.join(" ou ") : null;
}

// Prix d'appel lu par un lecteur d'écran : « 3 fois 99 € » plutôt que « 3 multiplié par 99 € ».
export const enMots = (texte: string) => texte.replaceAll(`${INSECABLE}×${INSECABLE}`, " fois ");

// Une formule dans le choix de la vitrine : son nom, son prix (en Inter, chiffres tabulaires) et ce qu'elle implique pour l'accès.
// `indisponible` : la raison pour laquelle elle ne se choisit pas (essai déjà pris sur cette offre), null sinon.
export type FormuleAffichee = { id: string; titre: string; prix: string; prixLu: string; detail: string; indisponible: string | null };

// Ce que les durées d'une offre changent à ses formules (OffreBoutique) : les accès à durée limitée, et si tous le sont.
export type DureesOffre = Pick<OffreBoutique, "durees" | "renouvelable">;
const SANS_DUREE: DureesOffre = { durees: [], renouvelable: false };

// « les lives pendant 4 semaines », « Gestion de projet pendant 1 an » : un accès à durée limitée, dans une phrase.
const accesDate = (d: DureeIncluse) => `${d.lives ? "les lives" : d.nom} pendant ${libelleDuree(d.jours)}`;
const enListe = (elements: string[]) => (elements.length > 1 ? `${elements.slice(0, -1).join(", ")} et ${elements.at(-1)}` : (elements[0] ?? ""));
const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

// Paiement unique : ce que dure l'accès. Tout à durée limitée, une seule durée : « Accès pendant 4 semaines, sans
// abonnement » ; plusieurs : chaque accès et sa durée ; une partie seulement : « Accès à vie, sauf les lives : 4 semaines ».
function accesEnUneFois({ durees, renouvelable }: DureesOffre) {
  if (!durees.length) return "Accès à vie, mises à jour comprises";
  if (!renouvelable) return `Accès à vie${FINE}; ${enListe(durees.map(accesDate))}`;
  const distinctes = new Set(durees.map((d) => d.jours));
  if (distinctes.size === 1) return `Accès pendant ${libelleDuree(durees[0].jours)}, sans abonnement ni renouvellement`;
  return `${majuscule(enListe(durees.map(accesDate)))}, sans abonnement`;
}

// `essaiUtilise` : l'élève a déjà eu un accès venu de l'offre (OffreBoutique.essaiUtilise) ; une formule avec essai se
// montre alors désactivée, avec la raison. `offre` : ses accès à durée limitée (un abonnement n'en tient pas compte :
// l'accès court tant qu'il est payé).
export function formuleAffichee(f: FormuleVente, essaiUtilise = false, offre: DureesOffre = SANS_DUREE): FormuleAffichee {
  const indisponible = essaiUtilise && f.essaiJours ? `Essai déjà utilisé${FINE}: il ne se prend qu’une fois par offre` : null;
  return { ...descriptionFormule(f, offre), indisponible };
}

function descriptionFormule(f: FormuleVente, offre: DureesOffre): Omit<FormuleAffichee, "indisponible"> {
  const prix = formaterPrix(f.prixCentimes);
  switch (f.mode) {
    case "UNIQUE":
      return { id: f.id, titre: LIBELLE_MODE.UNIQUE, prix, prixLu: prix, detail: accesEnUneFois(offre) };
    case "ECHEANCES": {
      const n = f.nbEcheances ?? 1;
      const echeance = montantEcheance(f.prixCentimes, n);
      // L'arrondi au centime inférieur peut laisser un total un peu plus bas que le prix : on dit ce qui sera payé.
      const total = echeance * n === f.prixCentimes ? "" : ` (${formaterPrix(echeance * n)} au total)`;
      return {
        id: f.id,
        titre: `En ${n}${INSECABLE}fois`,
        prix: fois(n, f.prixCentimes),
        prixLu: `${n} fois ${formaterPrix(echeance)}`,
        // Une offre vendue en plusieurs fois garde toujours un accès sans durée (lib/vitrines.ts) : lui seul « reste à vie ».
        detail: `${n}${INSECABLE}prélèvements mensuels${total}, le premier aujourd’hui. L’accès s’ouvre tout de suite et reste à vie une fois tout réglé${
          offre.durees.length && !offre.renouvelable ? `${FINE}; ${enListe(offre.durees.map(accesDate))}` : ""
        }.`,
      };
    }
    case "MENSUEL":
    case "ANNUEL": {
      const periode = f.mode === "MENSUEL" ? "mois" : "an";
      // Essai : l'accès s'ouvre tout de suite, la carte est demandée, le premier prélèvement suit l'essai.
      const essai = f.essaiJours ? `Rien n’est prélevé pendant l’essai, puis ${prix} par ${periode}${FINE}; l’accès s’ouvre tout de suite. ` : "";
      return {
        id: f.id,
        titre: f.essaiJours ? `${LIBELLE_MODE[f.mode]}, ${joursOfferts(f.essaiJours)}` : LIBELLE_MODE[f.mode],
        prix: `${prix}${INSECABLE}/${INSECABLE}${periode}`,
        prixLu: f.essaiJours ? `${joursOfferts(f.essaiJours)}, puis ${prix} par ${periode}` : `${prix} par ${periode}`,
        detail: `${essai}Résiliable à tout moment depuis Mon compte${f.essaiJours ? ", sans frais pendant l’essai" : ""}. L’accès court jusqu’à la fin de la période payée.`,
      };
    }
  }
}

const PARIS = "Europe/Paris";
const JOUR_SEUL = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "numeric" });
const MOIS_AN = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, month: "numeric", year: "numeric" });

// Dates annoncées du programme : « Du 3 au 14 nov. », « Du 28 oct. au 4 nov. », « Le 3 nov. », « À partir du 3 nov. »,
// « Jusqu’au 14 nov. » ; null sans date.
export function periode(debut: Date | null, fin: Date | null, maintenant = new Date()) {
  if (debut && fin) {
    const [d, f] = [dateCourte(debut, maintenant), dateCourte(fin, maintenant)];
    if (d === f) return `Le ${d}`;
    // Une date ne se coupe pas (« 9 / févr. 2027 ») : la ligne ne passe à la suivante qu'avant « au ».
    if (MOIS_AN.format(debut) === MOIS_AN.format(fin)) return `Du ${premierDuMois(JOUR_SEUL.format(debut))} au ${insecable(f)}`;
    return `Du ${insecable(d)} au${INSECABLE}${insecable(f)}`;
  }
  if (debut) return `À partir du ${dateCourte(debut, maintenant)}`;
  if (fin) return `Jusqu’au ${dateCourte(fin, maintenant)}`;
  return null;
}

// « 5 places » (aucune prise), « Plus que 2 places », « Plus qu’une place », « 12 places restantes ».
export function places(restantes: number, max: number) {
  if (restantes >= max) return pluriel(max, "place").replace(" ", INSECABLE);
  if (restantes === 1) return "Plus qu’une place";
  return restantes <= 5 ? `Plus que ${restantes}${INSECABLE}places` : `${restantes}${INSECABLE}places restantes`;
}

// État des inscriptions en un mot et un ton (point de l'Etat), avec un détail : « Complet », « Inscriptions
// terminées », « Plus que 2 places » ou « 5 places » (détail : « Inscriptions jusqu’au 12 nov. »), « Inscriptions
// jusqu’au 12 nov. ». Attention
// quand il reste 3 places ou moins, ou moins de 3 jours. Null : rien à signaler (ni date ni places).
export function etatInscriptions(ventes: EtatVentes, maintenant = new Date()): { ton: TonEtat; texte: string; detail: string | null } | null {
  if (ventes.raison === "complet") return { ton: "neutre", texte: "Complet", detail: null };
  if (ventes.raison === "terminees") return { ton: "neutre", texte: "Inscriptions terminées", detail: null };
  const proche =
    (ventes.placesRestantes !== null && ventes.placesRestantes <= 3) || (ventes.fin !== null && ventes.fin.getTime() - maintenant.getTime() < 3 * JOUR);
  const ton: TonEtat = proche ? "attention" : "succes";
  const jusqua = ventes.fin ? `jusqu’au ${dateCourte(ventes.fin, maintenant)}` : null;
  // « 5 places », puis en détail « Inscriptions jusqu'au 9 nov. » (une proposition à part, d'où la majuscule) : la date
  // est celle des inscriptions, pas celle des places.
  // Pas de « · » en tête du détail : `Etat` l'écarte déjà de 8 px (le point s'y ajoutait en double blanc).
  if (ventes.placesRestantes !== null && ventes.placesMax !== null)
    return { ton, texte: places(ventes.placesRestantes, ventes.placesMax), detail: jusqua ? `Inscriptions ${jusqua}` : null };
  if (jusqua) return { ton, texte: `Inscriptions ${jusqua}`, detail: null };
  return null;
}

// Le fil d'une offre (cartes du catalogue, en-tête de la vitrine) : ce qu'elle contient, par nature et dans l'ordre du
// parcours. Un nœud par module (une formation), par formation (un pack), par live à venir, par livrable ; chaque nature
// a sa forme (carré, rond, losange), que la légende reprend avec le total. Rien n'y est « en cours » : l'élève n'a pas
// commencé, un nœud cerné se lisait comme une case à cocher (revue du 2026-12-04).
export type NatureFil = "module" | "formation" | "live" | "livrable";
export type GroupeFil = { nature: NatureFil; total: number; libelle: string };

export function groupesFil(offre: Pick<OffreBoutique, "formations" | "lives" | "ateliers" | "accesLives">): GroupeFil[] {
  const groupes: GroupeFil[] = [];
  const [seule] = offre.formations;
  if (offre.formations.length > 1)
    groupes.push({ nature: "formation", total: offre.formations.length, libelle: pluriel(offre.formations.length, "formation") });
  else if (seule?.modules.length) groupes.push({ nature: "module", total: seule.modules.length, libelle: pluriel(seule.modules.length, "module") });
  if (offre.lives.length) groupes.push({ nature: "live", total: offre.lives.length, libelle: pluriel(offre.lives.length, "live à venir", "lives à venir") });
  else if (offre.accesLives) groupes.push({ nature: "live", total: 0, libelle: "Lives" });
  if (offre.ateliers) groupes.push({ nature: "livrable", total: offre.ateliers, libelle: pluriel(offre.ateliers, "livrable") });
  return groupes;
}

// Ce qui distingue l'offre d'un coup d'œil, sous son titre sur la carte : ses dates (une session), sinon ce que dure
// l'accès (« Accès pendant 1 mois » pour une offre renouvelable, « Accès à vie » pour une formation).
export function faitCle(offre: Pick<OffreBoutique, "debut" | "fin" | "durees" | "renouvelable" | "formations">, maintenant = new Date()) {
  const dates = periode(offre.debut, offre.fin, maintenant);
  if (dates) return dates;
  const distinctes = new Set(offre.durees.map((d) => d.jours));
  if (offre.renouvelable && distinctes.size === 1) return `Accès pendant ${libelleDuree(offre.durees[0].jours)}`;
  return offre.formations.length ? "Accès à vie" : null;
}

// Les faits de l'en-tête de la vitrine (trois au plus, un libellé et une valeur) : dates, contenu des formations, lives,
// accès, prochain live, dans cet ordre de priorité. Chacun n'est dit qu'une fois sur la page : places, date limite et
// prix sont dans la carte des formules, les livrables dans la légende du fil et le parcours.
export type FaitOffre = { libelle: string; valeur: string };

export function faitsOffre(offre: OffreBoutique, maintenant = new Date()): FaitOffre[] {
  const faits: FaitOffre[] = [];
  const dates = periode(offre.debut, offre.fin, maintenant);
  if (dates) faits.push({ libelle: "Dates", valeur: dates });
  const { formations, lives, accesLives } = offre;
  if (formations.length) {
    const lecons = formations.reduce((total, f) => total + f.totalLecons, 0);
    const duree = formaterMinutes(formations.reduce((total, f) => total + f.dureeVideo, 0));
    faits.push({
      libelle: formations.length > 1 ? pluriel(formations.length, "formation") : "Contenu",
      valeur: suite(pluriel(lecons, "leçon"), duree ? insecable(`${duree} de vidéo`) : null),
    });
  }
  if (accesLives) faits.push({ libelle: "Lives", valeur: accesLives.jours ? `Pendant ${libelleDuree(accesLives.jours)}` : "Inclus, sans limite" });
  else if (lives.length) faits.push({ libelle: "Lives", valeur: pluriel(lives.length, "à venir", "à venir") });
  if (formations.length && !offre.durees.some((d) => !d.lives)) faits.push({ libelle: "Accès", valeur: "À vie" });
  if (!formations.length && lives[0]) faits.push({ libelle: "Prochain live", valeur: `${dateCourte(lives[0].debut, maintenant)}, ${heure(lives[0].debut)}` });
  return faits.slice(0, 3);
}

// Fin de l'accès après un nouvel achat d'une offre renouvelable : la durée s'ajoute à l'accès en cours (lib/acces.ts,
// finApresJours). Seulement quand tous ses accès ont la même durée : sinon, chacun finit à sa date.
export function finApresAchat(offre: Pick<OffreBoutique, "finAcces" | "durees" | "renouvelable">) {
  if (!offre.finAcces || !offre.renouvelable) return null;
  const distinctes = new Set(offre.durees.map((d) => d.jours));
  return distinctes.size === 1 ? finApresJours(offre.finAcces, offre.durees[0].jours) : null;
}
