import "server-only";
import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { ACTIVITE_RELANCE } from "@/lib/qualiopi/sessions";
import { facultatifsParJour, facultatifsDuJour } from "@/lib/quota-email";
import { guillemets } from "@/lib/typographie";
import { urlApp } from "@/lib/organisme/contexte";

// Prévention des abandons (Qualiopi, indicateur 12) : stagiaires en formation sans activité depuis JOURS_SANS_ACTIVITE
// jours (dernière visite d'une leçon, VisiteJour, ou dernier temps passé sur une leçon, TempsLecon), relance par e-mail
// et historique des relances. Chaque relance partie laisse l'activité `qualiopi.relance` sur la fiche du stagiaire :
// c'est la preuve demandée à l'audit.

export const JOURS_SANS_ACTIVITE = 7;
// Une relance par stagiaire et par session toutes les 24 h au plus
const ECART_RELANCES_MS = 24 * 3_600_000;
const JOUR = 86_400_000;

export type StagiaireARelancer = {
  inscriptionId: string;
  userId: string;
  nom: string;
  email: string;
  derniereActivite: Date | null;
  jours: number | null;
  derniereRelance: Date | null;
  adresseFictive: boolean;
};

// Stagiaires « en cours » : statut En formation, ou Inscrit une fois la session commencée (et pas encore finie)
export async function stagiairesSansActivite(sessionId: string, maintenant = new Date()): Promise<StagiaireARelancer[]> {
  const session = await prisma.sessionFormation.findUnique({ where: { id: sessionId }, select: { debut: true, fin: true } });
  if (!session) return [];
  const commencee = session.debut <= maintenant && session.fin >= maintenant;
  const inscriptions = await prisma.inscription.findMany({
    where: { sessionId, statut: commencee ? { in: ["EN_COURS", "INSCRIT"] } : "EN_COURS" },
    select: { id: true, userId: true, user: { select: { name: true, email: true } } },
  });
  const ids = inscriptions.map((i) => i.userId);
  if (!ids.length) return [];
  const [visites, temps, relances] = await Promise.all([
    prisma.visiteJour.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { jour: true } }),
    prisma.tempsLecon.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { updatedAt: true } }),
    prisma.activite.groupBy({
      by: ["userId"],
      where: { type: ACTIVITE_RELANCE, userId: { in: ids }, details: { path: ["sessionId"], equals: sessionId } },
      _max: { createdAt: true },
    }),
  ]);
  const visiteDe = new Map(visites.map((v) => [v.userId, v._max.jour]));
  const tempsDe = new Map(temps.map((t) => [t.userId, t._max.updatedAt]));
  const relanceDe = new Map(relances.map((r) => [r.userId, r._max.createdAt]));
  const limite = maintenant.getTime() - JOURS_SANS_ACTIVITE * JOUR;
  const lignes = inscriptions.map((i) => {
    const visite = visiteDe.get(i.userId) ?? null;
    // Une visite est notée au jour près (minuit UTC du jour de Paris) : elle compte jusqu'au bout de ce jour-là
    const finVisite = visite ? new Date(visite.getTime() + JOUR - 1) : null;
    const t = tempsDe.get(i.userId) ?? null;
    const derniere = finVisite && t ? (finVisite > t ? finVisite : t) : (finVisite ?? t);
    const stagiaire: StagiaireARelancer = {
      inscriptionId: i.id,
      userId: i.userId,
      nom: i.user.name,
      email: i.user.email,
      derniereActivite: derniere && visite && derniere === finVisite ? visite : derniere,
      jours: derniere ? Math.floor((maintenant.getTime() - derniere.getTime()) / JOUR) : null,
      derniereRelance: relanceDe.get(i.userId) ?? null,
      adresseFictive: adresseSansEnvoi(i.user.email),
    };
    return { stagiaire, instant: derniere?.getTime() ?? null };
  });
  return lignes
    .filter((l) => l.instant === null || l.instant < limite)
    .toSorted((a, b) => (a.instant ?? 0) - (b.instant ?? 0))
    .map((l) => l.stagiaire);
}

