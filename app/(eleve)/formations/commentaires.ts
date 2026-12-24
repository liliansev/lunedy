"use server";

import { after } from "next/server";
import { emailNotificationCommentaire } from "@/emails/notification-commentaire";
import { DELAI_RESTAURATION_MS, menageImages, personnesMentionnables, quand, urlImage, type CommentaireAffiche } from "@/lib/commentaires";
import { entetesDesabonnement, lienDesabonnement } from "@/lib/compte";
import { REFUS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettreQuestionPosee } from "@/lib/declencheurs-automatisations";
import { envoyerEmail } from "@/lib/email";
import { peutSuivreLecon } from "@/lib/formation";
import { facultatifsParJour, facultatifsDuJour } from "@/lib/quota-email";
import { utilisateurCourant } from "@/lib/session";
import { mentionsDans, supprimerCommentaireSchema } from "@/lib/validations/commentaires";
import { publierAvecImagesSchema, VIE_IMAGE_NON_PUBLIEE_MS, type PublierAvecImagesInput } from "@/lib/validations/commentaires-images";
import { urlApp } from "@/lib/organisme/contexte";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const SESSION = { ok: false as const, erreur: "Votre session a expiré. Reconnectez-vous." };
// Au-delà, on demande de patienter : un double clic ou un script ne remplit pas le fil.
const PAR_MINUTE = 5;
// Les e-mails de notification partagent le quota Resend (100 par jour) avec les liens de connexion et les rappels de lives :
// ils s'arrêtent bien avant (lib/quota-email.ts), pour que personne ne soit privé de connexion.
const MENTIONS_NOTIFIEES = 3;
const PAUSE_PAR_PERSONNE = 30 * 60_000;

type Refus = { ok: false; erreur: string };
const refus = (erreur: string): Refus => ({ ok: false, erreur });

