"use client";

import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { EtatLecon, ModuleDuFil } from "@/lib/formation";
import { compteeDansLaFormation } from "@/lib/lecons-comptees";
import { appliquerOrdre } from "@/lib/ordre-lecons";
import { INSECABLE } from "@/lib/typographie";

// Suivi de la progression dans la page de leçon : quand l'élève marque une leçon terminée (bouton, check-list, quiz,
// dépôt d'atelier), le bouton, le nœud du programme, le fil et le compteur basculent tout de suite, avant la réponse
// du serveur (H-03). Les bascules restent posées par-dessus les données du serveur ; une fois la page rafraîchie,
// elles disent la même chose que lui. En cas de refus, l'appelant pose la valeur inverse.

type Bascules = ReadonlyMap<string, boolean>;

type Suivi = {
  // Programme tel que le serveur l'a envoyé, et tel que l'élève le voit (bascules appliquées)
  modulesServeur: ModuleDuFil[];
  // Compétences des jalons du programme, par identifiant de leçon (lib/lecon-suite.ts) : bas du programme, célébration
  competences: Readonly<Record<string, string[]>>;
  modules: ModuleDuFil[];
  bascules: Bascules;
  terminees: number;
  total: number;
  // Pose l'état d'une leçon et renvoie le nombre de leçons qui restent ensuite (hors jalon et hors bonus)
  marquer: (leconId: string, terminee: boolean) => { restantes: number };
  estTerminee: (leconId: string, parDefaut: boolean) => boolean;
};

const Contexte = createContext<Suivi | null>(null);

// Bascules appliquées au programme : état de la leçon, compte du module, jalon atteint dès que les autres leçons
// de son module le sont (comme le serveur, lib/progression.ts), rouvert sinon ; puis les leçons dans l'ordre, rejouées
// (lib/ordre-lecons.ts) : la leçon suivante s'ouvre dès que celle-ci est faite.
export function appliquerBascules(modules: ModuleDuFil[], bascules: Bascules | undefined): ModuleDuFil[] {
  if (!bascules?.size) return modules;
  return appliquerOrdre(basculer(modules, bascules));
}

function basculer(modules: ModuleDuFil[], bascules: Bascules): ModuleDuFil[] {
  return modules.map((m) => {
    if (!m.lecons.some((l) => bascules.has(l.id))) return m;
    const lecons = m.lecons.map((l) => {
      const voulu = bascules.get(l.id);
      if (voulu === undefined || l.type === "JALON") return l;
      const etat: EtatLecon = voulu ? "terminee" : l.etat === "terminee" ? "en_cours" : l.etat;
      return etat === l.etat ? l : { ...l, etat };
    });
    const comptees = lecons.filter((l) => l.type !== "JALON");
    const faites = comptees.filter((l) => l.etat === "terminee").length;
    const termine = comptees.length > 0 && faites === comptees.length;
    return {
      ...m,
      faites,
      termine,
      lecons: lecons.map((l) => (l.type === "JALON" ? { ...l, etat: termine ? "terminee" : l.etat === "terminee" ? "a_venir" : l.etat } : l)),
    };
  });
}

// Total de la formation : hors jalons et hors modules optionnels (bonus), comme le serveur (lib/lecons-comptees.ts).
function compter(modules: ModuleDuFil[]) {
  const comptees = modules.flatMap((m) => m.lecons).filter(compteeDansLaFormation);
  return { terminees: comptees.filter((l) => l.etat === "terminee").length, total: comptees.length };
}

const AUCUNE: Readonly<Record<string, string[]>> = {};

export function SuiviLecons({
  modules: modulesServeur,
  competences = AUCUNE,
  children,
}: {
  modules: ModuleDuFil[];
  competences?: Readonly<Record<string, string[]>>;
  children: ReactNode;
}) {
  const [bascules, setBascules] = useState<Bascules>(() => new Map());
  // Copie synchrone : deux clics rapprochés partent chacun de la bascule précédente, pas d'un rendu en retard.
  const derniere = useRef<Bascules>(bascules);
  const modules = useMemo(() => appliquerBascules(modulesServeur, bascules), [modulesServeur, bascules]);
  const { terminees, total } = compter(modules);

  const marquer = useCallback(
    (leconId: string, terminee: boolean) => {
      const suivantes = new Map(derniere.current).set(leconId, terminee);
      derniere.current = suivantes;
      setBascules(suivantes);
      const apres = compter(appliquerBascules(modulesServeur, suivantes));
      return { restantes: apres.total - apres.terminees };
    },
    [modulesServeur],
  );
  const estTerminee = useCallback((leconId: string, parDefaut: boolean) => bascules.get(leconId) ?? parDefaut, [bascules]);

  const valeur = useMemo(
    () => ({ modulesServeur, competences, modules, bascules, terminees, total, marquer, estTerminee }),
    [modulesServeur, competences, modules, bascules, terminees, total, marquer, estTerminee],
  );
  return <Contexte value={valeur}>{children}</Contexte>;
}

// Toast d'une leçon terminée, au bouton comme au passage des 90 % du lecteur (B-14) : ce qu'il reste à faire.
// `restantes` null : hors d'une page qui suit la progression, on ne sait pas compter.
export function messageTerminee(restantes: number | null) {
  if (restantes === null) return "Leçon terminée.";
  if (restantes === 0) return "Leçon terminée. Toutes les leçons de la formation sont faites.";
  if (restantes === 1) return "Leçon terminée. Plus qu’une leçon.";
  return `Leçon terminée. Plus que ${restantes}${INSECABLE}leçons.`;
}

// null hors d'une page de leçon (page formation) : les composants lisent alors leurs propres données.
export function useSuiviLecons() {
  return use(Contexte);
}
