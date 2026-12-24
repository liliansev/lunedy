import "server-only";
import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { prisma } from "@/lib/db";
import { envoyerEmail } from "@/lib/email";
import { fonctionActiveEnBase } from "@/lib/fonctions";
import { DELAI_FROID_JOURS, lienQuestionnaire } from "@/lib/qualiopi/parcours";
import { questionnairePour } from "@/lib/qualiopi/questionnaires";
import { facultatifsParJour, facultatifsDuJour } from "@/lib/quota-email";
import { guillemets } from "@/lib/typographie";
import { urlApp } from "@/lib/organisme/contexte";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Satisfaction à froid (Qualiopi, indicateur 30) : 90 jours après la fin de sa session, chaque stagiaire qui a terminé
// reçoit un e-mail qui l'invite à remplir le questionnaire à froid (actif, propre à la formation ou commun). L'envoi est
// réservé sous verrou (`froidEnvoyeLe` posé et activité `qualiopi.froid` écrite avant l'appel à Resend, comptée dans les
// e-mails facultatifs du jour), puis défait si Resend refuse : le tour suivant réessaie. Tour d'une heure, 10 envois au
// plus par tour ; quota du jour atteint : la suite attend le lendemain. Aucun envoi aux adresses en .invalid.

export const ACTIVITE_FROID = "qualiopi.froid";
const PAR_TOUR = 10;
const TOUR_MS = 60 * 60_000;

export function emailFroid({ prenom, formation, url }: { prenom?: string; formation: string; url: string }) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const titre = guillemets(formation);
  const sujet = fr(`Trois mois après la formation ${titre}, votre avis`);
  const intro = `Vous avez suivi la formation ${titre} il y a environ trois mois. Qu’en avez-vous mis en pratique ?`;
  const suite = "Ce court questionnaire (deux minutes) nous aide à améliorer nos formations pour les prochains stagiaires.";
  const pourquoi = "Vous recevez ce message une seule fois, parce que vous avez suivi une session de formation.";
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.paragraphe(suite), bloc.bouton("Donner mon avis", url)].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [fr(salut), fr(intro), fr(suite), `${fr("Donner mon avis :")}\n${url}`, piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}

export async function envoyerQuestionnairesFroid(maintenant = new Date()) {
  // Qualiopi coupé dans les réglages (Fonctions) : rien ne part ; les envois attendent qu’on le rallume.
  if (!(await fonctionActiveEnBase("qualiopi"))) return;
  const limite = new Date(maintenant.getTime() - DELAI_FROID_JOURS * 86_400_000);
  const candidates = await prisma.inscription.findMany({
    where: { statut: "TERMINEE", froidEnvoyeLe: null, session: { fin: { lte: limite } }, user: { email: { not: { endsWith: ".invalid" } } } },
    orderBy: { session: { fin: "asc" } },
    take: PAR_TOUR,
    select: {
      id: true,
      userId: true,
      user: { select: { name: true, email: true } },
      session: { select: { formationId: true, formation: { select: { titre: true } } } },
    },
  });
  let envoyes = 0;
  for (const ins of candidates) {
    const questionnaire = await questionnairePour(ins.session.formationId, "SATISFACTION_FROID");
    if (!questionnaire) continue;
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
      if ((await facultatifsDuJour()) >= facultatifsParJour()) return "quota" as const;
      const { count } = await tx.inscription.updateMany({ where: { id: ins.id, froidEnvoyeLe: null }, data: { froidEnvoyeLe: maintenant } });
      if (!count) return null;
      return (await tx.activite.create({ data: { userId: ins.userId, type: ACTIVITE_FROID, details: { inscriptionId: ins.id } }, select: { id: true } })).id;
    });
    if (reservation === "quota") break;
    if (!reservation) continue;
    const prenom = ins.user.name.trim().split(/\s+/)[0] || undefined;
    const url = new URL(lienQuestionnaire(ins.id, "SATISFACTION_FROID", "UNIQUE"), urlApp()).toString();
    try {
      await envoyerEmail({
        a: ins.user.email,
        ...emailFroid({ prenom, formation: ins.session.formation.titre, url }),
        cleIdempotence: `qualiopi-froid/${ins.id}`,
      });
      envoyes += 1;
    } catch (erreur) {
      console.error(`[qualiopi] questionnaire à froid non envoyé (inscription ${ins.id}), nouvel essai au prochain tour`, erreur);
      await prisma
        .$transaction([
          prisma.inscription.update({ where: { id: ins.id }, data: { froidEnvoyeLe: null } }),
          prisma.activite.delete({ where: { id: reservation } }),
        ])
        .catch((e: unknown) => console.error(`[qualiopi] réservation à froid non défaite (inscription ${ins.id})`, e));
    }
  }
  return envoyes;
}

let demarre = false;
export function demarrerQuestionnairesFroid() {
  if (demarre) return;
  demarre = true;
  let enCours = false;
  const tour = () => {
    if (enCours) return;
    enCours = true;
    pourChaqueOrganisme("qualiopi", () =>
      envoyerQuestionnairesFroid().then((n) => n && console.info(`[qualiopi] ${n} questionnaire${n > 1 ? "s" : ""} à froid envoyé${n > 1 ? "s" : ""}`)),
    )
      .catch((erreur) => console.error("[qualiopi] tour des questionnaires à froid en échec", erreur))
      .finally(() => (enCours = false));
  };
  setTimeout(tour, 60_000);
  setInterval(tour, TOUR_MS).unref?.();
}
