import "server-only";
import { addDays, format, isSameDay } from "date-fns";
import { fr } from "date-fns/locale";
import { heure } from "@/components/evenements/dates";
import { emailRappelLive } from "@/emails/rappel-live";
import { prisma } from "@/lib/db";
import { envoyerEmail } from "@/lib/email";
import { type EtatRappel, evenementVisible } from "@/lib/evenements";
import { fonctionActiveEnBase } from "@/lib/fonctions";
import {
  facultatifsParJour,
  facultatifsDuJour,
  facultatifsEnvoyesDuJour,
  RAPPEL_AVANT_MS,
  RAPPEL_ECART_ESSAIS_MS,
  RAPPEL_ESSAIS,
  rappelsParJour,
  rappelsDuJour,
} from "@/lib/quota-email";
import { FINE } from "@/lib/typographie";
import { urlApp } from "@/lib/organisme/contexte";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Rappels « Me rappeler » : un e-mail par élève qui l'a demandé, 1 h avant le début du live.
// Un tour par minute dans le serveur Node (instrumentation.ts) ; un rappel qui n'a pas pu partir à l'heure
// (serveur redémarré, Resend indisponible) part au tour suivant, tant que le live n'a pas commencé.

type Lecteur = { id: string; role: "ADMIN" | "ELEVE" };
// `raison` : pourquoi le rappel est refusé (l'étape « inscrire au rappel du prochain live » des automatisations attend le
// jour suivant quand le quota est atteint)
type Reponse = { ok: true; etat: EtatRappel } | { ok: false; erreur: string; raison?: "introuvable" | "trop_tard" | "quota" };

const TOUR_MS = 60_000;
const INTROUVABLE: Reponse = { ok: false, erreur: "Ce live n’est plus disponible. Rechargez la page.", raison: "introuvable" };

const memeJourUtc = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

export async function reglerRappel(lecteur: Lecteur, evenementId: string, actif: boolean): Promise<Reponse> {
  const evenement = await evenementVisible(lecteur, evenementId);
  if (!evenement) return INTROUVABLE;
  const cle = { evenementId_userId: { evenementId, userId: lecteur.id } };
  const existant = await prisma.rappelEvenement.findUnique({ where: cle, select: { envoyeLe: true } });
  // Déjà parti : il n'y a plus rien à programmer ni à annuler.
  if (existant?.envoyeLe) return { ok: true, etat: "envoye" };

  if (!actif) {
    await prisma.rappelEvenement.deleteMany({ where: { evenementId, userId: lecteur.id, envoyeLe: null } });
    return { ok: true, etat: "aucun" };
  }
  if (existant) return { ok: true, etat: "prevu" };

  const maintenant = new Date();
  const envoi = new Date(evenement.debut.getTime() - RAPPEL_AVANT_MS);
  if (envoi <= maintenant)
    return { ok: false, erreur: `Ce live commence dans moins d’une heure${FINE}: le rappel n’aurait plus le temps de partir.`, raison: "trop_tard" };
  const [rappels, facultatifs] = await Promise.all([rappelsDuJour(envoi), memeJourUtc(envoi, maintenant) ? facultatifsDuJour() : 0]);
  if (rappels >= rappelsParJour() || facultatifs >= facultatifsParJour()) {
    console.warn(`[rappels] plafond du jour atteint pour le ${envoi.toISOString().slice(0, 10)} (${rappels} rappels, ${facultatifs} e-mails facultatifs).`);
    return { ok: false, erreur: "Les rappels par e-mail sont complets pour ce jour-là. Ajoutez plutôt le live à votre agenda.", raison: "quota" };
  }
  await prisma.rappelEvenement.upsert({ where: cle, create: { evenementId, userId: lecteur.id }, update: {} });
  return { ok: true, etat: "prevu" };
}

// Jour du live vu depuis l'instant d'envoi, à l'heure de Paris (TZ=Europe/Paris sur le serveur).
function libelleJour(debut: Date, maintenant: Date) {
  if (isSameDay(debut, maintenant)) return "aujourd’hui";
  if (isSameDay(debut, addDays(maintenant, 1))) return "demain";
  return `le ${format(debut, "EEEE d MMMM", { locale: fr })}`;
}

