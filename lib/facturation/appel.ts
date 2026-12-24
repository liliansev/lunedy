import type { z } from "zod";
import type { CompteBancaire, StatutFacture } from "@/lib/facturation/outils";
import type { Adresse } from "@/lib/facturation/payeurs";
import type { MENTIONS_TVA } from "@/lib/validations/qualiopi";

// Contrat commun des adaptateurs et appel HTTP. Sans `server-only` : scripts/qa/facturation.ts les essaie contre une
// fausse API ; l'adresse et la clé arrivent toujours en argument, depuis lib/facturation/index.ts.

export type Acces = { base: string; cle: string };

export type CompteRelie = { compteId: string; compteNom: string; comptes: CompteBancaire[] };

export type Brouillon = {
  // Unique chez Lunedy : retrouve la facture si la réponse s'est perdue
  reference: string;
  objet: string;
  date: string;
  echeance: string;
  debut: string;
  fin: string;
  tva: (typeof MENTIONS_TVA)[number];
  iban: string | null;
  client: { nom: string; email: string | null; adresse: Adresse; identite: ClientEntreprise | ClientParticulier };
  lignes: { titre: string; detail: string; montantCentimes: number }[];
};
type ClientEntreprise = { genre: "entreprise"; siret: string };
type ClientParticulier = { genre: "particulier"; userId: string; prenom: string; nomFamille: string };

export type FactureLue = { externeId: string; numero: string | null; statut: StatutFacture; montantCentimes: number };

export type Adaptateur = {
  verifier: (acces: Acces) => Promise<CompteRelie>;
  // Trouve ou crée le client ; aucune facture n'existe encore si cette étape échoue
  client: (acces: Acces, b: Brouillon) => Promise<string>;
  creer: (acces: Acces, b: Brouillon, clientId: string) => Promise<FactureLue>;
  // Null : supprimée ou annulée chez l'outil
  lire: (acces: Acces, externeId: string) => Promise<FactureLue | null>;
  // Retrouve une facture par la référence de Lunedy ; `undefined` quand l'outil ne sait pas chercher ainsi
  retrouver: (acces: Acces, reference: string) => Promise<FactureLue | null | undefined>;
};

// - cle : clé refusée ou droit manquant ; - refus : demande refusée, rien n'a été créé ; - introuvable ;
// - incertain : pas de réponse exploitable, la demande a pu aboutir.
export type NatureEchec = "cle" | "droit" | "refus" | "introuvable" | "debit" | "incertain";
export class EchecOutil extends Error {
  constructor(
    readonly nature: NatureEchec,
    readonly detail: string | null = null,
    readonly statut: number | null = null,
  ) {
    super(`${nature}${statut ? ` ${statut}` : ""}${detail ? ` : ${detail}` : ""}`);
    this.name = "EchecOutil";
  }
}

const DELAI_MS = 15_000;

// Message d'erreur de l'outil : Pennylane rend { error }, Qonto { errors: [{ detail }] } ou { message }
function lireDetail(corps: unknown): string | null {
  if (typeof corps !== "object" || corps === null) return null;
  const c = corps as { error?: unknown; message?: unknown; errors?: unknown };
  const premiers = Array.isArray(c.errors) ? c.errors.map((e: { detail?: unknown } | null) => e?.detail).filter((d) => typeof d === "string") : [];
  const texte = premiers.length ? premiers.join(" ") : typeof c.error === "string" ? c.error : typeof c.message === "string" ? c.message : null;
  return texte ? texte.slice(0, 240) : null;
}

const NATURES: Record<number, NatureEchec> = { 401: "cle", 403: "droit", 404: "introuvable", 429: "debit" };

export async function appeler<T extends z.ZodType>(
  schema: T,
  adresse: string,
  autorisation: string,
  options: { corps?: unknown; parametres?: Record<string, string> } = {},
): Promise<z.output<T>> {
  const url = new URL(adresse);
  for (const [nom, valeur] of Object.entries(options.parametres ?? {})) url.searchParams.set(nom, valeur);
  let reponse: Response;
  let texte: string;
  try {
    reponse = await fetch(url, {
      method: options.corps === undefined ? "GET" : "POST",
      headers: {
        Authorization: autorisation,
        Accept: "application/json",
        ...(options.corps === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
      // Jamais de redirection suivie : la clé partirait ailleurs
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(DELAI_MS),
    });
    texte = await reponse.text();
  } catch {
    throw new EchecOutil("incertain");
  }
  let corps: unknown = null;
  try {
    corps = JSON.parse(texte);
  } catch {
    // Corps vide ou page d'erreur : le statut suffit
  }
  if (!reponse.ok) {
    const nature = NATURES[reponse.status] ?? (reponse.status >= 500 ? "incertain" : "refus");
    throw new EchecOutil(nature, lireDetail(corps), reponse.status);
  }
  const lu = schema.safeParse(corps);
  if (!lu.success) throw new EchecOutil("incertain", "réponse illisible", reponse.status);
  return lu.data;
}

// Montant hors taxes d'un tarif TTC, en texte décimal. Six décimales quand l'outil les accepte, pour retomber sur le TTC
// au centime ; `decimales` à 2 sinon.
export function horsTaxes(centimes: number, tva: Brouillon["tva"], taux: number, decimales: number) {
  return (tva === "assujetti" ? centimes / 100 / (1 + taux) : centimes / 100).toFixed(tva === "assujetti" ? decimales : 2);
}

export const enCentimes = (montant: string) => Math.round(Number(montant) * 100);
