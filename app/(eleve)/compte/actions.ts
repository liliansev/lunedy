"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { emailAvisChangementAdresse, emailCompteSupprime } from "@/emails/compte";
import { auth, demandeAdresse } from "@/lib/auth";
import { supprimerCompte } from "@/lib/compte";
import { prisma } from "@/lib/db";
import { lireReglages } from "@/lib/reglages";
import { envoyerEmail } from "@/lib/email";
import { nomReserve } from "@/lib/noms";
import { EMAILS_PAR_CHANGEMENT_ADRESSE, facultatifsParJour, facultatifsDuJour } from "@/lib/quota-email";
import { supprimerObjet } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";
import {
  type AdresseInput,
  adresseSchema,
  type PreferenceInput,
  preferenceSchema,
  type ProfilInput,
  profilSchema,
  type SuppressionInput,
  suppressionSchema,
} from "@/lib/validations/compte";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const SESSION = { ok: false as const, erreur: "Votre session a expiré. Reconnectez-vous." };
const prenomDe = (nom: string) => nom.split(" ")[0] || undefined;

// Un élève ne prend pas le nom de l'équipe (lib/noms.ts) ; l'équipe, elle, garde le sien.
async function nomRefuse(nom: string, role: string) {
  if (role === "ADMIN") return false;
  const equipe = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { name: true } });
  return nomReserve(
    nom,
    equipe.map((u) => u.name),
  );
}
const NOM_RESERVE = { ok: false as const, erreur: "Ce nom est réservé à l’équipe. Choisissez le vôtre." };

