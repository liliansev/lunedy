import type { Prisma } from "@/generated/prisma/client";
import { ECHELLE_JURY, seuilParDefaut } from "@/lib/qualiopi/jury/calcul";
import { autoEvaluationSchema, type AutoEvaluation, type InstantaneGrille, instantaneGrilleSchema, type TYPES_CERTIFICATION } from "@/lib/validations/jury";

// Instantané de la grille d'une épreuve : copie figée de la grille vivante (titre, certification, bloc, certificateur,
// compétences et critères, seuils résolus, échelle), posée sur l'épreuve à la première note d'un de ses passages
// (lib/qualiopi/jury/instantane-ecriture.ts). Tous les candidats d'une épreuve sont notés sur la même copie, que la
// grille change ensuite ou non. Pur, sans `server-only` : le seed et l'espace jury (grille pas encore figée, convertie en
// mémoire) l'importent aussi.

type TypeCertification = (typeof TYPES_CERTIFICATION)[number];

// Ce que la copie lit de la grille vivante. `position` facultative : sans elle, l'ordre reçu est gardé.
export type GrilleSource = {
  id: string;
  version: number;
  titre: string;
  description: string | null;
  certificationType: TypeCertification;
  certificationCode: string | null;
  certificationIntitule: string;
  blocCode: string | null;
  blocIntitule: string | null;
  certificateurNom: string | null;
  certificateurSiret: string | null;
  mentionPied: string | null;
  competences: readonly {
    id: string;
    position?: number;
    code: string;
    intitule: string;
    seuil: number | null;
    criteres: readonly { id: string; position?: number; texte: string }[];
  }[];
};

// Sélection Prisma qui rend exactement une GrilleSource, compétences et critères dans l'ordre
export const SELECTION_GRILLE_SOURCE = {
  id: true,
  version: true,
  titre: true,
  description: true,
  certificationType: true,
  certificationCode: true,
  certificationIntitule: true,
  blocCode: true,
  blocIntitule: true,
  certificateurNom: true,
  certificateurSiret: true,
  mentionPied: true,
  competences: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      position: true,
      code: true,
      intitule: true,
      seuil: true,
      criteres: { orderBy: { position: "asc" }, select: { id: true, position: true, texte: true } },
    },
  },
} as const satisfies Prisma.GrilleEvaluationSelect;

// Tri stable : les éléments sans position gardent l'ordre reçu
const parPosition = <T extends { position?: number }>(liste: readonly T[]) => [...liste].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

export function instantaneDepuisGrille(g: GrilleSource, figeLe: Date = new Date()): InstantaneGrille {
  return {
    v: 1,
    grilleId: g.id,
    grilleVersion: g.version,
    titre: g.titre,
    description: g.description,
    certification: { type: g.certificationType, code: g.certificationCode, intitule: g.certificationIntitule },
    bloc: { code: g.blocCode, intitule: g.blocIntitule },
    certificateur: { nom: g.certificateurNom, siret: g.certificateurSiret, mentionPied: g.mentionPied },
    echelle: ECHELLE_JURY.map(({ valeur, libelle }) => ({ valeur, libelle })),
    competences: parPosition(g.competences).map((c) => ({
      id: c.id,
      code: c.code,
      intitule: c.intitule,
      seuil: c.seuil ?? seuilParDefaut(c.criteres.length),
      criteres: parPosition(c.criteres).map((cr) => ({ id: cr.id, texte: cr.texte })),
    })),
    figeLe: figeLe.toISOString(),
  };
}

// Relit l'instantané stocké (JSON). Vide : null. Illisible : null et une erreur au journal (l'appelant décide ; jamais
// une grille inventée à la place).
export function lireInstantane(json: unknown): InstantaneGrille | null {
  if (json == null) return null;
  const lu = instantaneGrilleSchema.safeParse(json);
  if (lu.success) return lu.data;
  console.error("[jury] instantané de grille illisible", lu.error.issues.slice(0, 3));
  return null;
}

// Relit l'auto-évaluation du candidat (JSON). Vide ou illisible : aucune note (elle est facultative et indicative).
export function lireAutoEvaluation(json: unknown): AutoEvaluation {
  if (json == null) return {};
  const lu = autoEvaluationSchema.safeParse(json);
  if (lu.success) return lu.data;
  console.error("[jury] auto-évaluation illisible", lu.error.issues.slice(0, 3));
  return {};
}

// « RNCP12345 », « RS5678 », le code tel quel pour une autre certification ; null sans code
export function codeCertification(c: { type: TypeCertification; code: string | null }): string | null {
  if (!c.code) return null;
  return c.type === "AUTRE" ? c.code : `${c.type}${c.code}`;
}

// « Formateur interne (RNCP12345) », ou l'intitulé seul sans code
export function libelleCertification(c: { type: TypeCertification; code: string | null; intitule: string }): string {
  const code = codeCertification(c);
  return code ? `${c.intitule} (${code})` : c.intitule;
}
