import "server-only";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";

// Jour de Paris d'un instant, au format de TempsLecon.jour (@db.Date, minuit UTC)
const jourParis = (d: Date) => new Date(`${partiesParis(d).jour}T00:00:00Z`);

// Heures réalisées par un stagiaire pendant sa session, preuve de réalisation (certificat, relevé, dossier d'audit) :
// - à distance : le temps passé sur les leçons de la formation (TempsLecon, page de leçon visible et active), entre le
//   entrée et la sortie du stagiaire, dans les dates de la session (jours) ;
// - en classe (salle ou virtuelle) : la durée des créneaux qu'il a signés.
// La valeur saisie par l'équipe (Inscription.heuresRealisees) l'emporte quand elle existe.

export type DetailHeures = {
  distanceSecondes: number;
  creneauxSecondes: number;
  creneauxSignes: number;
  creneauxTotal: number;
  // Heures retenues (saisie de l'équipe, sinon calcul), arrondies au quart d'heure
  heures: number;
  saisie: boolean;
};

const quartDHeure = (secondes: number) => Math.round(secondes / 900) / 4;

export async function heuresRealisees(inscriptionId: string): Promise<DetailHeures | null> {
  const inscription = await prisma.inscription.findUnique({
    where: { id: inscriptionId },
    select: {
      userId: true,
      heuresRealisees: true,
      entreeLe: true,
      sortieLe: true,
      session: { select: { formationId: true, debut: true, fin: true, creneaux: { select: { id: true, debut: true, fin: true } } } },
      signatures: { select: { creneauId: true } },
    },
  });
  if (!inscription) return null;
  const { session } = inscription;
  // Période du stagiaire : de son entrée (au plus tôt le début de session) à sa sortie (au plus tard la fin de session) ;
  // un abandon ne compte pas l'activité d'après son départ.
  const depuis = inscription.entreeLe && inscription.entreeLe > session.debut ? inscription.entreeLe : session.debut;
  const jusqua = inscription.sortieLe && inscription.sortieLe < session.fin ? inscription.sortieLe : session.fin;
  const debut = jourParis(depuis);
  const fin = jourParis(jusqua);
  const temps = await prisma.tempsLecon.aggregate({
    _sum: { secondes: true },
    where: { userId: inscription.userId, jour: { gte: debut, lte: fin }, lecon: { module: { formationId: session.formationId } } },
  });
  const signes = new Set(inscription.signatures.map((s) => s.creneauId));
  const creneauxSecondes = session.creneaux.filter((c) => signes.has(c.id)).reduce((t, c) => t + (c.fin.getTime() - c.debut.getTime()) / 1000, 0);
  const distanceSecondes = temps._sum.secondes ?? 0;
  const saisie = inscription.heuresRealisees !== null;
  return {
    distanceSecondes,
    creneauxSecondes,
    creneauxSignes: signes.size,
    creneauxTotal: session.creneaux.length,
    heures: saisie ? inscription.heuresRealisees! : quartDHeure(distanceSecondes + creneauxSecondes),
    saisie,
  };
}
