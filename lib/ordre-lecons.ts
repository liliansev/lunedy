import type { LeconDuFil, ModuleDuFil } from "@/lib/formation";

// Leçons dans l'ordre : réglage par formation (`Formation.ordreImpose`, actif par défaut). La leçon qui ferme la suite
// est la première leçon non terminée à partir de la dernière leçon atteinte (commencée ou terminée) ; les leçons à
// venir qui la suivent restent fermées. Une leçon déjà dépassée ne bloque pas : sautée dans Circle avant l'import, ou
// ajoutée par l'admin dans un module que l'élève avait déjà fini, elle reste ouverte, à voir, et l'élève continue
// depuis sa dernière leçon atteinte. Ne bloquent pas : les jalons (ils se valident seuls), les brouillons (vus de
// l'admin seulement) et les leçons d'un module optionnel (bonus, 2026-12-13 : l'élève peut le passer ; placé après
// l'introduction, il s'ouvre avec la suite une fois l'introduction finie, sans la retenir). Ne se ferme jamais : une
// leçon déjà commencée ou terminée. L'admin n'est jamais bloqué (`ordreImpose` faux sur ses modules). Règle pure,
// appliquée par le serveur (lib/formation.ts) et rejouée dans la page de leçon après chaque bascule
// (components/lecon/suivi-lecons.tsx), pour que la suivante s'ouvre dès que la leçon est faite. La vérification qui
// protège le contenu reste celle du serveur (`etatLecon`).

export type LeconBloquante = { id: string; slug: string; titre: string };

type LeconOrdonnee = { type: string; brouillon: boolean; optionnel: boolean; atteinte: boolean; terminee: boolean };

const ordonnee = (l: LeconDuFil): LeconOrdonnee => ({
  type: l.type,
  brouillon: l.brouillon,
  optionnel: l.optionnel,
  atteinte: l.etat !== "a_venir",
  terminee: l.etat === "terminee",
});

// Position de la dernière leçon atteinte (-1 : aucune).
function indexDerniere(lecons: LeconOrdonnee[]): number {
  let derniere = -1;
  lecons.forEach((l, i) => {
    if (!l.brouillon && l.atteinte) derniere = i;
  });
  return derniere;
}

// Position de la leçon qui ferme la suite (-1 : aucune), dans une liste ordonnée de tout le programme.
function indexBloquante(lecons: LeconOrdonnee[]): number {
  const derniere = indexDerniere(lecons);
  return lecons.findIndex((l, i) => i >= derniere && l.type !== "JALON" && !l.optionnel && !l.brouillon && !l.terminee);
}

// Leçon à reprendre (carte « Reprendre », « Commencer la leçon », repère du programme) : la première leçon pas terminée à
// partir de la dernière leçon atteinte, comme « Leçon suivante » ; une leçon sautée plus tôt n'est pas « où l'élève en
// est ». Un module optionnel compte ici quand il est sur le chemin : placé après l'introduction, il est proposé à son
// tour ; l'élève qui le passe (en ouvrant le module suivant) ne se le voit plus proposer, puisque sa dernière leçon
// atteinte est après lui. Les leçons obligatoires toutes faites, un bonus n'est proposé qu'à l'élève qui y est (sa
// dernière leçon atteinte en fait partie) : la formation est finie, l'accueil ne relance pas pour un bonus. Repli, si
// elle est fermée (module à ouverture différée) ou écartée : la leçon commencée, sinon la première leçon obligatoire
// ouverte pas terminée.
export function leconAReprendre<L extends LeconDuFil>(lecons: L[]): L | undefined {
  const ordonnees = lecons.map(ordonnee);
  const derniere = indexDerniere(ordonnees);
  const dansLeBonus = derniere !== -1 && ordonnees[derniere]!.optionnel;
  const obligatoiresFaites = ordonnees.every((l) => l.brouillon || l.type === "JALON" || l.optionnel || l.terminee);
  const index = ordonnees.findIndex((l, i) => i >= derniere && l.type !== "JALON" && !l.brouillon && !l.terminee);
  const suite = index === -1 ? undefined : lecons[index];
  if (suite && !suite.verrouillee && !(suite.optionnel && obligatoiresFaites && !dansLeBonus)) return suite;
  const ouvertes = lecons.filter((l) => !l.verrouillee);
  return ouvertes.find((l) => l.etat === "en_cours") ?? ouvertes.find((l) => l.etat !== "terminee" && l.type !== "JALON" && !l.optionnel);
}

export function appliquerOrdre(modules: ModuleDuFil[]): ModuleDuFil[] {
  const toutes = modules.flatMap((m) => m.lecons);
  const index = indexBloquante(toutes.map(ordonnee));
  const b = index === -1 ? null : toutes[index];
  const bloquante: LeconBloquante | null = b ? { id: b.id, slug: b.slug, titre: b.titre } : null;
  let position = 0;
  return modules.map((m) => ({
    ...m,
    lecons: m.lecons.map((l): LeconDuFil => {
      const ici = position++;
      const bloqueePar = m.ordreImpose && bloquante && ici > index && l.etat === "a_venir" ? bloquante : null;
      const verrouillee = m.fermeJusquau !== null || bloqueePar !== null;
      const memeBloquante = bloqueePar?.id === l.bloqueePar?.id;
      return memeBloquante && verrouillee === l.verrouillee ? l : { ...l, bloqueePar, verrouillee };
    }),
  }));
}

// Leçon à terminer avant `leconId`, d'après la liste ordonnée des leçons publiées de la formation et l'état de l'élève
// (même règle qu'appliquerOrdre, côté serveur, sans construire tout le programme).
export function bloquanteAvant(
  lecons: { id: string; slug: string; titre: string; type: string; optionnel: boolean; statut: string | null }[],
  leconId: string,
): LeconBloquante | null {
  const cible = lecons.findIndex((l) => l.id === leconId);
  if (cible <= 0 || lecons[cible].statut !== null) return null;
  const index = indexBloquante(
    lecons.map((l) => ({ type: l.type, brouillon: false, optionnel: l.optionnel, atteinte: l.statut !== null, terminee: l.statut === "TERMINEE" })),
  );
  if (index === -1 || index >= cible) return null;
  const b = lecons[index];
  return { id: b.id, slug: b.slug, titre: b.titre };
}
