import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Invitation d'un juré à une épreuve de certification (pack Qualiopi, jury) : ses passages jour par jour (heure de
// Paris, nom du candidat), le lieu ou le lien de la visio, et le lien vers l'espace jury (/jury), où il note et signe
// chaque grille. Pas de lien de connexion : il part à la création du compte, et /jury mène à la connexion au besoin.

export type DonneesEmailInvitationJure = {
  prenom?: string;
  organisme: string;
  epreuve: string;
  certification: string | null;
  session: string;
  modalite: "PRESENTIEL" | "VISIO";
  lieu: string | null;
  lienVisio: string | null;
  dureePresentationMin: number;
  dureeQuestionsMin: number;
  // Un encadré par jour : « Jeudi 3 décembre 2026 », puis « 9 h 00 à 9 h 30 · Jeanne Martin »
  journees: { jour: string; passages: string[] }[];
  url: string;
};

const minutes = (n: number) => `${n} min`;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function emailInvitationJure(d: DonneesEmailInvitationJure) {
  const salut = d.prenom ? `Bonjour ${d.prenom},` : "Bonjour,";
  const titre = guillemets(d.epreuve);
  const total = d.journees.reduce((n, j) => n + j.passages.length, 0);
  const sujet = fr(`Jury : épreuve ${titre}`);
  const intro = d.certification
    ? `${d.organisme} vous invite au jury de l’épreuve ${titre}, pour la certification ${d.certification}. Vous évaluez ${pluriel(total, "candidat")}.`
    : `${d.organisme} vous invite au jury de l’épreuve ${titre}. Vous évaluez ${pluriel(total, "candidat")}.`;
  const ou = d.modalite === "VISIO" ? "En visio." : d.lieu ? `En présentiel : ${d.lieu}.` : "En présentiel.";
  const deroule =
    d.dureeQuestionsMin > 0
      ? `Chaque passage : ${minutes(d.dureePresentationMin)} de présentation, puis ${minutes(d.dureeQuestionsMin)} de questions.`
      : `Chaque passage : ${minutes(d.dureePresentationMin)} de présentation.`;
  const espace = "Dans votre espace jury, vous notez chaque candidat sur la grille d’évaluation, puis vous signez la grille.";
  const visio = d.modalite === "VISIO" && d.lienVisio ? { libelle: "Lien de la visio :", texte: "Rejoindre la visio", url: d.lienVisio } : undefined;
  const pourquoi = `Vous recevez ce message parce que vous faites partie du jury de la session ${guillemets(d.session)}.`;

  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro),
    ...d.journees.map((j, i) => bloc.encadre(j.jour, j.passages, i === d.journees.length - 1 ? visio : undefined)),
    bloc.paragraphe(`${ou} ${deroule}`),
    bloc.paragraphe(espace),
    bloc.bouton("Ouvrir l’espace jury", d.url),
  ].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [
    fr(salut),
    fr(intro),
    ...d.journees.map((j) => [fr(j.jour), ...j.passages.map(fr)].join("\n")),
    visio ? `${fr(visio.libelle)} ${visio.url}` : null,
    fr(`${ou} ${deroule}`),
    fr(espace),
    `${fr("Ouvrir l’espace jury :")}\n${d.url}`,
    piedTexte(pourquoi),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}
