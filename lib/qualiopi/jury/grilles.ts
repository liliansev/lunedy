import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { analyserTableau, type NouvelleGrilleValidee } from "@/lib/qualiopi/jury/import-tableau";
import type { Bareme } from "@/lib/qualiopi/jury/calcul";
import { libelleCertification, lireBareme } from "@/lib/qualiopi/jury/instantane";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { FINE, INSECABLE } from "@/lib/typographie";
import type { GrilleValidee, TYPES_CERTIFICATION } from "@/lib/validations/jury";

// Grilles d'évaluation réutilisables (pack Qualiopi, épreuves de certification avec jury, page /admin/grilles). Une
// grille porte la certification et le bloc visés, puis ses compétences (code, intitulé, seuil facultatif) et leurs
// critères, dans l'ordre. Une épreuve en garde une copie figée dès la première note (instantané, lot B et C) : modifier
// une grille ne change jamais une épreuve déjà commencée. Les entrées arrivent validées par grilleSchema ou
// nouvelleGrilleSchema (actions de app/(admin)/admin/grilles/actions.ts, après exigerAdmin).
//
// Enregistrement : contrôle de version (`version`, même principe que lib/version-contenu.ts), puis tout l'arbre est
// réécrit dans une transaction, chaque compétence et chaque critère gardant l'identifiant reçu : celui qu'il a déjà en
// base, ou celui que l'éditeur lui a donné en le créant (libre partout ailleurs). Ainsi un deuxième enregistrement ne
// recrée rien, et six requêtes suffisent quelle que soit la taille de la grille.

type TypeCertification = (typeof TYPES_CERTIFICATION)[number];

export const GRILLE_MODIFIEE_AILLEURS = `Cette grille a été modifiée ailleurs entre-temps (un autre onglet${FINE}?)${FINE}: rechargez la page pour repartir de la version enregistrée. Copiez d’abord ce que vous voulez garder.`;
const INTROUVABLE = { ok: false as const, erreur: "Cette grille n’existe plus. Rechargez la page." };

const pluriel = (n: number, un: string, plusieurs: string) => `${n}${INSECABLE}${n > 1 ? plusieurs : un}`;

// « BC02 · Piloter un projet », le code ou l'intitulé seul, ou null
export function libelleBloc(b: { code: string | null; intitule: string | null }): string | null {
  return [b.code, b.intitule].filter(Boolean).join(" · ") || null;
}

// ---------- Lecture ----------

export type GrilleListee = {
  id: string;
  titre: string;
  certification: string;
  bloc: string | null;
  // Nombre de critères de chaque compétence, dans l'ordre (resumeCompetences)
  criteres: number[];
  epreuves: number;
  archivee: boolean;
  majLe: Date;
};

export async function listeGrilles(): Promise<GrilleListee[]> {
  const grilles = await prisma.grilleEvaluation.findMany({
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      titre: true,
      certificationType: true,
      certificationCode: true,
      certificationIntitule: true,
      blocCode: true,
      blocIntitule: true,
      archiveeLe: true,
      updatedAt: true,
      competences: { orderBy: { position: "asc" }, select: { _count: { select: { criteres: true } } } },
      _count: { select: { epreuves: true } },
    },
  });
  return grilles.map((g) => ({
    id: g.id,
    titre: g.titre,
    certification: libelleCertification({ type: g.certificationType, code: g.certificationCode, intitule: g.certificationIntitule }),
    bloc: libelleBloc({ code: g.blocCode, intitule: g.blocIntitule }),
    criteres: g.competences.map((c) => c._count.criteres),
    epreuves: g._count.epreuves,
    archivee: g.archiveeLe !== null,
    majLe: g.updatedAt,
  }));
}

export type GrilleLue = {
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
  bareme: Bareme;
  archiveeLe: Date | null;
  competences: { id: string; code: string; intitule: string; seuil: number | null; criteres: { id: string; texte: string }[] }[];
  // Épreuves qui l'utilisent, et celles qui en ont déjà une copie figée (une note posée)
  epreuves: number;
  epreuvesFigees: number;
};

