"use server";

import * as facturation from "@/lib/facturation";
import { FICHES, OUTILS_PROPOSES } from "@/lib/facturation/outils";
import { utilisateurCourant } from "@/lib/session";
import { cleComplete, ibanSchema, relierSchema } from "@/lib/validations/facturation";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
const admin = async () => (await utilisateurCourant())?.role === "ADMIN";

export async function relierOutil(entree: unknown): Promise<Resultat<{ compteNom: string }>> {
  if (!(await admin())) return REFUS;
  const v = relierSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!OUTILS_PROPOSES.includes(v.data.outil)) return { ok: false, erreur: `${FICHES[v.data.outil].nom} n’est pas encore proposé.` };
  return facturation.relier(v.data.outil, cleComplete(v.data));
}

export async function choisirCompte(entree: unknown): Promise<Resultat> {
  if (!(await admin())) return REFUS;
  const v = ibanSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const fait = await facturation.choisirIban(v.data.iban);
  return fait ? { ok: true, donnees: null } : { ok: false, erreur: "Ce compte n’est plus proposé. Rechargez la page." };
}

export async function delierOutil(): Promise<Resultat> {
  if (!(await admin())) return REFUS;
  await facturation.delier();
  return { ok: true, donnees: null };
}
