// Plusieurs processus sur un même serveur (deploy/image/repartir.mjs, variable PROCESSUS) : chaque organisme est toujours
// servi par le même. Ses caches en mémoire (réglages, limites d'appels), son client Prisma et ses tâches de fond restent
// donc uniques, comme avec un seul processus. Le répartiteur attribue chaque organisme une fois pour toutes, selon sa
// taille, d'après la liste que lui envoient les processus à chaque lecture du registre, et leur renvoie le partage.

export type OrganismeAnnonce = { id: string; hotes: string[]; actifs: number };

const nombre = () => Math.max(1, Number(process.env.PROCESSUS_NOMBRE) || 1);
export const nombreDeProcessus = nombre;

type Etat = { miens: Set<string>; ecoute: boolean; recu?: () => void };
const g = globalThis as unknown as { __repartition?: Etat };
const etat: Etat = (g.__repartition ??= { miens: new Set(), ecoute: false });

export const estDeCeProcessus = (organismeId: string) => nombre() === 1 || etat.miens.has(organismeId);

// Annonce la liste ; la première fois, attend le partage (5 s au plus) pour que les tâches de fond le connaissent
export async function annoncerOrganismes(organismes: OrganismeAnnonce[]) {
  if (nombre() === 1 || !process.send) return;
  if (etat.ecoute) {
    process.send({ organismes });
    return;
  }
  etat.ecoute = true;
  process.on("message", (message: unknown) => {
    const partage = (message as { miens?: unknown } | null)?.miens;
    if (!Array.isArray(partage)) return;
    etat.miens = new Set(partage.filter((id): id is string => typeof id === "string"));
    etat.recu?.();
  });
  const attente = new Promise<void>((resoudre) => {
    etat.recu = resoudre;
    setTimeout(resoudre, 5000).unref();
  });
  process.send({ organismes });
  await attente;
}
