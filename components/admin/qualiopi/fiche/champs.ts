import type { FicheFormation } from "@/lib/validations/qualiopi";

// Rubriques de la fiche qu'attend l'indicateur 1 (information du public), partagées par le formulaire de la fiche et le
// tableau Qualiopi (lib/qualiopi/couverture.ts)
export const CHAMPS_FICHE: { cle: keyof FicheFormation; libelle: string }[] = [
  { cle: "objectifs", libelle: "objectifs" },
  { cle: "prerequis", libelle: "prérequis" },
  { cle: "publicVise", libelle: "public visé" },
  { cle: "dureeHeures", libelle: "durée" },
  { cle: "modalite", libelle: "modalité" },
  { cle: "delaiAcces", libelle: "délai d’accès" },
  { cle: "tarif", libelle: "tarif" },
  { cle: "methodes", libelle: "méthodes" },
  { cle: "modalitesEvaluation", libelle: "modalités d’évaluation" },
  { cle: "accessibilite", libelle: "accessibilité" },
];

export function champsManquantsFiche(fiche: Partial<Record<keyof FicheFormation, unknown>>, parmi?: (keyof FicheFormation)[]): string[] {
  return CHAMPS_FICHE.filter(({ cle }) => {
    if (parmi && !parmi.includes(cle)) return false;
    const v = fiche[cle];
    return v === null || v === undefined || (typeof v === "string" && !v.trim());
  }).map((c) => c.libelle);
}
