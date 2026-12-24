import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db";
import { avecOrganismeId, idOrganisme } from "@/lib/organisme/contexte";
import { indicateursFormation, indicateursOrganisme } from "@/lib/qualiopi/indicateurs";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { lireFiche } from "@/lib/validations/qualiopi";

// Données des pages publiques Qualiopi (/programme/<slug>, /indicateurs), lues sans session et gardées quelques
// minutes (une dépublication s'y voit donc vite) ; les indicateurs portent leur date de calcul. Toute modification de la fiche, de l'organisme ou de la
// publication des indicateurs les fait relire (updateTag, actions qualiopi-actions.ts des réglages et des formations).

// Étiquette du cache, propre à chaque organisme ; l'identifiant entre aussi dans la clé (contexte posé à la lecture)
export const etiquetteQualiopiPublic = (organisme = idOrganisme()) => `qualiopi-public:${organisme}`;

// Formation publiée dont la fiche est publique ; null sinon (la page répond 404)
export const programmePublic = (slug: string) => programmeEnCache(idOrganisme(), slug);

async function programmeEnCache(organisme: string, slug: string) {
  "use cache";
  cacheTag(etiquetteQualiopiPublic(organisme));
  cacheLife("minutes");
  return avecOrganismeId(organisme, () => lireProgramme(slug));
}

async function lireProgramme(slug: string) {
  const formation = await prisma.formation.findUnique({
    where: { slug },
    select: {
      id: true,
      titre: true,
      sousTitre: true,
      description: true,
      statut: true,
      fiche: true,
      modules: {
        orderBy: { position: "asc" },
        select: { id: true, titre: true, _count: { select: { lecons: { where: { statut: "PUBLIEE", type: { not: "JALON" } } } } } },
      },
    },
  });
  if (!formation || formation.statut !== "PUBLIEE") return null;
  const fiche = lireFiche(formation.fiche);
  if (!fiche.publique) return null;
  const reglages = await lireReglagesQualiopi();
  return {
    formation: {
      titre: formation.titre,
      sousTitre: formation.sousTitre,
      description: formation.description,
      modules: formation.modules.filter((m) => m._count.lecons > 0).map((m) => ({ id: m.id, titre: m.titre, lecons: m._count.lecons })),
    },
    fiche,
    organisme: reglages.organisme,
    indicateurs: reglages.indicateursPublics ? await indicateursFormation(formation.id) : null,
  };
}

// Page des indicateurs : null si l'organisme ne les publie pas (404)
export const indicateursPublies = () => indicateursEnCache(idOrganisme());

async function indicateursEnCache(organisme: string) {
  "use cache";
  cacheTag(etiquetteQualiopiPublic(organisme));
  cacheLife("minutes");
  return avecOrganismeId(organisme, lireIndicateurs);
}

async function lireIndicateurs() {
  const reglages = await lireReglagesQualiopi();
  if (!reglages.indicateursPublics) return null;
  const formations = (
    await prisma.formation.findMany({ where: { statut: "PUBLIEE" }, orderBy: { position: "asc" }, select: { id: true, slug: true, titre: true, fiche: true } })
  ).filter((f) => lireFiche(f.fiche).publique);
  const [organisme, parFormation] = await Promise.all([
    indicateursOrganisme(),
    Promise.all(formations.map(async (f) => ({ slug: f.slug, titre: f.titre, indicateurs: await indicateursFormation(f.id) }))),
  ]);
  return { organisme: reglages.organisme, indicateurs: organisme, formations: parFormation };
}
