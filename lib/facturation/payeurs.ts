import type { FINANCEMENTS, STATUTS_INSCRIPTION } from "@/lib/validations/qualiopi";

// Qui paie quoi pour une session (calcul pur) : une facture par entreprise, une par particulier. Ne se facturent pas
// d'ici : le CPF (facturation déclarée dans EDOF), France Travail (facture à déposer dans Chorus Pro), un abandon (part
// due à décider) et un financement « Autre » (payeur inconnu).

export type InscriptionAFacturer = {
  id: string;
  statut: (typeof STATUTS_INSCRIPTION)[number];
  financement: (typeof FINANCEMENTS)[number];
  numeroDossier: string | null;
  entreprise: string | null;
  entrepriseSiret: string | null;
  entrepriseAdresse: string | null;
  entrepriseContact: string | null;
  tarifCentimes: number | null;
  user: { id: string; name: string; email: string; adressePostale: string | null };
};

export type Adresse = { rue: string; codePostal: string; ville: string };
export type LignePayeur = { inscriptionId: string; stagiaire: string; numeroDossier: string | null; montantCentimes: number };
export type Payeur = {
  cle: string;
  nom: string;
  opco: boolean;
  email: string | null;
  adresse: Adresse | null;
  identite: { genre: "entreprise"; siret: string | null } | { genre: "particulier"; userId: string; prenom: string; nomFamille: string };
  lignes: LignePayeur[];
  totalCentimes: number;
  // Ce qui empêche le brouillon, en clair
  manques: string[];
};
export type Ailleurs = { inscriptionId: string; stagiaire: string; raison: string };

// Adresse française écrite en une ligne ou plusieurs : « 12 rue des Artisans, 69003 Lyon ». Null si elle ne se lit pas
// sûrement (pas de code postal, autre pays) : mieux vaut le dire que d'inventer.
export function lireAdresse(texte: string | null): Adresse | null {
  const m = /^([\s\S]*\S)[\s,;]+(\d{5})[ \t]+([^\n,;]+)([\s\S]*)$/.exec(texte?.trim() ?? "");
  if (!m) return null;
  const suite = m[4]!.replace(/[\s,;.]/g, "").toLowerCase();
  if (suite && suite !== "france") return null;
  const rue = m[1]!.replace(/\s*\n\s*/g, ", ").replace(/[\s,;]+$/, "");
  return { rue, codePostal: m[2]!, ville: m[3]!.trim() };
}

const lireEmail = (texte: string | null) => /[^\s<>(),;:]+@[^\s<>(),;:]+\.[a-z]{2,}/i.exec(texte ?? "")?.[0] ?? null;

const RAISONS = {
  CPF: "CPF, à déclarer dans EDOF",
  FRANCE_TRAVAIL: "France Travail, à déposer dans Chorus Pro",
  AUTRE: "Payeur à préciser dans le financement",
} as const;

export function repartirPayeurs(inscriptions: InscriptionAFacturer[]): { payeurs: Payeur[]; ailleurs: Ailleurs[] } {
  const groupes = new Map<string, InscriptionAFacturer[]>();
  const ailleurs: Ailleurs[] = [];

  for (const i of inscriptions) {
    const f = i.financement;
    const raison =
      f === "CPF" || f === "FRANCE_TRAVAIL" || f === "AUTRE"
        ? RAISONS[f]
        : i.statut === "ABANDON"
          ? "Abandon, montant à décider"
          : i.tarifCentimes === 0
            ? "Rien à facturer, tarif nul"
            : null;
    if (raison) {
      ailleurs.push({ inscriptionId: i.id, stagiaire: i.user.name, raison });
      continue;
    }
    const nom = i.entreprise?.trim().toLowerCase();
    const cle = f === "PERSONNEL" ? `eleve:${i.user.id}` : `${f}:${i.entrepriseSiret ?? nom ?? `inconnue-${i.id}`}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), i]);
  }

  const payeurs = [...groupes].map(([cle, membres]): Payeur => {
    const premier = membres[0]!;
    const manques: string[] = [];
    for (const m of membres) if (m.tarifCentimes === null) manques.push(membres.length > 1 ? `tarif de ${m.user.name}` : "tarif");
    const lignes = membres.map((m) => ({
      inscriptionId: m.id,
      stagiaire: m.user.name,
      numeroDossier: m.numeroDossier,
      montantCentimes: m.tarifCentimes ?? 0,
    }));
    const commun = { cle, lignes, totalCentimes: lignes.reduce((n, l) => n + l.montantCentimes, 0), manques };

    if (premier.financement === "PERSONNEL") {
      const [prenom = "", ...reste] = premier.user.name.trim().split(/\s+/);
      const adresse = lireAdresse(premier.user.adressePostale);
      if (!reste.length) manques.push("nom de famille");
      if (!adresse) manques.push("adresse avec code postal");
      return {
        ...commun,
        nom: premier.user.name,
        opco: false,
        email: premier.user.email,
        adresse,
        identite: { genre: "particulier", userId: premier.user.id, prenom, nomFamille: reste.join(" ") },
      };
    }

    // Les coordonnées de l'entreprise se saisissent par stagiaire : le premier qui les porte vaut pour tous
    const trouver = <T>(lire: (i: InscriptionAFacturer) => T | null) => membres.map(lire).find((v) => v !== null && v !== "") ?? null;
    const nom = trouver((m) => m.entreprise?.trim() ?? null);
    const siret = trouver((m) => m.entrepriseSiret);
    const adresse = trouver((m) => lireAdresse(m.entrepriseAdresse));
    if (!nom) manques.push("raison sociale");
    if (!siret) manques.push("SIRET");
    if (!adresse) manques.push("adresse avec code postal");
    return {
      ...commun,
      nom: nom ?? "Entreprise à préciser",
      opco: premier.financement === "OPCO",
      email: trouver((m) => lireEmail(m.entrepriseContact)),
      adresse,
      identite: { genre: "entreprise", siret },
    };
  });
  return { payeurs, ailleurs };
}
