import { dateParis, partiesParis } from "@/lib/heure-paris";

// Échéances des entretiens de parcours professionnel d'un salarié (article L6315-1 du code du travail, réécrit par la
// loi n° 2025-989 du 24 octobre 2025, JO du 25 octobre 2025) :
// - un entretien dans la première année qui suit l'embauche, puis tous les 4 ans (un accord collectif peut fixer moins,
//   jamais plus) ;
// - un entretien d'état des lieux tous les 8 ans, qui vaut aussi entretien de parcours (il remet le compte de 4 ans à zéro).
// Le compte part du dernier entretien noté, quel que soit le régime d'alors (aucune disposition transitoire : la
// périodicité de 4 ans court depuis le dernier entretien). Calcul pur, sans base : la fiche, la liste de l'équipe et le
// tableau Qualiopi le partagent.

export type TypeAction = "ENTRETIEN_PARCOURS" | "ETAT_DES_LIEUX" | "FORMATION" | "PRATIQUES" | "AUTRE";
export type Statut = "SALARIE" | "DIRIGEANT" | "EXTERIEUR";

export type Echeance = { le: Date; etat: "en-retard" | "bientot" | "a-venir" };

// Une échéance à moins de 90 jours s'annonce « à prévoir »
const PREVENANCE = 90 * 86_400_000;
export const DOUZE_MOIS = 365 * 86_400_000;

// Même jour à Paris N ans plus tard, à midi (un 29 février tombe le 28 les années non bissextiles)
export function ansPlusTard(d: Date, ans: number) {
  const [a, m, j] = partiesParis(d).jour.split("-").map(Number);
  const annee = a + ans;
  const bissextile = (annee % 4 === 0 && annee % 100 !== 0) || annee % 400 === 0;
  const jour = m === 2 && j === 29 && !bissextile ? 28 : j;
  return dateParis(`${annee}-${String(m).padStart(2, "0")}-${String(jour).padStart(2, "0")}`, "12:00");
}

// « Avant le J » : en retard le lendemain de J à Paris, pas dès midi le jour J
const echeance = (le: Date, maintenant: Date): Echeance => ({
  le,
  etat: partiesParis(maintenant).jour > partiesParis(le).jour ? "en-retard" : le.getTime() - maintenant.getTime() <= PREVENANCE ? "bientot" : "a-venir",
});

const plusRecente = (actions: { type: TypeAction; date: Date }[], types: TypeAction[]) =>
  actions.filter((a) => types.includes(a.type)).reduce<Date | null>((d, a) => (!d || a.date > d ? a.date : d), null);

export type EtatDeveloppement = {
  // Statut à dire (aucun), ou date d'embauche à dire pour un salarié
  manque: "statut" | "embauche" | null;
  // Concerné par l'indicateur 22 : salarié ou dirigeant (un intervenant extérieur relève du 21)
  concerne: boolean;
  // Une action datée de moins de 12 mois (tous types : formation, échange de pratiques, entretien…)
  actionRecente: boolean;
  derniereAction: Date | null;
  // Salarié avec sa date d'embauche seulement
  entretien: Echeance | null;
  etatDesLieux: Echeance | null;
};

export function etatDeveloppement(
  p: { statut: Statut | null; embaucheLe: Date | null },
  actions: { type: TypeAction; date: Date }[],
  maintenant = new Date(),
): EtatDeveloppement {
  const passees = actions.filter((a) => a.date.getTime() <= maintenant.getTime() + 86_400_000);
  const derniereAction = plusRecente(passees, ["ENTRETIEN_PARCOURS", "ETAT_DES_LIEUX", "FORMATION", "PRATIQUES", "AUTRE"]);
  const base = {
    concerne: p.statut === "SALARIE" || p.statut === "DIRIGEANT",
    actionRecente: derniereAction !== null && maintenant.getTime() - derniereAction.getTime() < DOUZE_MOIS,
    derniereAction,
    entretien: null,
    etatDesLieux: null,
  };
  if (!p.statut) return { ...base, manque: "statut" };
  if (p.statut !== "SALARIE") return { ...base, manque: null };
  if (!p.embaucheLe) return { ...base, manque: "embauche" };
  const dernierEntretien = plusRecente(passees, ["ENTRETIEN_PARCOURS", "ETAT_DES_LIEUX"]);
  const dernierEtat = plusRecente(passees, ["ETAT_DES_LIEUX"]);
  return {
    ...base,
    manque: null,
    entretien: echeance(dernierEntretien ? ansPlusTard(dernierEntretien, 4) : ansPlusTard(p.embaucheLe, 1), maintenant),
    etatDesLieux: echeance(ansPlusTard(dernierEtat ?? p.embaucheLe, 8), maintenant),
  };
}
