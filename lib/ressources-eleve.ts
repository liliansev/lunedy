import "server-only";
import { formationsDuMenu } from "@/lib/catalogue";
import { prisma } from "@/lib/db";
import { detailsDesFormations } from "@/lib/formation";
import { type Ressource, ressourcesDeLecon } from "@/lib/ressources";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";

// Page « Ressources » de l'élève : tous les fichiers joints aux leçons de ses formations (workflows d'exercice, PDF,
// modèles), rangés par formation puis par module, chacun avec la leçon d'où il vient. Mêmes fichiers que la section
// Ressources d'une leçon (lib/ressources.ts : liens /api/lecons/<leçon>/fichiers/<nom> du texte, sans les images). Même
// règle que le téléchargement (peutSuivreLecon) : seuls les fichiers des leçons que l'élève peut ouvrir se listent ;
// ceux d'une leçon pas encore ouverte (module à ouverture différée, leçon précédente à terminer) sont seulement
// comptés.

export type RessourceEleve = Ressource & { leconId: string; leconTitre: string; leconHref: string };
export type ModuleRessources = { id: string; titre: string; numero: number; numeroDansTitre: boolean; optionnel: boolean; ressources: RessourceEleve[] };
export type FormationRessources = { slug: string; titre: string; modules: ModuleRessources[]; total: number; aVenir: number };

export async function ressourcesDeLEleve(utilisateur: UtilisateurCourant): Promise<FormationRessources[]> {
  const menu = await formationsDuMenu(utilisateur.id);
  const programmes = await detailsDesFormations(
    utilisateur,
    menu.map((f) => f.slug),
  );
  const details = menu.flatMap((f) => programmes.get(f.slug) ?? []);
  const lecons = details.flatMap((d) => d.modules.flatMap((m) => m.lecons.filter((l) => !l.brouillon)));
  if (!lecons.length) return [];

  // Seulement les textes qui lient un fichier : le reste ne remonte pas
  const textes = await prisma.lecon.findMany({
    where: { id: { in: lecons.map((l) => l.id) }, contenuMd: { contains: "/fichiers/" } },
    select: { id: true, contenuMd: true },
  });
  const parLecon = new Map(textes.map((t) => [t.id, ressourcesDeLecon(t.id, t.contenuMd)]));

  return details
    .map((formation): FormationRessources => {
      let aVenir = 0;
      const modules = formation.modules
        .map((m): ModuleRessources => {
          const ressources: RessourceEleve[] = [];
          for (const lecon of m.lecons) {
            const fichiers = lecon.brouillon ? [] : (parLecon.get(lecon.id) ?? []);
            if (!fichiers.length) continue;
            if (lecon.verrouillee || lecon.bloqueePar) {
              aVenir += fichiers.length;
              continue;
            }
            const leconHref = `/formations/${formation.slug}/${lecon.slug}`;
            for (const f of fichiers) ressources.push({ ...f, libelle: typographie(f.libelle), leconId: lecon.id, leconTitre: lecon.titre, leconHref });
          }
          return { id: m.id, titre: m.titre, numero: m.numero, numeroDansTitre: m.numeroDansTitre, optionnel: m.optionnel, ressources };
        })
        .filter((m) => m.ressources.length);
      return { slug: formation.slug, titre: formation.titre, modules, total: modules.reduce((n, m) => n + m.ressources.length, 0), aVenir };
    })
    .filter((f) => f.total || f.aVenir);
}
