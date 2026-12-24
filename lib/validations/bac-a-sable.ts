import { z } from "zod";

// Bac à sable : un bloc de code ```bac-a-sable glissé dans le Markdown d'une leçon, qui contient du JSON écrit par
// l'admin. Lu au rendu de la leçon (et dans l'aperçu de l'éditeur), jamais enregistré à part.
// Union discriminée sur `type` : un type `prompt` (appel d'API payant) pourra s'ajouter sans toucher aux autres.

export const TYPES_BAC_A_SABLE = ["expression", "code", "http"] as const;
export type TypeBacASable = (typeof TYPES_BAC_A_SABLE)[number];

// Au-delà, le bloc est refusé avant même d'être lu.
export const TAILLE_MAX_BLOC = 50_000;

const objetJson = z.record(z.string(), z.json());

// Un texte long (du code) peut s'écrire en liste de lignes : plus lisible dans le JSON qu'un texte plein de \n.
function texteOuLignes(max: number) {
  return z
    .union([z.string(), z.array(z.string())], { error: "doit être un texte, ou une liste de lignes [ \"…\", \"…\" ]." })
    .transform((v) => (Array.isArray(v) ? v.join("\n") : v))
    .pipe(z.string().max(max));
}

function adresseWeb(texte: string) {
  try {
    const url = new URL(texte);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// Champs communs facultatifs : titre, consigne (Markdown simple) et résultat attendu (« Bon résultat » quand la sortie
// lui est égale).
const commun = {
  titre: z.string().trim().max(120).optional(),
  consigne: z.string().trim().max(2000).optional(),
  attendu: z.json().optional(),
};

// Expression n8n : données d'entrée (un objet, ou une liste d'objets = plusieurs items) et texte avec des {{ }}.
export const bacExpressionSchema = z.strictObject({
  type: z.literal("expression"),
  ...commun,
  donnees: z.union([objetJson, z.array(objetJson).min(1)], { error: "doit être un objet { … } ou une liste d’objets [ { … } ]." }).default({}),
  expression: texteOuLignes(2000).default(""),
});

// Nœud Code de n8n, mode « Run Once for All Items » : les items d'entrée (la partie json de chacun) et le code de départ.
export const bacCodeSchema = z.strictObject({
  type: z.literal("code"),
  ...commun,
  donnees: z
    .union([z.array(objetJson), objetJson.transform((objet) => [objet])], { error: "doit être une liste d’objets [ { … } ] (un objet seul compte pour un item)." })
    .default([]),
  code: texteOuLignes(10_000).default("return $input.all();"),
});

const valeurParametre = z.union([z.string(), z.number(), z.boolean()], { error: "doit être un texte ou un nombre." }).transform(String);

// Mini HTTP Request : méthode, adresse, paramètres de requête (nom → valeur) et corps JSON pour un POST.
export const bacHttpSchema = z.strictObject({
  type: z.literal("http"),
  ...commun,
  methode: z
    .string()
    .transform((m) => m.trim().toUpperCase())
    .pipe(z.enum(["GET", "POST"], { error: "doit valoir « GET » ou « POST »." }))
    .default("GET"),
  url: z.string().trim().max(2000).refine(adresseWeb, "doit être une adresse complète qui commence par https://."),
  parametres: z.record(z.string().trim().min(1).max(100), valeurParametre).default({}),
  corps: z.json().optional(),
});

export const bacASableSchema = z.discriminatedUnion("type", [bacExpressionSchema, bacCodeSchema, bacHttpSchema]);

export type ConfigBacASable = z.output<typeof bacASableSchema>;
export type ConfigExpression = z.output<typeof bacExpressionSchema>;
export type ConfigCode = z.output<typeof bacCodeSchema>;
export type ConfigHttp = z.output<typeof bacHttpSchema>;

// Échec : une raison en français et, à part, le message brut de JSON.parse s'il y en a un.
export type LectureBacASable = { ok: true; config: ConfigBacASable } | { ok: false; raison: string; detail?: string };

const NOMS_TYPES: Record<string, string> = {
  string: "un texte",
  number: "un nombre",
  boolean: "vrai ou faux (true, false)",
  object: "un objet { … }",
  record: "un objet { … }",
  array: "une liste [ … ]",
};

const CLES: Record<TypeBacASable, string[]> = {
  expression: Object.keys(bacExpressionSchema.shape),
  code: Object.keys(bacCodeSchema.shape),
  http: Object.keys(bacHttpSchema.shape),
};

function guillemets(texte: string) {
  return `« ${texte} »`;
}

function chemin(path: PropertyKey[]) {
  if (!path.length) return "Le bloc";
  return path.map((p) => (typeof p === "number" ? `n°\u00a0${p + 1}` : guillemets(String(p)))).join(" › ");
}

function valeurA(brut: unknown, path: PropertyKey[]) {
  let v = brut;
  for (const p of path) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<PropertyKey, unknown>)[p];
  }
  return v;
}

