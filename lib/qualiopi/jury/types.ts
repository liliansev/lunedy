// Types partagés par les lots des épreuves de certification avec jury (administration, espace jury, espace stagiaire,
// documents). Sans dépendance : importable partout.

export type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Qui demande un document ou une vue d'un passage (lib/qualiopi/jury/acces.ts, rolePourDocument)
export type RoleDocument = "admin" | "jure" | "candidat";

// Résultat dénormalisé sur le passage au gel (première signature d'un juré)
export type ResultatGele = {
  figeLe: Date;
  scoreTotal: number;
  scoreMax: number;
  competencesValidees: number;
  competencesTotal: number;
  decision: "VALIDE" | "NON_VALIDE";
};

// Un juré d'un passage et sa signature, s'il a signé (jamais le tracé, l'IP ni le navigateur hors des documents)
export type JureLu = { userId: string; nom: string; signeLe: Date | null; empreinte: string | null };
