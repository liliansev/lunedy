import "server-only";
import { accesActif } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";

// Inscriptions d'une offre : règle unique, lue par la vitrine, le catalogue, l'achat (/acheter) et la synchronisation
// des liens de paiement (lib/offres.ts). Une offre se vend tant que sa date de fin d'inscription n'est pas passée et
// qu'il lui reste des places. Ses inscrits sont les élèves distincts qui ont un accès actif venu d'elle (Acces.offreId),
// achat ou participant ajouté depuis sa page : un élève qui reçoit plusieurs tags de l'offre n'occupe qu'une place.

export type EtatVentes = {
  ouvertes: boolean;
  // Raison de la fermeture : date passée, ou plus de place
  raison: "terminees" | "complet" | null;
  fin: Date | null;
  placesMax: number | null;
  inscrits: number;
  // Null sans limite de places
  placesRestantes: number | null;
};

export function etatDesVentes(
  { venteFin, placesMax }: { venteFin: Date | null; placesMax: number | null },
  inscrits: number,
  maintenant = new Date(),
): EtatVentes {
  const placesRestantes = placesMax === null ? null : Math.max(0, placesMax - inscrits);
  const raison = venteFin && venteFin <= maintenant ? "terminees" : placesRestantes === 0 ? "complet" : null;
  return { ouvertes: raison === null, raison, fin: venteFin, placesMax, inscrits, placesRestantes };
}

// Inscrits de plusieurs offres en une requête (toutes sans `ids`) : élèves distincts par offre. L'heure vient de Node,
// comme pour les requêtes Prisma : les dates sont stockées en UTC sans fuseau.
// Les comptes d'aperçu ne comptent pas : le miroir d'un élève (« Voir en tant que ») porte la copie de ses accès,
// offre comprise, et ne doit prendre aucune place.
export async function inscritsParOffre(maintenant = new Date(), ids?: string[]): Promise<Map<string, number>> {
  if (ids && !ids.length) return new Map();
  const lignes = await prisma.acces.groupBy({
    by: ["offreId", "userId"],
    where: { offreId: ids ? { in: ids } : { not: null }, ...accesActif(maintenant), user: SANS_APERCU },
  });
  const parOffre = new Map<string, number>();
  for (const { offreId } of lignes) if (offreId) parOffre.set(offreId, (parOffre.get(offreId) ?? 0) + 1);
  return parOffre;
}

// Inscrits d'une offre : élèves distincts qui y ont un accès actif.
export async function inscritsDeLOffre(offreId: string, maintenant = new Date()) {
  return (await inscritsParOffre(maintenant, [offreId])).get(offreId) ?? 0;
}

// État des inscriptions d'une offre, lu en base ; null si l'offre n'existe plus.
export async function lireEtatDesVentes(offreId: string, maintenant = new Date()): Promise<EtatVentes | null> {
  const [offre, inscrits] = await Promise.all([
    prisma.offre.findUnique({ where: { id: offreId }, select: { venteFin: true, placesMax: true } }),
    inscritsDeLOffre(offreId, maintenant),
  ]);
  return offre ? etatDesVentes(offre, inscrits, maintenant) : null;
}