// Profil imprimé sur les attestations : nom, entreprise et adresse postale en un seul envoi, depuis « Mon compte » ou
// la carte de l'accueil. Un nouveau nom laisse la même trace qu'avant (« eleve.renomme »).
export async function enregistrerProfil(entree: ProfilInput): Promise<Resultat<{ nom: string; societe: string | null; adresse: string | null }>> {
  const v = profilSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Ces informations ne sont pas valides." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { nom, societe, adresse } = v.data;
  const renomme = nom !== utilisateur.nom;
  try {
    if (renomme && (await nomRefuse(nom, utilisateur.role))) return NOM_RESERVE;
    await prisma.$transaction([
      prisma.user.update({ where: { id: utilisateur.id }, data: { name: nom, societe, adressePostale: adresse, profilConfirmeLe: new Date() } }),
      ...(renomme
        ? [
            prisma.activite.create({
              data: { userId: utilisateur.id, type: "eleve.renomme", details: { avant: utilisateur.nom, apres: nom, par: utilisateur.email } },
            }),
          ]
        : []),
    ]);
  } catch (erreur) {
    console.error(`[compte] profil non enregistré (${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Votre profil n’a pas été enregistré. Réessayez dans un instant." };
  }
  return { ok: true, donnees: { nom, societe, adresse } };
}

// « Plus tard » sur la carte de l'accueil : elle ne revient plus (le profil reste modifiable dans « Mon compte »).
export async function passerProfil(): Promise<Resultat> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  try {
    await prisma.user.update({ where: { id: utilisateur.id }, data: { profilConfirmeLe: new Date() } });
  } catch (erreur) {
    console.error(`[compte] carte de profil non fermée (${utilisateur.id})`, erreur);
    return { ok: false, erreur: "La carte n’a pas pu être fermée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}

// Au plus 3 demandes par heure et par élève ; leurs e-mails comptent parmi les facultatifs du jour (lib/quota-email.ts),
// pour qu'un élève ne puisse ni épuiser le quota Resend des liens de connexion ni écrire en masse à des tiers.
const ADRESSES_PAR_HEURE = 3;

// Le lien part à la nouvelle adresse, envoyé par l'action pour savoir s'il est vraiment parti (lib/auth.ts,
// demandeAdresse) ; l'adresse actuelle est prévenue. Une adresse déjà prise par un autre compte ne reçoit rien, sans
// que la réponse le révèle (comportement de Better-Auth).
export async function changerAdresse(entree: AdresseInput): Promise<Resultat<{ email: string }>> {
  const v = adresseSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Cette adresse n’est pas valide." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { email } = v.data;
  if (email === utilisateur.email.toLowerCase()) return { ok: false, erreur: "C’est déjà l’adresse de votre compte." };
  try {
    const recentes = await prisma.activite.count({
      where: { userId: utilisateur.id, type: "compte.adresse_demandee", createdAt: { gt: new Date(Date.now() - 60 * 60_000) } },
    });
    if (recentes >= ADRESSES_PAR_HEURE) {
      return { ok: false, erreur: "Vous avez demandé plusieurs changements d’adresse à la suite. Réessayez dans une heure." };
    }
    if ((await facultatifsDuJour()) + EMAILS_PAR_CHANGEMENT_ADRESSE > facultatifsParJour()) {
      const { contact } = await lireReglages();
      return { ok: false, erreur: `Trop d’e-mails sont partis aujourd’hui. Réessayez demain, ou écrivez-nous à ${contact}.` };
    }
    await prisma.activite.create({ data: { userId: utilisateur.id, type: "compte.adresse_demandee", details: { adresse: email } } });
    const demande: { message?: Parameters<typeof envoyerEmail>[0] } = {};
    await demandeAdresse.run(demande, async () => {
      await auth.api.changeEmail({ body: { newEmail: email, callbackURL: "/compte?adresse=changee" }, headers: await headers() });
    });
    if (demande.message) await envoyerEmail(demande.message);
  } catch (erreur) {
    console.error(`[compte] lien de changement d'adresse non envoyé (${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Le lien de confirmation n’est pas parti. Réessayez dans un instant." };
  }
  after(() =>
    envoyerEmail({ a: utilisateur.email, ...emailAvisChangementAdresse({ prenom: prenomDe(utilisateur.nom), adresse: email }) }).catch((erreur) =>
      console.error(`[compte] avis de changement d'adresse non envoyé (${utilisateur.id})`, erreur),
    ),
  );
  return { ok: true, donnees: { email } };
}

// Préférences (« Mon compte ») : chaque interrupteur s'enregistre seul, dès qu'on le bascule.
export async function modifierPreference(entree: PreferenceInput): Promise<Resultat<PreferenceInput>> {
  const v = preferenceSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Réglage inconnu." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { cle, valeur } = v.data;
  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id: utilisateur.id }, data: { [cle]: valeur } }),
      prisma.activite.create({ data: { userId: utilisateur.id, type: "compte.preference", details: { [cle]: valeur, par: "compte" } } }),
    ]);
  } catch (erreur) {
    console.error(`[compte] préférence non enregistrée (${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Ce réglage n’a pas été enregistré. Réessayez dans un instant." };
  }
  return { ok: true, donnees: { cle, valeur } };
}

const REFUS_SUPPRESSION = {
  introuvable: "Ce compte n’existe plus. Rechargez la page.",
  admin: "Le compte de l’équipe ne se supprime pas depuis l’espace élève.",
  formateur: "Votre compte de formateur se supprime par l’organisme de formation. Écrivez-lui pour le demander.",
  jury: "Votre compte de juré se supprime par l’organisme de formation : les grilles que vous avez signées sont des preuves qu’il conserve. Écrivez-lui pour le demander.",
  formation:
    "Vous avez suivi une session de formation : l’organisme doit conserver vos émargements et vos évaluations. Écrivez-lui pour demander la suppression de votre compte.",
  abonnement: "Votre abonnement est toujours en cours. Résiliez-le d’abord depuis « Factures et abonnement », puis revenez ici.",
} as const;

// `factures` : chez qui l'ancien élève retrouve ses factures (lib/compte.ts), pour la page d'au revoir.
export async function supprimerMonCompte(entree: SuppressionInput): Promise<Resultat<{ factures: "creem" | "stripe" | "deux" | null }>> {
  const v = suppressionSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Recopiez votre adresse e-mail pour confirmer." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  if (v.data.confirmation !== utilisateur.email.toLowerCase()) return { ok: false, erreur: "Ce n’est pas l’adresse de votre compte." };

  // Le cookie de session est lu avant la suppression, qui efface la session avec le compte.
  const entetes = await headers();
  let issue: Awaited<ReturnType<typeof supprimerCompte>>;
  try {
    issue = await supprimerCompte(utilisateur.id);
  } catch (erreur) {
    console.error(`[compte] suppression impossible (${utilisateur.id})`, erreur);
    return { ok: false, erreur: "La suppression n’a pas abouti. Réessayez dans un instant ; si cela continue, écrivez-nous." };
  }
  if (!issue.ok) return { ok: false, erreur: REFUS_SUPPRESSION[issue.raison] };
  console.info(`[compte] compte supprimé par son titulaire (${utilisateur.id})`);

  // Le cookie du navigateur est retiré ; la session n'existe déjà plus, un échec ici ne change rien.
  await auth.api.signOut({ headers: entetes }).catch(() => undefined);
  const { fichiers, factures } = issue;
  after(async () => {
    // Dépôts d'atelier et captures des commentaires ; un fichier qui résiste reste nommé dans les journaux.
    await Promise.all(fichiers.map((f) => supprimerObjet(f).catch((erreur) => console.error(`[compte] fichier non effacé de R2 : ${f}`, erreur))));
    await envoyerEmail({ a: utilisateur.email, ...emailCompteSupprime({ prenom: prenomDe(utilisateur.nom) }) }).catch((erreur) =>
      console.error(`[compte] e-mail de suppression non envoyé (${utilisateur.id})`, erreur),
    );
  });
  return { ok: true, donnees: { factures: factures.creem ? (factures.stripe ? "deux" : "creem") : factures.stripe ? "stripe" : null } };
}
