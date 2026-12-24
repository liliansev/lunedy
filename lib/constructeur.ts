import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import type { TypeLecon } from "@/generated/prisma/enums";
import { estimerLecture, estimerQuiz, formaterDuree, formaterMinutes } from "@/lib/duree";
import { dureeDuTexte } from "@/lib/formation";
import { FINE, formaterNombre, pourcentage } from "@/lib/typographie";
import { donneesChecklistSchema } from "@/lib/validations/checklist";
import { slugifier } from "@/lib/validations/formation";
import { competencesDe } from "@/lib/validations/jalon";
import { donneesQuizSchema, SEUIL_QUIZ } from "@/lib/validations/quiz";
import { donneesAtelierSchema } from "@/lib/validations/atelier";

// Traces d'élèves qui interdisent de supprimer une leçon : la cascade les effacerait.
export const SANS_TRACE_ELEVE = {
  progressions: { none: {} },
  commentaires: { none: {} },
  notes: { none: {} },
  tentatives: { none: {} },
  depots: { none: {} },
  rediffusionDe: { none: {} },
} satisfies Prisma.LeconWhereInput;

// Une leçon vidéo a sa vidéo : sur Vimeo (vimeoId, la règle depuis le 2026-11-28) ou, pour les plus anciennes, sa
// copie HLS sur R2 (videoCle).
export function aUneVideo(lecon: { videoCle: string | null; vimeoId: string | null }) {
  return Boolean(lecon.vimeoId || lecon.videoCle);
}

// Ce qui manque à une leçon pour être publiée, ou null : une vidéo préparée, des questions, des étapes.
// Le jalon n'en a pas : un jalon sans compétences reste publiable.
export function contenuManquant(lecon: { type: TypeLecon; videoCle: string | null; vimeoId: string | null; donnees: unknown }) {
  if (lecon.type === "VIDEO" && !aUneVideo(lecon)) return `Cette leçon vidéo n’a pas encore de vidéo${FINE}: collez son lien Vimeo avant de la publier.`;
  if (lecon.type === "QUIZ" && !donneesQuizSchema.safeParse(lecon.donnees).success)
    return `Ce quiz n’a pas encore de questions complètes${FINE}: écrivez-les avant de le publier.`;
  if (lecon.type === "CHECKLIST" && !donneesChecklistSchema.safeParse(lecon.donnees).success)
    return `Cette check-list n’a pas encore d’étapes${FINE}: écrivez-les avant de la publier.`;
  if (lecon.type === "ATELIER" && !donneesAtelierSchema.safeParse(lecon.donnees).success)
    return `Cet atelier n’a pas encore de consigne${FINE}: écrivez l’objectif et les étapes avant de le publier.`;
  return null;
}

// Le même manque en quelques mots, sous le titre de la leçon dans le constructeur.
export function contenuManquantCourt(lecon: { type: TypeLecon; videoCle: string | null; vimeoId: string | null; donnees: unknown }) {
  if (!contenuManquant(lecon)) return null;
  return lecon.type === "VIDEO"
    ? "Lien Vimeo à ajouter"
    : lecon.type === "QUIZ"
      ? "Questions à écrire"
      : lecon.type === "ATELIER"
        ? "Consigne à écrire"
        : "Étapes à écrire";
}

// Ce que la ligne d'une leçon prête dit de son contenu dans le constructeur (maquette s14, colonne d'état), et sa
// durée en mono, une seule règle pour tous les types : celle de la vidéo, ou estimée (lecture à 200 mots par minute, une
// minute par question), ou la durée chiffrée de la consigne d'un atelier ; rien pour un type sans durée (check-list,
// jalon) ni pour un atelier dont la durée n'est pas chiffrée. Toujours écrite « 45 min », « 1 h 05 ».
export function detailLecon(lecon: { type: TypeLecon; dureeSecondes: number | null; contenuMd: string | null; donnees: unknown }) {
  const s = (n: number, mot: string) => `${formaterNombre(n)} ${mot}${n > 1 ? "s" : ""}`;
  // `secondes` : la même durée en secondes, pour le total d'un module (bande du constructeur)
  const avec = (detail: string, secondes: number | null, format: (n: number | null) => string | null = formaterMinutes) => ({
    detail,
    duree: format(secondes),
    secondes: secondes && secondes > 0 ? secondes : null,
  });
  switch (lecon.type) {
    case "VIDEO":
      return avec("Prête", lecon.dureeSecondes, formaterDuree);
    case "TEXTE": {
      const mots = lecon.contenuMd?.trim() ? lecon.contenuMd.trim().split(/\s+/).length : 0;
      return avec(mots ? `Markdown · ${s(mots, "mot")}` : "Texte à écrire", mots ? estimerLecture(lecon.contenuMd ?? "") : null);
    }
    case "QUIZ": {
      const n = donneesQuizSchema.safeParse(lecon.donnees).data?.questions.length ?? 0;
      return avec(`${s(n, "question")} · seuil ${pourcentage(SEUIL_QUIZ)}`, estimerQuiz(n));
    }
    case "CHECKLIST": {
      const n = donneesChecklistSchema.safeParse(lecon.donnees).data?.elements.length ?? 0;
      return avec(s(n, "étape"), null);
    }
    case "ATELIER": {
      const atelier = donneesAtelierSchema.safeParse(lecon.donnees).data;
      return avec(atelier?.correctionMd?.trim() ? "Livrable · corrigé type" : "Livrable à déposer", dureeDuTexte(atelier?.duree));
    }
    case "JALON": {
      const n = competencesDe(lecon.donnees).length;
      return avec(n ? `Validé seul · ${s(n, "compétence")}` : "Validé automatiquement", null);
    }
  }
}

