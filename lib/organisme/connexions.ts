import "server-only";
import { Pool, type PoolClient, type PoolConfig } from "pg";
import { env } from "@/lib/env";
import { nombreDeProcessus } from "@/lib/organisme/repartition";

// Connexions Postgres de tous les organismes réunis. Chaque organisme a sa base, donc son propre groupe de connexions :
// sans plafond commun, cinquante organismes ouvrent à eux seuls plus de connexions que Postgres n'en accepte (100 par
// défaut), et tout le monde tombe. Sous le plafond (ORGANISMES_CONNEXIONS_MAX), chacun ouvre selon ses besoins. Au
// plafond, un organisme garde ce qu'il a et ses lectures s'y succèdent ; celui qui n'a aucune connexion en reçoit une,
// fermée chez l'organisme au repos servi le moins récemment, ou attend son tour, dans l'ordre d'arrivée. Le plafond se
// compte par serveur : deux versions tournent ensemble pendant une mise en ligne.

const ATTENTE_MAX_MS = 10_000;
// Un organisme seul ne prend jamais plus que cela, quelle que soit sa taille
const PAR_ORGANISME = 5;

type Attente = { pool: PoolBorne; servir: () => void };
type Etat = { pools: Set<PoolBorne>; file: Attente[] };
const g = globalThis as unknown as { __connexionsOrganismes?: Etat };
const etat: Etat = (g.__connexionsOrganismes ??= { pools: new Set(), file: [] });

// Part de ce processus (lib/organisme/repartition.ts). Number() : sans validation (construction de l'image, SKIP_ENV_VALIDATION), la valeur reste un texte
const plafond = () => Math.max(2, Math.floor((Number(env.ORGANISMES_CONNEXIONS_MAX) || 40) / nombreDeProcessus()));
export const connexionsOuvertes = () => [...etat.pools].reduce((total, p) => total + p.totalCount, 0);

type Rappel = (erreur: Error | undefined, client: PoolClient | undefined, rendre: (erreur?: Error | boolean) => void) => void;

class PoolBorne extends Pool {
  serviLe = 0;
  // Connexions tenues par une transaction : une lecture faite hors de la transaction, pendant qu'elle dure, a besoin d'une
  // connexion de plus, sinon les deux s'attendraient
  private transactions = new Set<PoolClient>();

  constructor(config: PoolConfig) {
    super(config);
    etat.pools.add(this);
    this.on("release", (_erreur, client) => {
      this.transactions.delete(client);
      // L'événement part avant que la connexion ne soit remise au repos : la file se sert juste après
      queueMicrotask(servirLaFile);
    });
    this.on("remove", servirLaFile);
  }

  // Deux formes : avec un rappel pour une requête seule (Pool.query), sans pour une transaction (adaptateur Prisma)
  override connect(): Promise<PoolClient>;
  override connect(rappel: Rappel): void;
  override connect(rappel?: Rappel): Promise<PoolClient> | void {
    const prise = this.prendre();
    if (!rappel)
      return prise.then((client) => {
        this.transactions.add(client);
        return client;
      });
    prise.then(
      (client) => rappel(undefined, client, client.release.bind(client)),
      (erreur) => rappel(erreur, undefined, () => {}),
    );
  }

  // Au-delà de ce qu'il lui faut pour avancer, une connexion de plus attend que le total repasse sous le plafond
  aSonMinimum() {
    return this.totalCount > this.transactions.size;
  }

  private async prendre() {
    this.serviLe = Date.now();
    if (connexionsOuvertes() >= plafond() && !this.aSonMinimum()) await this.attendre();
    // Au plafond, ce groupe ne grandit plus : pg sert alors la demande sur les connexions déjà ouvertes
    this.options.max = connexionsOuvertes() < plafond() || !this.aSonMinimum() ? PAR_ORGANISME : this.totalCount;
    try {
      return await super.connect();
    } catch (erreur) {
      // Connexion refusée : sa place se libère sans qu'aucun événement le dise
      servirLaFile();
      throw erreur;
    }
  }

  private attendre() {
    return new Promise<void>((resoudre, rejeter) => {
      const minuteur = setTimeout(() => {
        etat.file = etat.file.filter((a) => a !== attente);
        rejeter(new Error(`[connexions] aucune connexion libre après ${ATTENTE_MAX_MS / 1000} s (${connexionsOuvertes()} ouvertes, plafond ${plafond()})`));
      }, ATTENTE_MAX_MS);
      const attente: Attente = {
        pool: this,
        servir: () => {
          clearTimeout(minuteur);
          resoudre();
        },
      };
      etat.file.push(attente);
      servirLaFile();
    });
  }

  override async end() {
    etat.pools.delete(this);
    await super.end();
    servirLaFile();
  }

  // Ferme une connexion au repos : la prendre, puis la rendre en demandant sa fermeture
  async fermerUneAuRepos() {
    const client = await super.connect();
    client.release(true);
  }
}

// Connexions au repos en cours de fermeture : leur place est déjà promise à la file
let fermetures = 0;
function servirLaFile() {
  while (etat.file.length && (connexionsOuvertes() < plafond() || etat.file[0].pool.aSonMinimum())) {
    // La connexion se demande dans la foulée (microtâche) : une place promise à la fois, la suite au prochain événement
    etat.file.shift()?.servir();
    queueMicrotask(() => queueMicrotask(servirLaFile));
    return;
  }
  while (fermetures < etat.file.length) {
    const auRepos = [...etat.pools].filter((p) => p.idleCount > p.waitingCount).sort((a, b) => a.serviLe - b.serviLe)[0];
    if (!auRepos) return;
    fermetures++;
    auRepos
      .fermerUneAuRepos()
      .catch((erreur) => console.error("[connexions] fermeture en échec", erreur))
      .finally(() => {
        fermetures--;
        servirLaFile();
      });
  }
}

export const poolOrganisme = (urlBase: string) => new PoolBorne({ connectionString: urlBase, max: PAR_ORGANISME, idleTimeoutMillis: 30_000 });