// Une erreur Zod en une phrase française, pour l'encadré « Ce bac à sable est mal réglé ».
function raisonLisible(issue: z.core.$ZodIssue, brut: unknown, type: TypeBacASable) {
  const ou = chemin(issue.path);
  switch (issue.code) {
    case "unrecognized_keys":
      return `Clé inconnue : ${issue.keys.map(guillemets).join(", ")}. Clés possibles : ${CLES[type].map(guillemets).join(", ")}.`;
    case "invalid_type":
      if (valeurA(brut, issue.path) === undefined) return `${ou} manque.`;
      return `${ou} doit être ${NOMS_TYPES[issue.expected] ?? issue.expected}.`;
    case "too_big":
      return `${ou} est trop long (${issue.maximum} ${issue.origin === "array" ? "éléments" : "caractères"} au plus).`;
    case "too_small":
      return issue.origin === "array" ? `${ou} ne doit pas être une liste vide.` : `${ou} est vide.`;
    default:
      // Messages écrits ici (unions, adresse, méthode) : ils complètent le chemin.
      return issue.message.startsWith("Invalid") ? `${ou} n’a pas la bonne forme.` : `${ou} ${issue.message}`;
  }
}

// Lit le texte d'un bloc ```bac-a-sable : JSON puis schéma. Jamais d'exception : une raison lisible en cas d'échec.
export function lireBacASable(source: string): LectureBacASable {
  if (source.length > TAILLE_MAX_BLOC) return { ok: false, raison: `Le bloc est trop long (${TAILLE_MAX_BLOC} caractères au plus).` };
  let brut: unknown;
  try {
    brut = JSON.parse(source);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Le Mac remplace volontiers les guillemets droits par des guillemets typographiques.
    const typographiques = /[“”«»]/.test(source.replace(/"(?:[^"\\]|\\.)*"/g, ""));
    return typographiques
      ? { ok: false, raison: "JSON illisible : les guillemets autour des noms et des textes doivent être droits (\"), pas « » ni “ ”." }
      : { ok: false, raison: "JSON illisible : vérifiez les virgules, les accolades et les guillemets.", detail: message };
  }
  if (brut === null || typeof brut !== "object" || Array.isArray(brut)) return { ok: false, raison: "Le bloc doit contenir un objet JSON { … }." };
  const type = (brut as { type?: unknown }).type;
  if (!TYPES_BAC_A_SABLE.includes(type as TypeBacASable)) {
    const noms = TYPES_BAC_A_SABLE.map(guillemets);
    const attendus = `${noms.slice(0, -1).join(", ")} ou ${noms.at(-1)}`;
    return { ok: false, raison: type === undefined ? `${guillemets("type")} manque : ${attendus}.` : `${guillemets("type")} doit valoir ${attendus}.` };
  }
  const lecture = bacASableSchema.safeParse(brut);
  if (lecture.success) return { ok: true, config: lecture.data };
  return {
    ok: false,
    raison: lecture.error.issues
      .slice(0, 3)
      .map((issue) => raisonLisible(issue, brut, type as TypeBacASable))
      .join(" "),
  };
}
