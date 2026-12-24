import "server-only";
import { after } from "next/server";
import { env } from "@/lib/env";

// Revenus DataFast des ventes Creem. DataFast n'a pas d'intégration Creem : le paiement lui est déclaré par son API
// (POST https://datafa.st/api/v1/payments). Le site de vente pose deux métadonnées sur la session de paiement (lien
// Creem `?metadata[…]=`) : `datafast_site`, l'identifiant DataFast du site (dfid_…), et `datafast_visitor_id`, le
// visiteur, lu dans le cookie de DataFast. La clé d'API d'un site est dans DATAFAST_CLES (`dfid_a=df_x,dfid_b=df_y`) ;
// un site sans clé, ou un achat sans `datafast_site` (vitrine du LMS), n'envoie rien.
export function clesDataFast(valeur = env.DATAFAST_CLES): Map<string, string> {
  const cles = new Map<string, string>();
  for (const paire of (valeur ?? "").split(",")) {
    const [site, cle] = paire.split("=").map((s) => s.trim());
    if (site && cle) cles.set(site, cle);
  }
  return cles;
}

export type PaiementDataFast = {
  site: string | null;
  visiteur: string | null;
  montantCentimes: number;
  devise: string;
  transaction: string;
  email?: string;
  renouvellement?: boolean;
};

const VISITEUR = /^[A-Za-z0-9_-]{8,128}$/;

// Le corps envoyé à DataFast, ou null quand ce paiement ne lui est pas déclaré.
export function corpsDataFast(p: PaiementDataFast, cles = clesDataFast()): { cle: string; corps: Record<string, unknown> } | null {
  const cle = p.site ? cles.get(p.site) : undefined;
  if (!cle || !Number.isFinite(p.montantCentimes) || p.montantCentimes < 0) return null;
  return {
    cle,
    corps: {
      amount: p.montantCentimes / 100,
      currency: p.devise.toUpperCase(),
      transaction_id: p.transaction,
      ...(p.visiteur && VISITEUR.test(p.visiteur) ? { datafast_visitor_id: p.visiteur } : {}),
      ...(p.email ? { email: p.email } : {}),
      ...(p.renouvellement ? { renewal: true } : {}),
    },
  };
}

// Après la réponse du webhook : un échec est journalisé et n'empêche rien (DataFast dédoublonne sur transaction_id).
export function declarerPaiementDataFast(p: PaiementDataFast) {
  const envoi = corpsDataFast(p);
  if (!envoi) return;
  const lancer = async () => {
    try {
      const reponse = await fetch("https://datafa.st/api/v1/payments", {
        method: "POST",
        headers: { Authorization: `Bearer ${envoi.cle}`, "Content-Type": "application/json" },
        body: JSON.stringify(envoi.corps),
        signal: AbortSignal.timeout(5000),
      });
      if (!reponse.ok) console.error("[datafast] paiement refusé", p.transaction, reponse.status, (await reponse.text()).slice(0, 300));
    } catch (erreur) {
      console.error("[datafast] paiement non déclaré", p.transaction, erreur);
    }
  };
  try {
    after(lancer);
  } catch {
    void lancer();
  }
}