export async function lireGrille(id: string): Promise<GrilleLue | null> {
  const [g, epreuvesFigees] = await Promise.all([
    prisma.grilleEvaluation.findUnique({
      where: { id },
      select: {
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
        bareme: true,
        archiveeLe: true,
        competences: {
          orderBy: { position: "asc" },
          select: { id: true, code: true, intitule: true, seuil: true, criteres: { orderBy: { position: "asc" }, select: { id: true, texte: true } } },
        },
        _count: { select: { epreuves: true } },
      },
    }),
    prisma.epreuveCertification.count({ where: { grilleId: id, instantane: { not: Prisma.DbNull } } }),
  ]);
  if (!g) return null;
  const { _count, ...grille } = g;
  return { ...grille, bareme: lireBareme(grille.bareme), epreuves: _count.epreuves, epreuvesFigees };
}

// Titre seul (nom de l'onglet)
export async function titreGrille(id: string): Promise<string | null> {
  return (await prisma.grilleEvaluation.findUnique({ where: { id }, select: { titre: true } }))?.titre ?? null;
}

// Grilles proposées pour une nouvelle épreuve (lot B) : non archivées et qui ont au moins une compétence, la plus
// récemment modifiée d'abord.
export type GrilleChoix = { id: string; titre: string; certification: string; bloc: string | null; competences: number; criteres: number };

export async function grillesChoix(): Promise<GrilleChoix[]> {
  const grilles = await prisma.grilleEvaluation.findMany({
    where: { archiveeLe: null, competences: { some: {} } },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      titre: true,
      certificationType: true,
      certificationCode: true,
      certificationIntitule: true,
      blocCode: true,
      blocIntitule: true,
      competences: { select: { _count: { select: { criteres: true } } } },
    },
  });
  return grilles.map((g) => ({
    id: g.id,
    titre: g.titre,
    certification: libelleCertification({ type: g.certificationType, code: g.certificationCode, intitule: g.certificationIntitule }),
    bloc: libelleBloc({ code: g.blocCode, intitule: g.blocIntitule }),
    competences: g.competences.length,
    criteres: g.competences.reduce((n, c) => n + c._count.criteres, 0),
  }));
}

// ---------- Écriture ----------

type Entete = Pick<
  GrilleValidee,
  | "titre"
  | "description"
  | "certificationType"
  | "certificationCode"
  | "certificationIntitule"
  | "blocCode"
  | "blocIntitule"
  | "certificateurNom"
  | "certificateurSiret"
  | "mentionPied"
  | "bareme"
>;

const colonnesEntete = (g: Partial<Entete> & Pick<Entete, "titre" | "certificationType" | "certificationIntitule">) => ({
  titre: g.titre,
  description: g.description ?? null,
  certificationType: g.certificationType,
  certificationCode: g.certificationCode ?? null,
  certificationIntitule: g.certificationIntitule,
  blocCode: g.blocCode ?? null,
  blocIntitule: g.blocIntitule ?? null,
  certificateurNom: g.certificateurNom ?? null,
  certificateurSiret: g.certificateurSiret ?? null,
  mentionPied: g.mentionPied ?? null,
  // Absent : inchangé (barème par défaut pour une grille neuve)
  bareme: g.bareme,
});

type CompetenceAEcrire = { code: string; intitule: string; seuil?: number | null; criteres: { texte: string }[] };

const creationArbre = (competences: readonly CompetenceAEcrire[]) => ({
  create: competences.map((c, i) => ({
    position: i,
    code: c.code,
    intitule: c.intitule,
    seuil: c.seuil ?? null,
    criteres: { create: c.criteres.map((cr, j) => ({ position: j, texte: cr.texte })) },
  })),
});

// Identifiant proposé par l'éditeur : lettres, chiffres, tiret et souligné, comme un cuid ou identifiantCourt()
const ID_PROPOSE = /^[A-Za-z0-9_-]{8,40}$/;
const nouvelId = () => randomUUID().replaceAll("-", "").slice(0, 25);

export type GrilleEnregistree = { id: string; version: number; competences: { id: string; criteres: string[] }[] };
export type IssueEnregistrement = Resultat<GrilleEnregistree> | { ok: false; erreur: string; conflit: true };

