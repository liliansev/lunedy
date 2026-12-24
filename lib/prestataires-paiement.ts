import "server-only";
import { creemActif } from "@/lib/creem";
import { prisma } from "@/lib/db";

// Qui encaisse les ventes de la plateforme, pour les textes qui doivent le dire (CGV, politique de confidentialité).
// Creem dès que la clé est réglée (toute nouvelle formule s'y vend, lib/creem.ts) ou qu'une formule en vente y est ;
// Stripe tant qu'une formule en vente y reste, ou quand Creem n'est pas là. Les offres de test (clé de test) et les
// offres archivées ne comptent pas. Le Lab et ses abonnements Stripe se disent à part (marque.lab).
export async function prestatairesPaiement(): Promise<{ creem: boolean; stripe: boolean }> {
  const formules = await prisma.formule.findMany({
    where: { enVente: true, offre: { archiveeLe: null, creemTest: false } },
    distinct: ["fournisseur"],
    select: { fournisseur: true },
  });
  const vendus = new Set(formules.map((f) => f.fournisseur));
  const creem = creemActif() || vendus.has("CREEM");
  return { creem, stripe: !creem || vendus.has("STRIPE") };
}