export async function envoyerRappelsDus(maintenant = new Date()) {
  // Lives coupés dans les réglages (Fonctions) : aucun rappel ne part ; ils attendent qu’on rallume.
  if (!(await fonctionActiveEnBase("lives"))) return;
  const dus = await prisma.rappelEvenement.findMany({
    where: {
      envoyeLe: null,
      essais: { lt: RAPPEL_ESSAIS },
      OR: [{ essaiLe: null }, { essaiLe: { lte: new Date(maintenant.getTime() - RAPPEL_ECART_ESSAIS_MS) } }],
      evenement: { debut: { gt: maintenant, lte: new Date(maintenant.getTime() + RAPPEL_AVANT_MS) } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: { evenementId: true, user: { select: { id: true, name: true, email: true, role: true } }, evenement: { select: { titre: true, debut: true } } },
  });
  for (const r of dus) {
    const ligne = { evenementId: r.evenementId, userId: r.user.id };
    // Plus d'accès au live (accès retiré, public changé) : le rappel tombe.
    if (!(await evenementVisible({ id: r.user.id, role: r.user.role === "ADMIN" ? "ADMIN" : "ELEVE" }, r.evenementId))) {
      await prisma.rappelEvenement.deleteMany({ where: { ...ligne, envoyeLe: null } });
      continue;
    }
    // Dernier garde-fou du quota (live déplacé sur un jour déjà plein) : les liens de connexion passent avant les rappels.
    // Les rappels restants attendent le tour suivant, sans perdre d'essai.
    if ((await facultatifsEnvoyesDuJour()) >= facultatifsParJour()) {
      console.error(
        `[rappels] ${facultatifsParJour()} e-mails facultatifs déjà partis aujourd'hui : ${dus.length} rappel(s) en attente, dont celui de ${r.evenementId}.`,
      );
      return;
    }
    // Réservé avant l'envoi : deux tours simultanés n'envoient pas deux fois.
    const { count } = await prisma.rappelEvenement.updateMany({
      where: { ...ligne, envoyeLe: null },
      data: { envoyeLe: maintenant, essaiLe: maintenant, essais: { increment: 1 } },
    });
    if (!count) continue;
    try {
      const url = new URL(`/evenements#evenement-${r.evenementId}`, urlApp()).toString();
      const message = emailRappelLive({
        prenom: r.user.name.split(" ")[0] || undefined,
        titre: r.evenement.titre,
        jour: libelleJour(r.evenement.debut, maintenant),
        heure: heure(r.evenement.debut),
        url,
      });
      await envoyerEmail({ a: r.user.email, ...message });
    } catch (erreur) {
      const { essais } = await prisma.rappelEvenement.update({ where: { evenementId_userId: ligne }, data: { envoyeLe: null }, select: { essais: true } });
      const suite = essais >= RAPPEL_ESSAIS ? "abandonné" : `nouvel essai dans ${RAPPEL_ECART_ESSAIS_MS / 60_000} min`;
      console.error(`[rappels] e-mail non envoyé (live ${r.evenementId}, élève ${r.user.id}, essai ${essais} sur ${RAPPEL_ESSAIS}) : ${suite}`, erreur);
      continue;
    }
    // Journalisé pour le compte du quota ; un échec ici ne doit pas faire repartir l'e-mail.
    await prisma.activite
      .create({ data: { userId: r.user.id, type: "rappel.envoye", details: { evenementId: r.evenementId } } })
      .catch((erreur) => console.error(`[rappels] envoi du live ${r.evenementId} non journalisé`, erreur));
  }
}

const globale = globalThis as unknown as { tourRappels?: ReturnType<typeof setInterval> };

export function demarrerRappels() {
  if (globale.tourRappels) return;
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("rappels", envoyerRappelsDus);
    } catch (erreur) {
      console.error("[rappels] tour en échec", erreur);
    } finally {
      enCours = false;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[rappels] tour en échec", erreur));
  globale.tourRappels = setInterval(lancer, TOUR_MS);
  globale.tourRappels.unref();
  lancer();
}
