import "server-only";
import { avecOrganisme } from "@/lib/organisme/contexte";
import { modeMulti, type Organisme, organismesActifs } from "@/lib/organisme/registre";
import { estDeCeProcessus } from "@/lib/organisme/repartition";

// Tâches de fond pour chaque organisme. En mode organisme unique, le travail tourne tel quel. Avec un registre, il
// tourne pour chaque organisme ACTIF, `parallele` à la fois (3 par défaut), chacun dans son contexte (avecOrganisme :
// base, R2, e-mails, marque, adresse de l'application) : - l'échec d'un organisme est journalisé avec son slug et
// n'arrête pas les autres ; - coupe-circuit : après 3 échecs de suite d'une même tâche pour un organisme, cette tâche
// le saute 5 min, puis 10, 20… jusqu'à 1 h (base injoignable, migration en retard) ; un tour réussi remet le compteur à
// zéro. L'état de chaque tâche (tour en cours, dernière planification…) se range par organisme : `idOrganisme`.

const ECHECS_AVANT_COUPURE = 3;
const PAUSE_MIN_MS = 5 * 60_000;
const PAUSE_MAX_MS = 60 * 60_000;

type Coupure = { echecs: number; reprise: number };
const g = globalThis as unknown as { __coupuresTaches?: Map<string, Coupure> };
const coupures = (g.__coupuresTaches ??= new Map<string, Coupure>());

export type BilanTour = { faits: number; echoues: number; sautes: number };

async function unOrganisme<T>(tache: string, org: Organisme, travail: () => Promise<T>, bilan: BilanTour) {
  const cle = `${tache}:${org.id}`;
  const c = coupures.get(cle);
  if (c && c.reprise > Date.now()) {
    bilan.sautes++;
    return;
  }
  try {
    await avecOrganisme(org, travail);
    if (c) {
      if (c.echecs >= ECHECS_AVANT_COUPURE) console.info(`[${tache}] ${org.slug} : de nouveau en état de marche`);
      coupures.delete(cle);
    }
    bilan.faits++;
  } catch (erreur) {
    bilan.echoues++;
    const echecs = (c?.echecs ?? 0) + 1;
    let reprise = 0;
    if (echecs >= ECHECS_AVANT_COUPURE) {
      const pause = Math.min(PAUSE_MAX_MS, PAUSE_MIN_MS * 2 ** (echecs - ECHECS_AVANT_COUPURE));
      reprise = Date.now() + pause;
      console.error(`[${tache}] ${org.slug} : ${echecs} échecs de suite, tâche suspendue ${Math.round(pause / 60_000)} min`, erreur);
    } else console.error(`[${tache}] ${org.slug} : tour en échec`, erreur);
    coupures.set(cle, { echecs, reprise });
  }
}

export async function pourChaqueOrganisme<T>(tache: string, travail: () => Promise<T>, { parallele = 3 }: { parallele?: number } = {}): Promise<BilanTour> {
  const bilan: BilanTour = { faits: 0, echoues: 0, sautes: 0 };
  if (!modeMulti()) {
    await travail();
    bilan.faits = 1;
    return bilan;
  }
  // Avec plusieurs processus, chacun ne s'occupe que de ses organismes (lib/organisme/repartition.ts)
  const organismes = organismesActifs().filter((o) => estDeCeProcessus(o.id));
  // `parallele` travailleurs se partagent la liste : un organisme lent n'en retient aucun autre
  const suivant = organismes.values();
  await Promise.all(
    Array.from({ length: parallele }, async () => {
      for (const org of suivant) await unOrganisme(tache, org, travail, bilan);
    }),
  );
  return bilan;
}

// Pour les tests : état du coupe-circuit d'une tâche
export const coupureDe = (tache: string, organismeId: string) => coupures.get(`${tache}:${organismeId}`) ?? null;
