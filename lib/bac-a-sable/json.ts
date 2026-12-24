// Outils JSON du bac à sable, côté navigateur : lecture des données saisies par l'élève, mise en forme, comparaison
// avec le résultat attendu.
import { INSECABLE } from "@/lib/typographie";

export type Item = { json: Record<string, unknown> };

// Échec : une phrase en français (`message`, à passer par typographie()) et, à part, le message brut du navigateur.
export type LectureJson = { ok: true; valeur: unknown } | { ok: false; message: string; detail?: string };

// JSON saisi par l'élève. Le message dit où chercher, avec l'indice des guillemets typographiques si besoin.
export function lireJson(texte: string): LectureJson {
  if (!texte.trim()) return { ok: false, message: "Le champ est vide. Écrivez un objet { … } ou une liste [ … ]." };
  try {
    return { ok: true, valeur: JSON.parse(texte) };
  } catch (e) {
    if (/[“”‘’«»]/.test(texte.replace(/"(?:[^"\\]|\\.)*"/g, ""))) {
      return { ok: false, message: "JSON invalide : les guillemets doivent être droits (\"), pas “ ” ni « »." };
    }
    return { ok: false, message: "JSON invalide.", detail: e instanceof Error ? e.message : String(e) };
  }
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// Données d'entrée → items n8n : un objet est un item, une liste d'objets en fait plusieurs.
export function versItems(valeur: unknown): { ok: true; items: Item[] } | { ok: false; message: string } {
  if (estObjet(valeur)) return { ok: true, items: [{ json: valeur }] };
  if (Array.isArray(valeur)) {
    const intrus = valeur.findIndex((v) => !estObjet(v));
    if (intrus >= 0) return { ok: false, message: `L’item n°${INSECABLE}${intrus + 1} n’est pas un objet { … } : chaque item en est un.` };
    return { ok: true, items: valeur.map((json: Record<string, unknown>) => ({ json })) };
  }
  return { ok: false, message: "Les données doivent être un objet { … } ou une liste d’objets [ { … } ]." };
}

export function formaterJson(valeur: unknown) {
  return JSON.stringify(valeur, null, 2) ?? String(valeur);
}

// Égalité profonde de deux valeurs JSON (l'ordre des clés d'un objet ne compte pas).
export function egalProfond(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => egalProfond(v, b[i]));
  }
  if (estObjet(a) && estObjet(b)) {
    const cles = Object.keys(a);
    return cles.length === Object.keys(b).length && cles.every((c) => Object.hasOwn(b, c) && egalProfond(a[c], b[c]));
  }
  return false;
}

// La réponse contient-elle l'attendu ? Un objet attendu ne liste que les clés qui comptent ; une liste doit avoir la
// même longueur, chaque élément comparé de la même façon (réponses d'API, souvent très longues).
export function contient(reel: unknown, attendu: unknown): boolean {
  if (Array.isArray(attendu)) {
    return Array.isArray(reel) && reel.length === attendu.length && attendu.every((v, i) => contient(reel[i], v));
  }
  if (estObjet(attendu)) {
    return estObjet(reel) && Object.keys(attendu).every((c) => Object.hasOwn(reel, c) && contient(reel[c], attendu[c]));
  }
  return egalProfond(reel, attendu);
}

const OCTETS = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// « 840 o », « 3,2 Ko », « 1,4 Mo ».
export function tailleLisible(octets: number) {
  if (octets < 1000) return `${octets}${INSECABLE}o`;
  if (octets < 1_000_000) return `${OCTETS.format(octets / 1000)}${INSECABLE}Ko`;
  return `${OCTETS.format(octets / 1_000_000)}${INSECABLE}Mo`;
}
