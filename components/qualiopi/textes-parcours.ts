import { dateCourte, dateLongue, heure, pluriel } from "@/components/eleve/format";
import type { TonEtat } from "@/components/etat";
import type { StatutInscription } from "@/generated/prisma/enums";
import type { CleEtape, Etape, ParcoursInscription, PassageParcours } from "@/lib/qualiopi/parcours";
import { pourcentage } from "@/lib/typographie";
import { libelleDecisionCourt } from "@/lib/qualiopi/jury/calcul";

// Textes du parcours du stagiaire (pages /parcours et carte de session de la page d'une formation).

export const TITRES_ETAPE: Record<CleEtape, string> = {
  accueil: "Livret d’accueil et règlement",
  besoins: "Recueil de vos besoins",
  evaluation_entree: "Évaluation d’entrée",
  formation: "Leçons de la formation",
  emargement: "Émargement",
  jury: "Épreuve de certification",
  evaluation_sortie: "Évaluation de sortie",
  satisfaction_chaud: "Votre avis en fin de formation",
  satisfaction_froid: "Votre avis quelques mois après",
  documents: "Certificat et attestation",
};

// Libellé du bouton de la prochaine étape
export function actionEtape(etape: Etape): string {
  switch (etape.cle) {
    case "accueil":
      return "Lire le livret d’accueil";
    case "besoins":
      return "Répondre au recueil des besoins";
    case "evaluation_entree":
      return "Faire l’évaluation d’entrée";
    case "formation":
      return etape.progression?.terminees ? "Continuer la formation" : "Commencer la formation";
    case "emargement":
      return "Signer ma présence";
    case "jury":
      return "Voir mon résultat";
    case "evaluation_sortie":
      return "Faire l’évaluation de sortie";
    case "satisfaction_chaud":
    case "satisfaction_froid":
      return "Donner votre avis";
    case "documents":
      return "Télécharger";
  }
}

// Suite proposée depuis une page d'étape : le créneau à signer est nommé, pour ne pas le confondre avec celui de la page
export function suiteEtape(etape: Etape): string {
  const creneau = etape.cle === "emargement" ? etape.creneaux?.find((c) => c.etat === "a_signer") : null;
  return creneau ? `Signer le ${dateCourte(creneau.debut)}, ${heure(creneau.debut)}` : actionEtape(etape);
}

const le = (date: Date) => `le ${dateCourte(date)}`;

// Détail d'un passage d'épreuve (« Passage le 21 nov. à 09:30 », « Résultat à signer », « Bloc validé, signé le 12 nov. »)
export function detailPassage(p: PassageParcours): string {
  switch (p.etat) {
    case "a_planifier":
      return "Date à venir";
    case "a_venir":
      return p.debut ? `Passage ${le(p.debut)} à ${heure(p.debut)}` : "Date à venir";
    case "resultat_attendu":
      return "Résultat à venir";
    case "a_signer":
      return "Résultat à signer";
    case "signe":
      return [p.decision ? libelleDecisionCourt(p.decision, p.objet) : null, p.signeLe ? `signé ${le(p.signeLe)}` : "signé"].filter(Boolean).join(", ");
    case "absent":
      return "Absent à l’épreuve";
  }
}

