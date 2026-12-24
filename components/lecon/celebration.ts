import type { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import type { Celebration } from "@/components/lecteur/fin-lecture";
import { moduleTermine, nomModule } from "@/lib/lecon-noms";

// Célébration de fin de module ou de formation, la même pour toutes les leçons (2026-11-13) : le lecteur la montre sur
// son écran de fin, une leçon sans vidéo au pied de son contenu (components/lecon/fin-de-module.tsx). Même clé
// (`module:<id>`, `formation:<adresse>`), donc une seule fois par appareil, quel que soit le type de la dernière leçon.

// Ce que la fin de cette leçon achève (fin d'une vidéo, leçon sans vidéo marquée terminée), d'après le programme de la
// page et ses bascules : la formation (toutes les autres leçons sont faites), sinon son module, avec les compétences de son jalon et le premier pas du module suivant (ou sa
// date d'ouverture). Rien si la leçon était déjà terminée à l'ouverture de la page : on ne célèbre qu'une fois.
export function celebrationDeFin(
  suivi: ReturnType<typeof useSuiviLecons>,
  leconId: string,
  termineeAuChargement: boolean,
  programme: string | undefined,
): Celebration | null {
  if (!suivi || termineeAuChargement) return null;
  const { modules } = suivi;
  const ici = modules.findIndex((m) => m.lecons.some((l) => l.id === leconId));
  const duModule = modules[ici];
  if (!duModule) return null;
  const autresFaites = (lecons: typeof duModule.lecons) => lecons.every((l) => l.type === "JALON" || l.id === leconId || l.etat === "terminee");
  const retour = programme ? { libelle: "Revenir à la formation", href: programme } : null;
  // Un module optionnel (bonus) ne compte pas : la formation s'achève sur la dernière leçon obligatoire, et finir un bonus
  // après coup ne la célèbre pas une seconde fois (lib/lecons-comptees.ts).
  if (!duModule.optionnel && autresFaites(modules.filter((m) => !m.optionnel).flatMap((m) => m.lecons))) {
    // Fin de la formation : la suite mène à l'attestation de fin
    return {
      cle: `formation:${programme ?? leconId}`,
      titre: "Formation terminée",
      competences: [],
      suite: { libelle: "Obtenir mon attestation", href: "/compte/attestations" },
    };
  }
  if (!autresFaites(duModule.lecons)) return null;
  const jalon = duModule.lecons.find((l) => l.type === "JALON");
  const prochain = modules.slice(ici + 1).find((m) => m.lecons.length);
  return {
    cle: `module:${duModule.id}`,
    titre: moduleTermine(nomModule(duModule, duModule.numero)),
    competences: jalon ? (suivi.competences[jalon.id] ?? []) : [],
    suite: prochain && programme ? { libelle: "Module suivant", href: `${programme}/${prochain.lecons[0]!.slug}` } : retour,
    ouvreLe: prochain?.ouvreLeLong ?? null,
  };
}