// Crée la grille (sans `id`) ou la remplace (avec `id` et la `version` lue par l'éditeur). Rend la nouvelle version et
// les identifiants retenus, dans l'ordre, pour que l'éditeur continue sur eux.
export async function enregistrerGrille(g: GrilleValidee): Promise<IssueEnregistrement> {
  if (!g.id) {
    const cree = await prisma.grilleEvaluation.create({
      data: { ...colonnesEntete(g), competences: creationArbre(g.competences) },
      select: {
        id: true,
        version: true,
        competences: { orderBy: { position: "asc" }, select: { id: true, criteres: { orderBy: { position: "asc" }, select: { id: true } } } },
      },
    });
    return {
      ok: true,
      donnees: { id: cree.id, version: cree.version, competences: cree.competences.map((c) => ({ id: c.id, criteres: c.criteres.map((cr) => cr.id) })) },
    };
  }
  if (g.version === undefined) return { ok: false, erreur: `Version de la grille inconnue${FINE}: rechargez la page.` };
  const grilleId = g.id;
  const version = g.version;

  try {
    return await prisma.$transaction(async (tx): Promise<IssueEnregistrement> => {
      const maj = await tx.grilleEvaluation.updateMany({ where: { id: grilleId, version }, data: { ...colonnesEntete(g), version: { increment: 1 } } });
      if (!maj.count)
        return (await tx.grilleEvaluation.count({ where: { id: grilleId } })) ? { ok: false, erreur: GRILLE_MODIFIEE_AILLEURS, conflit: true } : INTROUVABLE;

      const actuelles = await tx.competenceGrille.findMany({ where: { grilleId }, select: { id: true, criteres: { select: { id: true } } } });
      const propresCompetences = new Set(actuelles.map((c) => c.id));
      const propresCriteres = new Set(actuelles.flatMap((c) => c.criteres.map((cr) => cr.id)));
      // Identifiants nouveaux proposés par l'éditeur : retenus s'ils ne servent nulle part ailleurs
      const proposes = (ids: (string | undefined)[], propres: Set<string>) =>
        ids.filter((id): id is string => id !== undefined && !propres.has(id) && ID_PROPOSE.test(id));
      const competencesProposees = proposes(
        g.competences.map((c) => c.id),
        propresCompetences,
      );
      const criteresProposes = proposes(
        g.competences.flatMap((c) => c.criteres.map((cr) => cr.id)),
        propresCriteres,
      );
      const prisCompetences = new Set(
        competencesProposees.length
          ? (await tx.competenceGrille.findMany({ where: { id: { in: competencesProposees } }, select: { id: true } })).map((c) => c.id)
          : [],
      );
      const prisCriteres = new Set(
        criteresProposes.length ? (await tx.critereGrille.findMany({ where: { id: { in: criteresProposes } }, select: { id: true } })).map((c) => c.id) : [],
      );
      const retenus = new Set<string>();
      const retenir = (id: string | undefined, propres: Set<string>, pris: Set<string>) => {
        const libre = id && !retenus.has(id) && (propres.has(id) || (ID_PROPOSE.test(id) && !pris.has(id)));
        const choisi = libre ? id : nouvelId();
        retenus.add(choisi);
        return choisi;
      };

      const arbre = g.competences.map((c) => ({
        id: retenir(c.id, propresCompetences, prisCompetences),
        code: c.code,
        intitule: c.intitule,
        seuil: c.seuil ?? null,
        criteres: c.criteres.map((cr) => ({ id: retenir(cr.id, propresCriteres, prisCriteres), texte: cr.texte })),
      }));

      // Les critères partent avec leur compétence (cascade) ; les notes des jurés désignent les critères de la copie
      // figée de chaque épreuve, jamais ces lignes-ci.
      await tx.competenceGrille.deleteMany({ where: { grilleId } });
      await tx.competenceGrille.createMany({
        data: arbre.map((c, i) => ({ id: c.id, grilleId, position: i, code: c.code, intitule: c.intitule, seuil: c.seuil })),
      });
      await tx.critereGrille.createMany({
        data: arbre.flatMap((c) => c.criteres.map((cr, j) => ({ id: cr.id, competenceId: c.id, position: j, texte: cr.texte }))),
      });
      return {
        ok: true,
        donnees: { id: grilleId, version: version + 1, competences: arbre.map((c) => ({ id: c.id, criteres: c.criteres.map((cr) => cr.id) })) },
      };
    });
  } catch (erreur) {
    // Identifiant pris entre la vérification et l'écriture (deux éditeurs à la même milliseconde) : rien n'est écrit
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")
      return { ok: false, erreur: `L’enregistrement a croisé une autre écriture${FINE}: réessayez.` };
    throw erreur;
  }
}

