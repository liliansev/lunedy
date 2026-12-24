import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Décision de l'équipe sur un sujet de projet (bootcamp, /admin/groupes/<id>) : validé, ou à revoir avec ce qu'il faut
// changer. Le commentaire en entier (2 000 caractères au plus), le sujet tel qu'il a été relu, un bouton vers l'espace
// du participant. `auteur` : qui a relu ; sans lui, la phrase parle de l'équipe. Même construction que le retour
// d'atelier (emails/correction-atelier.ts).
export function emailSujetProjet({
  prenom,
  espace,
  decision,
  sujet: texteSujet,
  commentaire,
  url,
  auteur,
}: {
  prenom?: string;
  // Nom du tag (« Bootcamp n8n en 5 jours »)
  espace: string;
  decision: "VALIDE" | "A_REVOIR";
  sujet: string;
  commentaire?: string;
  url: string;
  auteur?: string;
}) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const nom = guillemets(espace);
  const qui = auteur ?? "L’équipe";
  const valide = decision === "VALIDE";
  const sujet = fr(valide ? `Votre sujet de projet est validé (${espace})` : `Votre sujet de projet est à revoir (${espace})`);
  const intro = valide
    ? `${qui} a validé votre sujet de projet pour ${nom}. Vous pouvez vous lancer.`
    : `${qui} a relu votre sujet de projet pour ${nom} et vous demande de le revoir avant de vous lancer.`;
  const avantCommentaire = valide ? "Son commentaire :" : "Ce qu’il faut revoir :";
  const suite = valide ? "Votre sujet, tel qu’il a été validé :" : "Votre sujet, tel qu’il a été relu. Vous pouvez le modifier dans votre espace :";
  const pourquoi = "Vous recevez ce message parce que vous avez déposé un sujet de projet sur votre espace de formation.";
  const avis = commentaire?.trim() ? commentaire.trim() : null;

  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro, avis ? 12 : 16),
    ...(avis ? [bloc.paragraphe(avantCommentaire, 8), bloc.citation(avis)] : []),
    bloc.paragraphe(suite, 8),
    bloc.citation(texteSujet),
    bloc.bouton(valide ? "Ouvrir mon espace" : "Revoir mon sujet", url),
  ].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [
    fr(salut),
    fr(intro),
    ...(avis ? [`${fr(avantCommentaire)}\n${fr(avis)}`] : []),
    `${fr(suite)}\n${fr(texteSujet)}`,
    `${fr(valide ? "Ouvrir mon espace :" : "Revoir mon sujet :")}\n${url}`,
    piedTexte(pourquoi),
  ].join("\n\n");
  return { sujet, html, texte };
}
