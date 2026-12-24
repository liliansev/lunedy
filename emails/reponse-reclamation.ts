import { bloc, enveloppe, fr, JETON_CONTACT, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Réponse de l'équipe à une réclamation (indicateur 31 de Qualiopi), envoyée depuis /admin/reclamations/<id> quand l'admin
// coche « Envoyer la réponse par e-mail » : l'objet rappelé, la réponse en entier, où en est la réclamation, et un bouton
// vers la page des réclamations du stagiaire (s'il a un compte). Même construction que le retour d'atelier.
export function emailReponseReclamation({
  prenom,
  objet,
  reponse,
  traitee,
  url,
  auteur,
}: {
  prenom?: string;
  objet: string;
  reponse: string;
  // Réclamation close (TRAITEE) ou encore en cours
  traitee: boolean;
  // Page /reclamation du stagiaire ; absente pour un tiers sans compte
  url?: string;
  auteur?: string;
}) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const titre = guillemets(objet);
  const sujet = fr(`Réponse à votre réclamation : ${objet}`);
  const qui = auteur ?? "L’équipe";
  const intro = `${qui} a répondu à votre réclamation ${titre} :`;
  const etat = traitee
    ? `Nous la considérons comme traitée. Si la réponse ne vous convient pas, écrivez-nous à ${JETON_CONTACT}.`
    : "Elle reste ouverte : nous revenons vers vous dès que nous avons du nouveau.";
  const pourquoi = "Vous recevez ce message parce que vous avez fait une réclamation auprès de votre organisme de formation.";
  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro, 8),
    bloc.citation(reponse),
    bloc.paragraphe(etat, url ? 16 : 0),
    ...(url ? [bloc.bouton("Voir mes réclamations", url)] : []),
  ].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [fr(salut), fr(intro), fr(reponse), fr(etat), ...(url ? [`${fr("Voir mes réclamations :")}\n${url}`] : []), piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}