export function emailRelance({ prenom, formation, session, url }: { prenom?: string; formation: string; session: string; url: string }) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const titre = guillemets(formation);
  const sujet = fr(`Où en êtes-vous de la formation ${titre} ?`);
  const intro = `Nous n’avons pas vu passer d’activité sur votre formation ${titre} (session ${guillemets(session)}) depuis quelques jours.`;
  const suite = "Si quelque chose vous bloque (temps, difficulté, question technique), répondez simplement à ce message : l’équipe vous aidera à reprendre.";
  const pourquoi = "Vous recevez ce message parce que vous êtes inscrit à une session de formation.";
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.paragraphe(suite), bloc.bouton("Reprendre la formation", url)].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [fr(salut), fr(intro), fr(suite), `${fr("Reprendre la formation :")}\n${url}`, piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}

export type IssueRelance = { ok: true; email: string } | { ok: false; erreur: string };

// Relance un stagiaire par e-mail. Compte dans les e-mails facultatifs du jour (lib/quota-email.ts, 60 par jour) : la
// relance est réservée sous verrou (activité écrite avant l'envoi), puis effacée si Resend refuse.
export async function relancer(inscriptionId: string, par: string): Promise<IssueRelance> {
  const ins = await prisma.inscription.findUnique({
    where: { id: inscriptionId },
    select: {
      userId: true,
      sessionId: true,
      user: { select: { name: true, email: true } },
      session: { select: { nom: true, formation: { select: { titre: true, slug: true } } } },
    },
  });
  if (!ins) return { ok: false, erreur: "Ce stagiaire n’est plus inscrit. Rechargez la page." };
  if (adresseSansEnvoi(ins.user.email)) return { ok: false, erreur: "Adresse fictive (.invalid) : aucun e-mail ne peut partir." };

  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    const recente = await tx.activite.findFirst({
      where: {
        type: ACTIVITE_RELANCE,
        userId: ins.userId,
        createdAt: { gte: new Date(Date.now() - ECART_RELANCES_MS) },
        details: { path: ["sessionId"], equals: ins.sessionId },
      },
      select: { id: true },
    });
    if (recente) return "recente" as const;
    // Les relances comptent dans facultatifsDuJour (lib/quota-email.ts, activité « qualiopi.relance »)
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return "quota" as const;
    return (
      await tx.activite.create({
        data: { userId: ins.userId, type: ACTIVITE_RELANCE, details: { sessionId: ins.sessionId, inscriptionId, session: ins.session.nom, par } },
        select: { id: true },
      })
    ).id;
  });
  if (reservation === "recente") return { ok: false, erreur: "Ce stagiaire a déjà été relancé ces dernières 24 heures." };
  if (reservation === "quota") return { ok: false, erreur: "Le plafond des e-mails facultatifs du jour est atteint. Réessayez demain." };

  const prenom = ins.user.name.trim().split(/\s+/)[0] || undefined;
  const url = new URL(`/formations/${ins.session.formation.slug}`, urlApp()).toString();
  try {
    await envoyerEmail({
      a: ins.user.email,
      ...emailRelance({ prenom, formation: ins.session.formation.titre, session: ins.session.nom, url }),
      cleIdempotence: `qualiopi-relance/${reservation}`,
    });
  } catch (erreur) {
    await prisma.activite
      .delete({ where: { id: reservation } })
      .catch((e: unknown) => console.error("[qualiopi] relance réservée non effacée", reservation, e));
    console.error(`[qualiopi] relance non envoyée (inscription ${inscriptionId})`, erreur);
    return {
      ok: false,
      erreur:
        erreur instanceof ErreurEnvoi && erreur.temporaire
          ? "L’e-mail n’est pas parti (service d’envoi indisponible). Réessayez dans un instant."
          : "L’e-mail n’est pas parti.",
    };
  }
  return { ok: true, email: ins.user.email };
}
