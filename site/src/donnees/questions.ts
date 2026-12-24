import { LIEU_DU_SERVEUR } from "./editeur";
import { euros, INSTALLATION, PALIERS } from "./offres";

export type Question = { question: string; reponse: string };

const premier = PALIERS[0]!;

export const QUESTIONS: readonly Question[] = [
  {
    question: "Je ne suis pas certifié Qualiopi, Lunedy est fait pour moi ?",
    reponse: `Oui. L'offre Formation contient les cours, la vente, les accès et les attestations, dès ${euros(premier.formation)} HT par mois. Le jour où vous préparez la certification, vous passez à l'offre Qualiopi et vous gardez vos cours, vos stagiaires et leur progression.`,
  },
  {
    question: "Lunedy garantit-il ma certification ?",
    reponse:
      "Non, et aucun logiciel ne le peut. Lunedy range vos preuves et vous dit ce qui manque, indicateur par indicateur. La décision revient à votre certificateur.",
  },
  {
    question: "L'émargement en ligne sera-t-il accepté ?",
    reponse:
      "C'est une signature électronique simple : le tracé, l'heure, l'adresse IP et une empreinte sont gardés pour chaque créneau. Une signature faite sans compte, par lien ou QR code, est indiquée comme telle sur la feuille. Montrez un exemple à votre certificateur ou à votre financeur avant votre première session. Vous pouvez aussi en signer un pendant la démo.",
  },
  {
    question: "Faites-vous les devis, les factures et le CPF ?",
    reponse:
      "Non. Vos devis et vos factures restent dans votre outil de facturation. Si vous êtes chez Qonto, Lunedy y prépare un brouillon depuis la session, vous le validez et l'envoyez de là-bas. Pennylane, Abby et Sellsy sont à venir. Lunedy n'est pas relié à Mon Compte Formation.",
  },
  {
    question: "Où sont mes données ?",
    reponse: `Installé chez vous, Lunedy garde tout sur votre serveur et dans l'espace de fichiers que vous choisissez. ${
      LIEU_DU_SERVEUR
        ? `Pour l'offre hébergée, l'application et sa base sont sur un serveur Hostinger situé ${LIEU_DU_SERVEUR}.`
        : "Pour l'offre hébergée, le lieu d'hébergement sera écrit ici et dans le contrat avant le lancement."
    }`,
  },
  {
    question: "Et si vous arrêtez Lunedy ?",
    reponse: "Le code est public. Vous pouvez le faire tourner vous-même, ou demander à un autre prestataire de reprendre votre installation.",
  },
  {
    question: "Faut-il un développeur pour l'installer soi-même ?",
    reponse: `Il faut savoir tenir un serveur, une base PostgreSQL et des sauvegardes. Sinon, nous l'installons chez vous pour ${euros(INSTALLATION.prix)} HT, puis ${euros(INSTALLATION.maintenance)} HT par mois de maintenance, ou nous l'hébergeons.`,
  },
  {
    question: "Mes formateurs et mes stagiaires doivent-ils installer quelque chose ?",
    reponse:
      "Non. Tout s'ouvre dans le navigateur, au téléphone comme à l'ordinateur. Chacun se connecte par un lien reçu par e-mail, et la feuille d'émargement peut se signer sans compte.",
  },
];
