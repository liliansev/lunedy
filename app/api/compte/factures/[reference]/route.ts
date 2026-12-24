import { NextResponse } from "next/server";
import { z } from "zod";
import { lienPortail, PORTAIL_CREEM } from "@/lib/compte";
import { clientDuPaiement, lienEspaceClient } from "@/lib/creem";
import { achatDeLEleve, paiementCreem } from "@/lib/documents-eleve";
import { utilisateurCourant } from "@/lib/session";

const referenceSchema = z.string().regex(/^[A-Za-z0-9_-]{3,200}$/);

const texte = (message: string, status: number) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

// « Facture » d'un achat (Mon compte, section Factures) : mène l'élève à l'espace de facturation du prestataire qui a encaissé.
// Achat chez Creem : un lien d'espace client propre à l'acheteur (POST /v1/customers/billing), qui ouvre ses commandes
// sans nouvelle connexion ; il y télécharge sa facture et peut y ajouter le nom et l'adresse d'une société. Creem en
// panne, ou acheteur introuvable : la page de connexion de l'espace client (lien envoyé par e-mail). Achat chez Stripe :
// le portail de la marque, adresse préremplie. Seul l'élève à qui l'achat a ouvert un accès obtient le lien.
export async function GET(_request: Request, { params }: RouteContext<"/api/compte/factures/[reference]">) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return NextResponse.redirect(new URL("/connexion?suite=/compte", _request.url), 303);
  const reference = referenceSchema.safeParse((await params).reference);
  if (!reference.success) return texte("Achat introuvable.", 404);
  const achat = await achatDeLEleve(utilisateur.id, reference.data);
  if (!achat) return texte("Achat introuvable.", 404);

  const aller = (url: string) => NextResponse.redirect(url, { status: 303, headers: { "cache-control": "no-store" } });
  if (achat.fournisseur === "creem") {
    const paiement = await paiementCreem(reference.data, achat.test);
    const client = paiement ? clientDuPaiement(paiement) : null;
    if (client) {
      try {
        return aller(await lienEspaceClient(client, achat.test));
      } catch (erreur) {
        console.warn("[documents] lien d’espace client Creem refusé", reference.data, erreur instanceof Error ? erreur.message : erreur);
      }
    }
    return aller(PORTAIL_CREEM);
  }
  const portail = lienPortail(utilisateur.email);
  return portail ? aller(portail) : texte("Aucun espace de facturation pour cet achat. Écrivez-nous, nous vous enverrons la facture.", 404);
}
