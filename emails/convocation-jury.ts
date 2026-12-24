import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Convocation d'un candidat à son passage d'épreuve de certification (pack Qualiopi, jury) : date et heure de Paris,
// lieu ou lien de la visio (visio seulement), déroulé (présentation puis questions du jury) et le lien vers l'espace du
// stagiaire, où il retrouve sa convocation, son auto-évaluation et, une fois la grille signée, son résultat.

export type DonneesEmailConvocationJury = {
  prenom?: string;
  organisme: string;
  // Intitulé de l'épreuve (ou titre de la grille)
  epreuve: string;
  // « Formateur interne (RNCP12345) », null sans certification nommée
  certification: string | null;
  session: string;
  // « Jeudi 3 décembre 2026 » et « de 9 h 00 à 9 h 30 », heure de Paris
  jour: string;
  horaire: string;
  modalite: "PRESENTIEL" | "VISIO";
  lieu: string | null;
  lienVisio: string | null;
  dureePresentationMin: number;
  dureeQuestionsMin: number;
  // Le passage a été déplacé depuis une première convocation : le message le dit
  decale: boolean;
  url: string;
};

const minutes = (n: number) => `${n} min`;

export function emailConvocationJury(d: DonneesEmailConvocationJury) {
  const salut = d.prenom ? `Bonjour ${d.prenom},` : "Bonjour,";
  const titre = guillemets(d.epreuve);
  const sujet = fr(d.decale ? `Nouvel horaire : épreuve ${titre}` : `Convocation : épreuve ${titre}`);
  const intro = d.certification
    ? `${d.organisme} vous convoque à l’épreuve ${titre}, pour la certification ${d.certification}.`
    : `${d.organisme} vous convoque à l’épreuve ${titre}.`;
  const decale = "Votre passage a été déplacé : voici le nouvel horaire. Il remplace celui de la convocation précédente.";
  const ou = d.modalite === "VISIO" ? "En visio" : d.lieu ? `En présentiel, ${d.lieu}` : "En présentiel";
  const quand = [`${d.jour}, ${d.horaire}`, ou];
  const visio = d.modalite === "VISIO" && d.lienVisio ? { libelle: "Lien de la visio :", texte: "Rejoindre la visio", url: d.lienVisio } : undefined;
  const deroule =
    d.dureeQuestionsMin > 0
      ? `Déroulé : ${minutes(d.dureePresentationMin)} de présentation, puis ${minutes(d.dureeQuestionsMin)} de questions du jury.`
      : `Déroulé : ${minutes(d.dureePresentationMin)} de présentation devant le jury.`;
  const avant =
    d.modalite === "VISIO" ? "Connectez-vous quelques minutes avant l’heure, caméra et micro prêts." : "Présentez-vous quelques minutes avant l’heure.";
  const espace = "Votre convocation et votre auto-évaluation, facultative, sont dans votre espace de formation.";
  const empechement = "Un empêchement ? Prévenez l’organisme au plus tôt.";
  const pourquoi = `Vous recevez ce message à la suite de votre inscription à la session ${guillemets(d.session)}.`;

  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro),
    d.decale ? bloc.paragraphe(decale) : "",
    bloc.encadre(d.epreuve, quand, visio),
    bloc.paragraphe(deroule),
    bloc.paragraphe(avant),
    bloc.paragraphe(espace),
    bloc.bouton("Ouvrir mon espace", d.url),
    bloc.note(empechement),
  ]
    .filter(Boolean)
    .join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [
    fr(salut),
    fr(intro),
    d.decale ? fr(decale) : null,
    [fr(d.epreuve), ...quand.map(fr), visio ? `${fr(visio.libelle)} ${visio.url}` : null].filter(Boolean).join("\n"),
    fr(deroule),
    fr(avant),
    fr(espace),
    `${fr("Ouvrir mon espace :")}\n${d.url}`,
    fr(empechement),
    piedTexte(pourquoi),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}