// Élèves qui voient une formation publiée : un accès actif à l'un de ses groupes (hors comptes d'aperçu des admins).
export function elevesAvecAcces(formationId: string) {
  return prisma.user.count({
    where: { role: "ELEVE", ...SANS_APERCU, acces: { some: { ...accesActif(), tag: { formations: { some: { id: formationId } } } } } },
  });
}

// Une formation se supprime si elle n'a jamais été publiée et que ses leçons n'ont aucune trace d'élève (la règle
// complète, automatisations comprises, est revérifiée par l'action supprimerFormation).
export async function formationsSupprimables(ids: string[]) {
  const traces = await prisma.lecon.findMany({
    where: { module: { formationId: { in: ids } }, NOT: SANS_TRACE_ELEVE },
    select: { module: { select: { formationId: true } } },
  });
  const marquees = new Set(traces.map((t) => t.module.formationId));
  return new Set(ids.filter((id) => !marquees.has(id)));
}

export async function listeFormationsAdmin() {
  const formations = await prisma.formation.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      slug: true,
      titre: true,
      motTitre: true,
      surtitre: true,
      statut: true,
      updatedAt: true,
      publieeLe: true,
      tags: { orderBy: { createdAt: "asc" }, select: { nom: true, couleur: true, archiveLe: true } },
      modules: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { lecons: { select: { statut: true, type: true, videoCle: true, vimeoId: true } } },
      },
    },
  });
  // Élèves qui voient la formation : un accès actif à l'un de ses tags (hors comptes d'aperçu des admins, lib/apercu.ts)
  const [eleves, supprimables] = await Promise.all([
    Promise.all(formations.map((f) => elevesAvecAcces(f.id))),
    formationsSupprimables(formations.map((f) => f.id)),
  ]);
  return formations.map(({ modules, ...f }, i) => {
    const lecons = modules.flatMap((m) => m.lecons);
    return {
      ...f,
      modules: modules.length,
      lecons: lecons.length,
      publiees: lecons.filter((l) => l.statut === "PUBLIEE").length,
      videosAPreparer: lecons.filter((l) => l.type === "VIDEO" && !aUneVideo(l)).length,
      // Un nœud par module, plein quand le module a au moins une leçon publiée
      noeuds: modules.map((m) => m.lecons.some((l) => l.statut === "PUBLIEE")),
      eleves: eleves[i],
      supprimable: f.publieeLe === null && supprimables.has(f.id),
    };
  });
}

export async function formationConstructeur(id: string) {
  return prisma.formation.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      titre: true,
      sousTitre: true,
      description: true,
      motTitre: true,
      surtitre: true,
      ordreImpose: true,
      statut: true,
      publieeLe: true,
      tags: { select: { cle: true } },
      modules: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          titre: true,
          ouvertureJours: true,
          ouvertureLe: true,
          optionnel: true,
          lecons: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              slug: true,
              titre: true,
              type: true,
              statut: true,
              dureeSecondes: true,
              videoCle: true,
              vimeoId: true,
              contenuMd: true,
              donnees: true,
              _count: { select: { progressions: true, commentaires: true, notes: true, tentatives: true, depots: true, rediffusionDe: true } },
            },
          },
        },
      },
    },
  });
}

export async function leconEditeur(formationId: string, leconId: string) {
  return prisma.lecon.findFirst({
    where: { id: leconId, module: { formationId } },
    select: {
      id: true,
      slug: true,
      titre: true,
      type: true,
      statut: true,
      contenuMd: true,
      videoCle: true,
      vimeoId: true,
      dureeSecondes: true,
      donnees: true,
      module: { select: { id: true, titre: true, formation: { select: { id: true, slug: true, titre: true, statut: true } } } },
    },
  });
}

// Première adresse libre dérivée du titre : « webhooks », puis « webhooks-2 », « webhooks-3 »…
async function premierLibre(base: string, pris: (slug: string) => Promise<boolean>) {
  const racine = slugifier(base);
  for (let n = 1; n < 500; n++) {
    const candidat = n === 1 ? racine : `${racine}-${n}`;
    if (!(await pris(candidat))) return candidat;
  }
  return `${racine}-${Date.now().toString(36)}`;
}

export function slugFormationLibre(titre: string, exclureId?: string, tx: Prisma.TransactionClient = prisma) {
  return premierLibre(titre, async (slug) => (await tx.formation.count({ where: { slug, ...(exclureId ? { id: { not: exclureId } } : {}) } })) > 0);
}

// Une adresse de leçon est unique dans toute la formation : l'URL /formations/[slug]/[leçon] ne nomme pas le module.
export function slugLeconLibre(formationId: string, titre: string, exclureId?: string, tx: Prisma.TransactionClient = prisma) {
  return premierLibre(
    titre,
    async (slug) => (await tx.lecon.count({ where: { slug, module: { formationId }, ...(exclureId ? { id: { not: exclureId } } : {}) } })) > 0,
  );
}