export async function publierCommentaire(entree: PublierAvecImagesInput): Promise<Resultat<CommentaireAffiche>> {
  const v = publierAvecImagesSchema.safeParse(entree);
  if (!v.success) return refus(v.error.issues[0]?.message ?? "Message invalide.");
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  // Compte d'aperçu d'un admin (lib/apercu.ts) : rien de public, ni question ni réponse.
  if (utilisateur.apercu) return refus(REFUS_APERCU.commentaire);
  const { leconId, texte, images } = v.data;
  const lecon = await peutSuivreLecon(utilisateur, leconId);
  if (!lecon) return refus("Cette leçon n’est pas accessible.");

  // Une réponse s'accroche toujours au commentaire de premier niveau : un seul niveau de réponses.
  // userId vide : l'auteur a supprimé son compte, personne à prévenir
  let parent: { id: string; userId: string | null; supprime: boolean } | null = null;
  if (v.data.parentId) {
    const trouve = await prisma.commentaire.findFirst({
      where: { id: v.data.parentId, leconId, supprimeLe: null },
      select: { id: true, userId: true, parent: { select: { id: true, userId: true, supprimeLe: true } } },
    });
    if (!trouve) return refus("Ce message a été supprimé entre-temps. Rechargez la page.");
    parent = trouve.parent
      ? { id: trouve.parent.id, userId: trouve.parent.userId, supprime: trouve.parent.supprimeLe !== null }
      : { id: trouve.id, userId: trouve.userId, supprime: false };
  }
  const secondes = !parent && lecon.type === "VIDEO" ? v.data.secondes : null;
  const mentionnes = mentionsDans(texte, await personnesMentionnables(leconId)).filter((p) => p.id !== utilisateur.id);

  // Sous verrou par personne : la limite de débit et le doublon tiennent même avec des envois simultanés.
  const cree = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commentaires:${utilisateur.id}`}))`;
    const recents = await tx.commentaire.findMany({
      where: { userId: utilisateur.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
      select: { leconId: true, texte: true, createdAt: true },
    });
    if (recents.length >= PAR_MINUTE) return refus("Vous avez publié plusieurs messages à la suite. Patientez une minute avant de réessayer.");
    if (recents.some((r) => r.leconId === leconId && r.texte === texte && r.createdAt.getTime() > Date.now() - 30_000)) {
      return refus("Ce message vient d’être publié.");
    }
    // Captures : seulement celles de l'auteur, envoyées depuis moins de 24 h et pas encore publiées (le verrou empêche
    // de rattacher deux fois la même).
    const captures = images.length
      ? await tx.imageCommentaire.findMany({
          where: { id: { in: images }, userId: utilisateur.id, commentaireId: null, createdAt: { gt: new Date(Date.now() - VIE_IMAGE_NON_PUBLIEE_MS) } },
          select: { id: true, largeur: true, hauteur: true },
        })
      : [];
    if (captures.length !== images.length) return refus("Une capture a expiré ou a déjà été publiée. Retirez-la, puis ajoutez-la de nouveau.");
    const c = await tx.commentaire.create({
      data: {
        leconId,
        userId: utilisateur.id,
        parentId: parent?.id ?? null,
        texte,
        secondes,
        equipe: utilisateur.role === "ADMIN",
        mentions: { create: mentionnes.map((p) => ({ userId: p.id })) },
      },
      select: { id: true, createdAt: true },
    });
    // Automatisations « question posée » (lib/declencheurs-automatisations.ts) : la fonction ne retient que le premier
    // message d'un fil écrit par un élève ; écrites avec lui (leur échec ne l'annule pas), appliquées après la réponse.
    const evenements = await emettreQuestionPosee(tx, { commentaireId: c.id });
    if (captures.length) await tx.imageCommentaire.updateMany({ where: { id: { in: images } }, data: { commentaireId: c.id } });
    await tx.activite.create({
      data: {
        userId: utilisateur.id,
        type: "commentaire.publie",
        details: { leconId, commentaireId: c.id, reponse: parent !== null, captures: captures.length },
      },
    });
    // Dans l'ordre où l'élève les a jointes
    const ordre = new Map(images.map((id, i) => [id, i]));
    return { ok: true as const, ...c, evenements, captures: captures.toSorted((a, b) => ordre.get(a.id)! - ordre.get(b.id)!) };
  });
  if (!cree.ok) return cree;
  appliquerApresLaReponse(cree.evenements, "commentaires");

  // La personne à qui l'on répond et les premières personnes mentionnées reçoivent un e-mail, après la réponse.
  const destinataires = new Map<string, "reponse" | "mention">();
  for (const p of mentionnes.slice(0, MENTIONS_NOTIFIEES)) destinataires.set(p.id, "mention");
  if (parent?.userId && !parent.supprime && parent.userId !== utilisateur.id) destinataires.set(parent.userId, "reponse");
  if (destinataires.size) {
    after(() =>
      notifier({ commentaireId: cree.id, leconId, auteur: utilisateur.nom, texte, captures: cree.captures.length, destinataires }).catch((erreur) =>
        console.error("[commentaires] notification impossible", erreur),
      ),
    );
  }

  return {
    ok: true,
    donnees: {
      id: cree.id,
      auteur: { id: utilisateur.id, nom: utilisateur.nom },
      equipe: utilisateur.role === "ADMIN",
      texte,
      supprime: false,
      secondes,
      date: cree.createdAt.toISOString(),
      quand: quand(cree.createdAt),
      peutSupprimer: true,
      reponses: [],
      images: cree.captures.map((i) => ({ ...i, url: urlImage(i.id) })),
      mentions: mentionnes.map((p) => p.nom),
    },
  };
}

