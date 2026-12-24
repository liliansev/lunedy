import type { ModuleDuFil } from "@/lib/formation";
import { INSECABLE, typographie } from "@/lib/typographie";

// Noms d'un module dans la page de leçon, partagés par le serveur (scène, barre fine) et le navigateur (bas du
// programme, célébration de fin de module), pour qu'ils disent tous la même chose.

type ModuleNomme = Pick<ModuleDuFil, "titre" | "numeroDansTitre"> & { optionnel?: boolean };

// « Chapitre 3 » quand le titre importé porte son numéro (« Chapitre 3 : Formules basiques »), sinon « Module 3 ».
// Un module optionnel s'appelle « Bonus » : il n'a pas de numéro (lib/formation.ts, numeroDuModule).
const NOM_TITRE = /(module|chapitre|partie|semaine|étape)\s*(\d{1,3})\b/iu;
export function nomModule(module: ModuleNomme | undefined, numero: number) {
  if (module?.optionnel) return "Bonus";
  const m = module?.numeroDansTitre ? module.titre.match(NOM_TITRE) : null;
  const nom = m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1).toLowerCase()} ${m[2]}` : `Module ${numero}`;
  return nom.replace(/ /g, INSECABLE);
}

// « Chapitre 3 terminé », « Partie 2 terminée » : l'accord suit le nom du module.
export function moduleTermine(nom: string) {
  return `${nom} ${/^(partie|semaine|étape)/iu.test(nom) ? "terminée" : "terminé"}`;
}

// Module de la barre de la leçon : le séparateur qui suit le numéro d'un titre importé (« : », « - ») devient un point
// médian ; un titre sans numéro le reçoit devant.
export function libelleModule(module: ModuleNomme | undefined, numero: number) {
  if (!module) return `Module ${numero}`;
  const titre = typographie(module.titre);
  if (module.optionnel) return `Bonus · ${titre.replace(/^[^\p{L}\p{N}]*(?:module|chapitre|partie|semaine|étape)\s*\d{1,3}\s*[:.\-–]?\s*/iu, "")}`;
  if (!module.numeroDansTitre) return `Module ${numero} · ${titre}`;
  return titre.replace(/^([^\p{L}\p{N}]*\p{L}+\s*\d{1,3})\s*[:.\-–]\s*/u, "$1 · ");
}
