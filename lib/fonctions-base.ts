// Fonctions allumées ou coupées depuis l'administration. Une seule liste, partagée entre serveur et navigateur : la
// page /admin/reglages/fonctions en tire ses interrupteurs, lib/fonctions.ts la lit en base (`Reglages.fonctions`,
// JSON). Couper une fonction la cache partout (navigation, pages, cartes, tâches de fond) sans rien effacer : la
// rallumer rend tout tel quel. Ajouter une fonction : une entrée ici, puis `fonctionActive("<clé>")` aux endroits
// qu'elle montre. Différent de FONCTION_LAB et FONCTION_CIRCLE (lib/marque-base.ts), figées à la construction de
// l'image.

export const FONCTIONS = [
  {
    cle: "lives",
    libelle: "Lives",
    // Une ligne à 393 px (environ 45 caractères), comme toute aide sous un libellé
    aide: "Visios, rappels, agenda et rediffusions",
    // Coupée par défaut
    defaut: false,
  },
  {
    cle: "qualiopi",
    libelle: "Qualiopi",
    aide: "Sessions, émargement, questionnaires, réclamations",
    defaut: true,
  },
  {
    // Chat des élèves (Chatwoot, 2026-12-21, lib/chat.ts) : la bulle n'apparaît que si Chatwoot est aussi réglé
    // (variables CHATWOOT_*). Couper l'interrupteur la retire sans toucher aux conversations gardées dans Chatwoot.
    cle: "chat",
    libelle: "Chat d’aide",
    aide: "Bulle de discussion des élèves connectés",
    defaut: true,
  },
  {
    // Exercices façon n8n (expression, code, requête HTTP) : utiles à une formation technique seulement. Coupés, le menu
    // quitte l'éditeur et les bacs déjà écrits ne se montrent plus à l'élève (lib/bac-a-sable/retrait.ts).
    cle: "bacASable",
    libelle: "Bacs à sable",
    aide: "Exercices de code dans les leçons",
    defaut: false,
  },
] as const satisfies readonly { cle: string; libelle: string; aide: string; defaut: boolean }[];

export type CleFonction = (typeof FONCTIONS)[number]["cle"];
export type Fonctions = Record<CleFonction, boolean>;

export const CLES_FONCTIONS = FONCTIONS.map((f) => f.cle) as CleFonction[];

export const FONCTIONS_PAR_DEFAUT = Object.fromEntries(FONCTIONS.map((f) => [f.cle, f.defaut])) as Fonctions;

export const estCleFonction = (v: unknown): v is CleFonction => typeof v === "string" && (CLES_FONCTIONS as string[]).includes(v);

// Valeur de la base (JSON libre) : seules les clés connues à valeur booléenne comptent, les autres prennent leur défaut.
export function lireFonctionsJson(json: unknown): Fonctions {
  const brut = json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
  return Object.fromEntries(FONCTIONS.map((f) => [f.cle, typeof brut[f.cle] === "boolean" ? brut[f.cle] : f.defaut])) as Fonctions;
}