// Fenêtre « Nouvelle grille » : l'en-tête, et les compétences du tableau collé s'il y en a un (sinon la grille naît sans
// compétence, à compléter dans l'éditeur ; elle n'est pas proposée aux épreuves tant qu'elle n'en a pas).
export async function creerGrille(n: NouvelleGrilleValidee): Promise<Resultat<{ id: string; competences: number }>> {
  const analyse = analyserTableau(n.tableau ?? "");
  if (analyse.erreurs.length) return { ok: false, erreur: `Tableau collé${FINE}: ${analyse.erreurs[0]}` };
  const competences = analyse.competences.map((c) => ({ code: c.code, intitule: c.intitule, criteres: c.criteres.map((texte) => ({ texte })) }));
  const cree = await prisma.grilleEvaluation.create({
    data: { ...colonnesEntete(n), competences: creationArbre(competences) },
    select: { id: true },
  });
  return { ok: true, donnees: { id: cree.id, competences: competences.length } };
}

// Copie complète (en-tête, compétences, critères, seuils), non archivée, nommée « … (copie) »
export async function dupliquerGrille(id: string): Promise<Resultat<{ id: string; titre: string }>> {
  const g = await prisma.grilleEvaluation.findUnique({
    where: { id },
    select: {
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
      bareme: true,
      competences: {
        orderBy: { position: "asc" },
        select: { code: true, intitule: true, seuil: true, criteres: { orderBy: { position: "asc" }, select: { texte: true } } },
      },
    },
  });
  if (!g) return INTROUVABLE;
  const { competences, ...entete } = g;
  const titre = `${g.titre.slice(0, 190)} (copie)`;
  const copie = await prisma.grilleEvaluation.create({
    data: { ...entete, bareme: g.bareme ?? Prisma.DbNull, titre, competences: creationArbre(competences) },
    select: { id: true },
  });
  return { ok: true, donnees: { id: copie.id, titre } };
}

// Archivée : plus proposée pour une nouvelle épreuve ; les épreuves qui l'utilisent n'en savent rien. Sans effet sur la
// version (le contenu ne change pas).
export async function archiverGrille(id: string, archivee: boolean): Promise<Resultat<{ archivee: boolean }>> {
  const { count } = await prisma.grilleEvaluation.updateMany({ where: { id }, data: { archiveeLe: archivee ? new Date() : null } });
  return count ? { ok: true, donnees: { archivee } } : INTROUVABLE;
}

const refusSuppression = (epreuves: number) =>
  `Utilisée par ${pluriel(epreuves, "épreuve", "épreuves")}${FINE}: elle ne se supprime pas. Archivez-la, elle ne sera plus proposée.`;

// Seulement une grille qu'aucune épreuve n'utilise (la base le garantit aussi : Restrict depuis les épreuves)
export async function supprimerGrille(id: string): Promise<Resultat> {
  const epreuves = await prisma.epreuveCertification.count({ where: { grilleId: id } });
  if (epreuves) return { ok: false, erreur: refusSuppression(epreuves) };
  try {
    await prisma.grilleEvaluation.delete({ where: { id } });
    return { ok: true, donnees: null };
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025") return INTROUVABLE;
    // Une épreuve créée entre le compte et la suppression
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2003")
      return { ok: false, erreur: refusSuppression(await prisma.epreuveCertification.count({ where: { grilleId: id } })) };
    throw erreur;
  }
}
