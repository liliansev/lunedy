import { createHash } from "node:crypto";
import type { ValeurNote } from "@/lib/qualiopi/jury/calcul";
import type { InstantaneGrille } from "@/lib/validations/jury";

// Empreintes SHA-256 des grilles du jury. Sans `server-only` (le seed calcule les empreintes de ses données d'exemple),
// mais node:crypto : jamais importé par un composant client.
// - empreinteContenu : scelle ce qui a été noté au moment du gel (instantané, notes, synthèse, résultat). Elle entre dans
//   l'empreinte de chaque signature : une note retouchée après coup ne correspond plus à aucune signature.
// - empreinteSignatureJury : une signature (d'un juré ou du candidat), sur le modèle de l'émargement
//   (lib/qualiopi/emargement.ts, empreinteSignature), plus l'empreinte du contenu signé.

export type NoteScellee = { critereId: string; valeur: ValeurNote | null; observation: string | null };
export type ContenuGele = {
  passageId: string;
  instantane: InstantaneGrille;
  notes: readonly NoteScellee[];
  synthese: string | null;
  resultat: { scoreTotal: number; scoreMax: number; competencesValidees: number; competencesTotal: number; decision: "VALIDE" | "NON_VALIDE" };
};

// JSON à clés triées, à toute profondeur : deux contenus égaux ont la même empreinte, quel que soit l'ordre des clés lues
// en base (JSONB ne garde pas l'ordre d'écriture).
function jsonCanonique(valeur: unknown): string {
  if (Array.isArray(valeur)) return `[${valeur.map(jsonCanonique).join(",")}]`;
  if (valeur && typeof valeur === "object") {
    const entrees = Object.entries(valeur as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entrees.map(([k, v]) => `${JSON.stringify(k)}:${jsonCanonique(v)}`).join(",")}}`;
  }
  return JSON.stringify(valeur ?? null);
}

const sha256 = (texte: string) => createHash("sha256").update(texte).digest("hex");

// Une ligne sans note ni observation compte comme absente ; observation vide = pas d'observation ; ordre par critère
function notesNormalisees(notes: readonly NoteScellee[]) {
  return notes
    .map((n) => ({ critereId: n.critereId, valeur: n.valeur ?? null, observation: n.observation?.trim() ? n.observation.trim() : null }))
    .filter((n) => n.valeur !== null || n.observation !== null)
    .sort((a, b) => (a.critereId < b.critereId ? -1 : a.critereId > b.critereId ? 1 : 0));
}

export function empreinteContenu(c: ContenuGele): string {
  return sha256(
    jsonCanonique({
      v: 1,
      passageId: c.passageId,
      instantane: c.instantane,
      notes: notesNormalisees(c.notes),
      synthese: c.synthese?.trim() ? c.synthese.trim() : null,
      resultat: c.resultat,
    }),
  );
}

// passageId|role|userId|trace|signeLe ISO|ip|userAgent|contenuEmpreinte (vides s'ils manquent)
export function empreinteSignatureJury(d: {
  passageId: string;
  role: "jure" | "candidat";
  userId: string;
  trace: string;
  signeLe: Date;
  ip: string | null;
  userAgent: string | null;
  contenuEmpreinte: string;
}): string {
  return sha256([d.passageId, d.role, d.userId, d.trace, d.signeLe.toISOString(), d.ip ?? "", d.userAgent ?? "", d.contenuEmpreinte].join("|"));
}

// Empreinte abrégée des documents (« 3f9a2c41b7e0… »)
export const empreinteCourte = (empreinte: string) => `${empreinte.slice(0, 12)}…`;