// Un e-mail à la fois, journalisé chez le destinataire : la pause par personne et le plafond du jour
// se lisent dans le journal d'activité. Qui a coupé ces e-mails (« Mon compte », ou le lien de l'e-mail) n'en reçoit plus.
async function notifier({
  commentaireId,
  leconId,
  auteur,
  texte,
  captures,
  destinataires,
}: {
  commentaireId: string;
  leconId: string;
  auteur: string;
  texte: string;
  captures: number;
  destinataires: Map<string, "reponse" | "mention">;
}) {
  const [lecon, personnes] = await Promise.all([
    prisma.lecon.findUnique({ where: { id: leconId }, select: { slug: true, titre: true, module: { select: { formation: { select: { slug: true } } } } } }),
    prisma.user.findMany({
      where: { id: { in: [...destinataires.keys()] }, notifCommentaires: true },
      select: { id: true, email: true, name: true, role: true },
    }),
  ]);
  if (!lecon) return;
  const url = new URL(`/formations/${lecon.module.formation.slug}/${lecon.slug}#commentaire-${commentaireId}`, urlApp()).toString();

  for (const p of personnes) {
    if ((await facultatifsDuJour()) >= facultatifsParJour()) {
      console.warn(`[commentaires] plafond de ${facultatifsParJour()} e-mails facultatifs du jour atteint : les notifications suivantes ne partent pas.`);
      return;
    }
    // Plus d'accès à la leçon (remboursement, leçon dépubliée) : pas d'extrait.
    if (!(await peutSuivreLecon({ id: p.id, role: p.role === "ADMIN" ? "ADMIN" : "ELEVE" }, leconId))) continue;
    const recente = await prisma.activite.count({
      where: {
        userId: p.id,
        type: "notification.commentaire",
        createdAt: { gt: new Date(Date.now() - PAUSE_PAR_PERSONNE) },
        details: { path: ["leconId"], equals: leconId },
      },
    });
    if (recente) continue;
    try {
      // Salué par son prénom, comme dans les autres e-mails (E-77)
      const prenom = p.name.split(" ")[0] || undefined;
      const message = emailNotificationCommentaire({
        auteur,
        raison: destinataires.get(p.id)!,
        lecon: lecon.titre,
        extrait: texte,
        captures,
        url,
        desabonnement: lienDesabonnement(p.id),
        prenom,
      });
      await envoyerEmail({ a: p.email, ...message, entetes: entetesDesabonnement(p.id) });
      await prisma.activite.create({ data: { userId: p.id, type: "notification.commentaire", details: { leconId, commentaireId } } });
    } catch (erreur) {
      console.error("[commentaires] e-mail non envoyé", erreur);
    }
  }
}

// L'auteur supprime son message ; l'administration peut supprimer n'importe lequel. Le texte reste en base.
export async function supprimerCommentaire(entree: { id: string }): Promise<Resultat> {
  const v = supprimerCommentaireSchema.safeParse(entree);
  if (!v.success) return refus("Commentaire introuvable.");
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { count } = await prisma.commentaire.updateMany({
    where: { id: v.data.id, supprimeLe: null, ...(utilisateur.role === "ADMIN" ? {} : { userId: utilisateur.id }) },
    // Qui a supprimé : l'élève ne rétablit ensuite que ce qu'il a supprimé lui-même (R-ELE-6).
    data: { supprimeLe: new Date(), supprimeParId: utilisateur.id },
  });
  if (!count) return refus("Ce message a déjà été supprimé, ou il n’est pas le vôtre.");
  // Ses captures restent le temps du rétablissement ; celles des messages supprimés plus tôt sont effacées maintenant.
  after(() => menageImages(utilisateur.id).catch((erreur) => console.error("[commentaires] ménage des captures impossible", erreur)));
  return { ok: true, donnees: null };
}

// « Annuler » après une suppression : le message revient tel quel, captures comprises, s'il a été supprimé il y a moins
// de 15 minutes (après, ses captures sont effacées : lib/commentaires.ts, menageImages). Un élève ne rétablit que ce
// qu'il a supprimé lui-même, jamais un message retiré par la modération ; l'administration rétablit n'importe lequel.
// Aucune notification ne repart.
export async function restaurerCommentaire(entree: { id: string }): Promise<Resultat> {
  const v = supprimerCommentaireSchema.safeParse(entree);
  if (!v.success) return refus("Commentaire introuvable.");
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { count } = await prisma.commentaire.updateMany({
    where: {
      id: v.data.id,
      supprimeLe: { gt: new Date(Date.now() - DELAI_RESTAURATION_MS) },
      ...(utilisateur.role === "ADMIN" ? {} : { userId: utilisateur.id, supprimeParId: utilisateur.id }),
    },
    data: { supprimeLe: null, supprimeParId: null },
  });
  if (!count) return refus("Ce message ne peut plus être rétabli.");
  return { ok: true, donnees: null };
}
