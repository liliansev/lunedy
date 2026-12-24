"use server";

import { after } from "next/server";
import { emailCorrectionAtelier } from "@/emails/correction-atelier";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettreLivrable } from "@/lib/declencheurs-automatisations";
import { envoyerEmail } from "@/lib/email";
import { utilisateurCourant } from "@/lib/session";
import { corrigerDepotSchema } from "@/lib/validations/atelier";
import { urlApp } from "@/lib/organisme/contexte";

type Resultat = { ok: true; donnees: null } | { ok: false; erreur: string };

// Retour individuel sur un dépôt : l'élève le voit dans l'atelier et le reçoit par e-mail.
export async function corrigerDepot(entree: { depotId: string; correction: string }): Promise<Resultat> {
  const v = corrigerDepotSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Retour invalide." };
  const admin = await utilisateurCourant();
  if (admin?.role !== "ADMIN") return { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." };
  const depot = await prisma.depotAtelier.findUnique({
    where: { id: v.data.depotId },
    select: {
      id: true,
      user: { select: { id: true, name: true, email: true } },
      lecon: { select: { id: true, slug: true, titre: true, module: { select: { formation: { select: { slug: true } } } } } },
    },
  });
  if (!depot) return { ok: false, erreur: "Ce livrable n’existe plus. Rechargez la page." };
  // Première correction seulement si le dépôt attend encore : deux onglets ou deux admins n'envoient pas deux e-mails.
  // Elle seule déclenche les automatisations « livrable corrigé » (lib/declencheurs-automatisations.ts), écrites avec
  // elle (leur échec ne l'annule pas) et appliquées après la réponse ; une retouche du retour ne les relance pas.
  const { premiere, evenements } = await prisma.$transaction(async (tx) => {
    const { count } = await tx.depotAtelier.updateMany({
      where: { id: depot.id, statut: "DEPOSE" },
      data: { statut: "CORRIGE", correction: v.data.correction, corrigeLe: new Date() },
    });
    if (count !== 1) {
      // Retouche d'un retour déjà envoyé : le texte change, aucun e-mail ne repart.
      await tx.depotAtelier.update({ where: { id: depot.id }, data: { correction: v.data.correction } });
      return { premiere: false, evenements: [] as string[] };
    }
    await tx.activite.create({ data: { userId: depot.user.id, type: "atelier.corrige", details: { leconId: depot.lecon.id, par: admin.email } } });
    return { premiere: true, evenements: await emettreLivrable(tx, { type: "LIVRABLE_CORRIGE", depotId: depot.id }) };
  });
  appliquerApresLaReponse(evenements, "ateliers");
  // Un e-mail à la première correction ; une retouche du retour ne renvoie rien.
  if (premiere) {
    const url = new URL(`/formations/${depot.lecon.module.formation.slug}/${depot.lecon.slug}`, urlApp()).toString();
    // « Léa a relu votre livrable… » : le prénom de l'admin qui relit, plutôt qu'un nom écrit en dur (E-77)
    const message = emailCorrectionAtelier({
      prenom: depot.user.name.split(" ")[0] || undefined,
      auteur: admin.nom.split(" ")[0] || undefined,
      lecon: depot.lecon.titre,
      correction: v.data.correction,
      url,
    });
    after(() => envoyerEmail({ a: depot.user.email, ...message }).catch((e) => console.error("[ateliers] e-mail de correction non envoyé", e)));
  }
  return { ok: true, donnees: null };
}