// Détail d'une étape sous son titre (« Accepté le 3 nov. », « S'ouvre le 12 févr. »)
export function detailEtape(etape: Etape, statut: StatutInscription): string {
  const { cle, etat } = etape;
  if (cle === "jury") {
    const passages = etape.passages ?? [];
    if (passages.length === 1) return detailPassage(passages[0]);
    if (etat === "a_faire") return "Résultat à signer";
    if (etat === "fermee") {
      const suivant = passages.find((p) => p.etat === "a_venir" || p.etat === "resultat_attendu" || p.etat === "a_planifier");
      return suivant ? detailPassage(suivant) : "Date à venir";
    }
    return pluriel(passages.length, "épreuve terminée", "épreuves terminées");
  }
  if (cle === "formation") {
    const p = etape.progression;
    if (etat === "faite") return "Toutes les leçons sont terminées";
    return p?.total ? `${pluriel(p.terminees, "leçon terminée", "leçons terminées")} sur ${p.total}` : "Aucune leçon publiée pour l’instant";
  }
  if (cle === "emargement") {
    const creneaux = etape.creneaux ?? [];
    const signes = creneaux.filter((c) => c.etat === "signe").length;
    const manques = creneaux.filter((c) => c.etat === "manque").length;
    const bilan = [signes ? `${pluriel(signes, "créneau signé", "créneaux signés")}` : null, manques ? `${pluriel(manques, "manqué")}` : null]
      .filter(Boolean)
      .join(", ");
    // À faire : le créneau ouvert le dit lui-même (« À signer maintenant ») ; l'étape donne le bilan, ou le nombre prévu
    if (etat === "a_faire") return bilan || pluriel(creneaux.length, "créneau prévu", "créneaux prévus");
    if (etat === "fermee" && etape.ouvreLe) return bilan ? `${bilan}, prochain ${le(etape.ouvreLe)}` : `Prochain créneau ${le(etape.ouvreLe)}`;
    return bilan || "Aucun créneau signé";
  }
  if (cle === "documents") {
    if (etat === "fermee") return "À la fin de votre formation";
    return statut === "ABANDON" ? "Certificat de réalisation disponible" : "Disponibles au téléchargement";
  }
  if (cle === "accueil") {
    if (!etape.href) return "Votre convocation, à télécharger";
    return etape.faiteLe ? `Accepté ${le(etape.faiteLe)}` : "À lire et à accepter";
  }
  // Questionnaires
  if (etat === "faite") {
    const score = etape.questionnaire?.score;
    const quand = etape.faiteLe ? `Envoyé ${le(etape.faiteLe)}` : "Envoyé";
    return cle === "evaluation_sortie" && score !== null && score !== undefined ? `${quand} · ${pourcentage(score)}` : quand;
  }
  if (etat === "a_faire") return cle === "besoins" || cle === "evaluation_entree" ? "Avant de commencer" : "À remplir maintenant";
  if (etape.ouvreLe && cle === "satisfaction_froid") return `S’ouvre ${le(etape.ouvreLe)}`;
  return "À la fin de votre formation";
}

export const STATUTS: Record<StatutInscription, { texte: string; ton: TonEtat }> = {
  INSCRIT: { texte: "Inscrit", ton: "creux" },
  EN_COURS: { texte: "En formation", ton: "succes" },
  TERMINEE: { texte: "Terminée", ton: "neutre" },
  ABANDON: { texte: "Formation interrompue", ton: "neutre" },
};

// « 7 nov. au 5 déc. », ou « le 19 nov. » pour une session d'un jour : la modalité (à distance, mixte…) est dite par la
// convocation et le livret ; sous un titre, la ligne de méta tient sur une ligne à 393 px avec le nom de la session
export function metaSession(session: ParcoursInscription["session"]) {
  const debut = dateCourte(session.debut);
  const fin = dateCourte(session.fin);
  const unJour = debut === fin && Math.abs(new Date(session.fin).getTime() - new Date(session.debut).getTime()) < 2 * 86_400_000;
  return unJour ? `le ${debut}` : `${debut} au ${fin}`;
}

// « Mardi 18 novembre, 9:00 à 12:30 »
export function horaireCreneau(c: { debut: Date; fin: Date }) {
  const jour = dateLongue(c.debut);
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)}, ${heure(c.debut)} à ${heure(c.fin)}`;
}

// « jeu. 24 déc., 14:00 à 17:00 », sous l'intitulé d'un créneau : une ligne à 393 px avec son état
export function horaireCourt(c: { debut: Date; fin: Date }) {
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short" }).format(c.debut);
  return `${jour}, ${heure(c.debut)} à ${heure(c.fin)}`;
}
