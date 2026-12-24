import "server-only";
import { prisma } from "@/lib/db";
import { creemActif, lirePaiement, type PaiementCreem } from "@/lib/creem";
import { typographie } from "@/lib/typographie";

// Section « Factures » de Mon compte (components/eleve/compte/factures.tsx) : les achats de l'élève, un par paiement,
// avec de quoi ouvrir sa facture. Le LMS ne garde aucun montant : pour un achat chez Creem, le montant se relit dans la
// session de paiement (GET /v1/checkouts), gardé une heure en mémoire ; une panne de Creem laisse l'achat sans montant,
// jamais la page sans achats.

export type Fournisseur = "creem" | "stripe" | "autre";

export type AchatEleve = {
  reference: string;
  // Nom de l'offre, ou des groupes d'accès pour un achat d'avant les offres (site, automatisation de vente)
  titre: string;
  le: Date;
  fournisseur: Fournisseur;
  // Achat d'essai (offre « de test ») : sans facture chez Creem
  test: boolean;
  montant: { centimes: number; devise: string } | null;
};

export const fournisseurDe = (reference: string): Fournisseur => (reference.startsWith("ch_") ? "creem" : reference.startsWith("cs_") ? "stripe" : "autre");

type EnCache = { paiement: PaiementCreem | null; jusqua: number };
const CACHE = new Map<string, EnCache>();
const DUREE_CACHE = 60 * 60 * 1000;
const DUREE_ECHEC = 5 * 60 * 1000;

// Session de paiement Creem, relue au plus une fois par heure (cinq minutes après un échec)
export async function paiementCreem(reference: string, test: boolean): Promise<PaiementCreem | null> {
  if (!creemActif(test)) return null;
  const cle = `${test ? "test" : "reel"}:${reference}`;
  const garde = CACHE.get(cle);
  if (garde && garde.jusqua > Date.now()) return garde.paiement;
  try {
    const paiement = await lirePaiement(reference, test);
    CACHE.set(cle, { paiement, jusqua: Date.now() + DUREE_CACHE });
    return paiement;
  } catch (erreur) {
    console.warn("[documents] session de paiement Creem illisible", reference, erreur instanceof Error ? erreur.message : erreur);
    CACHE.set(cle, { paiement: null, jusqua: Date.now() + DUREE_ECHEC });
    return null;
  }
}

// Montant payé (TTC), dans la devise de l'achat
export function montantDu(paiement: PaiementCreem | null): AchatEleve["montant"] {
  const commande = paiement?.order;
  const centimes = commande?.amount_paid ?? commande?.amount;
  if (typeof centimes !== "number" || !commande?.currency) return null;
  return { centimes, devise: commande.currency.toUpperCase() };
}

// Achats de l'élève, du plus récent au plus ancien : ses accès d'origine ACHAT regroupés par paiement (une offre qui
// donne plusieurs groupes ouvre un accès par groupe, sous la même référence).
export async function achatsDeLEleve(userId: string, { montants = true } = {}): Promise<AchatEleve[]> {
  const acces = await prisma.acces.findMany({
    where: { userId, origine: "ACHAT", reference: { not: null } },
    orderBy: { debut: "desc" },
    select: { reference: true, debut: true, offre: { select: { nom: true, creemTest: true } }, tag: { select: { nom: true } } },
  });
  const parReference = new Map<string, AchatEleve & { groupes: string[] }>();
  for (const a of acces) {
    const reference = a.reference!;
    const deja = parReference.get(reference);
    if (deja) {
      if (!deja.groupes.includes(a.tag.nom)) deja.groupes.push(a.tag.nom);
      if (a.debut < deja.le) deja.le = a.debut;
      continue;
    }
    parReference.set(reference, {
      reference,
      titre: a.offre?.nom ?? "",
      le: a.debut,
      fournisseur: fournisseurDe(reference),
      test: a.offre?.creemTest ?? false,
      montant: null,
      groupes: [a.tag.nom],
    });
  }
  const achats = [...parReference.values()].map(({ groupes, ...achat }) => ({ ...achat, titre: typographie(achat.titre || groupes.join(", ")) }));
  if (!montants) return achats;
  // La page n'attend pas Creem plus de 2,5 s : passé ce délai, l'achat s'affiche sans montant (la lecture continue et
  // remplit le cache pour la visite suivante).
  const attente = () => new Promise<null>((r) => setTimeout(() => r(null), 2500));
  return Promise.all(
    achats.map(async (achat) =>
      achat.fournisseur === "creem" ? { ...achat, montant: montantDu(await Promise.race([paiementCreem(achat.reference, achat.test), attente()])) } : achat,
    ),
  );
}

// Achat de l'élève sous cette référence (route de la facture), ou null s'il n'est pas le sien
export async function achatDeLEleve(userId: string, reference: string) {
  const acces = await prisma.acces.findFirst({
    where: { userId, origine: "ACHAT", reference },
    select: { offre: { select: { creemTest: true } } },
  });
  return acces ? { fournisseur: fournisseurDe(reference), test: acces.offre?.creemTest ?? false } : null;
}

// Formations finies dont l'élève n'a pas encore édité l'attestation de fin : l'accueil la lui propose
// (components/eleve/carte-attestation-prete.tsx). Les identifiants donnés sont ceux de ses formations finies.
export async function finsSansAttestation(userId: string, formationIds: string[]): Promise<Set<string>> {
  if (!formationIds.length) return new Set();
  const emises = await prisma.attestationEleve.findMany({
    where: { userId, type: "FIN", formationId: { in: formationIds } },
    select: { formationId: true },
    distinct: ["formationId"],
  });
  const deja = new Set(emises.map((a) => a.formationId));
  return new Set(formationIds.filter((id) => !deja.has(id)));
}
