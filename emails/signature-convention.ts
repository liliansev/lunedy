import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// E-mails de la signature en ligne d'une convention ou d'un contrat : la demande (ou sa relance), puis l'exemplaire signé
// des deux parties. Le document se lit et se télécharge depuis le lien, propre au signataire.

type Donnees = {
  etape: "demande" | "relance" | "signe";
  nom: string;
  organisme: string;
  contrat: boolean;
  formation: string;
  session: string;
  stagiaire: string;
  dates: string;
  url: string;
};

export function emailSignatureConvention(d: Donnees) {
  const salut = `Bonjour ${d.nom},`;
  const titre = guillemets(d.formation);
  const document = d.contrat ? "contrat de formation" : "convention de formation";
  const le = d.contrat ? "le contrat" : "la convention";
  const signe = d.contrat ? "signé" : "signée";
  const sujet = fr(
    d.etape === "signe"
      ? `${d.contrat ? "Contrat signé" : "Convention signée"} : formation ${titre}`
      : `${d.etape === "relance" ? "Rappel, " : ""}${document} à signer : ${titre}`.replace(/^./, (c) => c.toUpperCase()),
  );
  const intro =
    d.etape === "signe"
      ? `${le.charAt(0).toUpperCase() + le.slice(1)} de la formation ${titre} est ${signe} par les deux parties. Téléchargez votre exemplaire et conservez-le.`
      : d.etape === "relance"
        ? `${d.organisme} attend votre signature sur ${le} de la formation ${titre}.`
        : `${d.organisme} vous envoie ${le} de la formation ${titre}, à lire et à signer en ligne.`;
  const faits = [d.dates, `Stagiaire : ${d.stagiaire}`];
  const suite =
    d.etape === "signe"
      ? "La dernière page porte les signatures et leurs preuves."
      : "Le lien vous est réservé : ne le transférez pas. Si une autre personne doit signer, prévenez votre organisme de formation.";
  const bouton = d.etape === "signe" ? "Télécharger mon exemplaire" : "Lire et signer";
  const raison = `Vous recevez ce message parce que vous êtes désigné comme signataire de ce document par ${d.organisme}.`;
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.encadre(d.session, faits), bloc.bouton(bouton, d.url), bloc.note(suite)].join("\n");
  return {
    sujet,
    html: enveloppe({ sujet, apercu: intro, corps, raison }),
    texte: [fr(salut), fr(intro), [fr(d.session), ...faits.map(fr)].join("\n"), `${fr(`${bouton} :`)}\n${d.url}`, fr(suite), piedTexte(raison)].join("\n\n"),
  };
}
