"use server";

import { revalidatePath } from "next/cache";
import { emailMessageEquipe } from "@/emails/message-equipe";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { facultatifsParJour, libererEmailAutomatisation, reserverEmailEquipe } from "@/lib/quota-email";
import { utilisateurCourant } from "@/lib/session";
import { type EcrireEleveInput, ecrireEleveSchema, MESSAGE_EMAIL_MAX, OBJET_EMAIL_MAX } from "@/lib/validations/eleves";

// « Écrire à l'élève » (menu « … » de sa fiche) : un e-mail de l'équipe à un élève, envoyé par Resend avec le gabarit
// commun (emails/message-equipe.ts). Aperçu rendu par le serveur, essai à l'administrateur, puis envoi. Chaque envoi est
// réservé dans les e-mails facultatifs du jour (lib/quota-email.ts), pour que les liens de connexion passent toujours, et
// noté sur la fiche (activité `email.equipe`, objet seulement : le message reste dans la boîte de l'élève).

type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const prenomDe = (nom: string) => nom.trim().split(/\s+/)[0] || undefined;

async function estAdmin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

// Rendu réel de l'e-mail, au prénom de l'élève, pour l'aperçu de la fenêtre (iframe isolée).
export async function apercuEmailEleve(entree: { userId: string; objet: string; message: string }): Promise<Resultat<{ sujet: string; html: string }>> {
  if (!(await estAdmin())) return REFUS;
  const { userId, objet, message } = entree;
  if (typeof objet !== "string" || typeof message !== "string" || objet.length > OBJET_EMAIL_MAX || message.length > MESSAGE_EMAIL_MAX)
    return { ok: false, erreur: "Texte trop long pour l’aperçu." };
  const eleve = typeof userId === "string" ? await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }) : null;
  if (!eleve) return { ok: false, erreur: "Cet élève n’existe plus. Rechargez la page." };
  const { sujet, html } = emailMessageEquipe({
    objet: objet.trim() || "Objet de l’e-mail",
    message: message.trim() || "Votre message apparaîtra ici.",
    prenom: prenomDe(eleve.name),
  });
  return { ok: true, donnees: { sujet, html } };
}

// Envoi (ou essai à l'administrateur). Refusé sans réserve possible dans le quota du jour, et vers une adresse en .invalid
// (compte d'aperçu, élève fictif), qui ne reçoit jamais rien.
export async function ecrireEleve(entree: EcrireEleveInput): Promise<Resultat<{ a: string; essai: boolean }>> {
  const verifie = ecrireEleveSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: verifie.error.issues[0]?.message ?? "Saisie invalide." };
  const { userId, objet, message, essai } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (!eleve) return { ok: false, erreur: "Cet élève n’existe plus. Rechargez la page." };
  const a = essai ? admin.email : eleve.email;
  if (adresseSansEnvoi(a)) return { ok: false, erreur: "Aucun e-mail ne part vers une adresse en .invalid (compte d’aperçu ou élève fictif)." };

  const reservation = await reserverEmailEquipe(essai ? admin.id : userId, { objet, a, par: admin.email, essai });
  if (!reservation)
    return {
      ok: false,
      erreur: `Plafond du jour atteint (${facultatifsParJour()} e-mails hors connexion) : le reste est gardé pour les liens de connexion. Réessayez demain, ou écrivez depuis votre messagerie.`,
    };

  try {
    await envoyerEmail({ a, ...emailMessageEquipe({ objet, message, prenom: prenomDe(eleve.name) }), cleIdempotence: `equipe/${reservation}` });
  } catch (erreur) {
    await libererEmailAutomatisation(reservation);
    if (erreur instanceof ErreurEnvoi) {
      console.error(`[email] « Écrire à l’élève » refusé par Resend (${erreur.code}) : ${erreur.detail}`);
      return {
        ok: false,
        erreur: erreur.temporaire
          ? "Resend n’a pas pris l’e-mail pour le moment. Réessayez dans quelques minutes."
          : `Resend a refusé l’e-mail (${erreur.code}). Rien n’est parti.`,
      };
    }
    throw erreur;
  }
  if (!essai) revalidatePath(`/admin/eleves/${userId}`);
  return { ok: true, donnees: { a, essai } };
}
