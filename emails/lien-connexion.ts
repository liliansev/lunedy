import { bloc, echapper, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { rendreMessage } from "@/emails/fin";
import { marque } from "@/lib/marque";
import { DUREE_LIEN, type DureeLien } from "@/lib/validations/connexion";

// Lien du bouton « après l'achat », sous le message : un lien appuyé dans le style d'un paragraphe (le bouton noir reste
// « Me connecter »). Styles repris des blocs de l'enveloppe, sans recopier les couleurs.
const styleDe = (html: string) => /style="([^"]*)"/.exec(html)?.[1] ?? "";
const ENCRE = /color:([^;"]+)/.exec(styleDe(bloc.salut("")))?.[1] ?? "inherit";
const lienMerci = (libelle: string, url: string) =>
  `<p style="${styleDe(bloc.paragraphe("", 20))}"><a href="${echapper(url)}" style="color:${ENCRE};font-weight:600;text-decoration:underline">${echapper(fr(libelle))}</a>&nbsp;→</p>`;

// Après l'achat d'une offre (lib/boutique.ts, merciDeLOffre) : message en Markdown réduit ({{prenom}} remplacé) et bouton
// à l'adresse absolue.
export type MerciEmail = { message: string | null; bouton: { libelle: string; url: string } | null };

// Gabarit commun aux e-mails de connexion : une phrase, un bouton pétrole, la durée du lien.
// `bienvenue` (e-mail d'accueil après un achat ou un accès donné) : le nom de l'offre, avec ou sans article
// (« Gestion de projet », « Les lives », « la Bureautique ») ; il suit toujours un deux-points, jamais une préposition.
// `merci` (achat d'une offre qui en a un) : son message et son bouton, juste sous « Votre accès est ouvert ».
// `duree` : combien de temps le lien reste valable (24 heures après un achat, lib/auth.ts).
// `google` : la connexion avec Google est proposée (lib/organisme/google.ts) ; l'e-mail d'accueil le dit.
export function emailLienConnexion({
  url,
  prenom,
  bienvenue,
  merci,
  duree = DUREE_LIEN,
  google = false,
}: {
  url: string;
  prenom?: string;
  bienvenue?: string;
  merci?: MerciEmail | null;
  duree?: DureeLien;
  google?: boolean;
}) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  // Une invitation n'a pas été demandée par l'élève, et elle peut être ouverte des jours plus tard.
  const connexion = `${new URL(url).origin}/connexion`;
  const domaine = connexion.replace(/^https?:\/\//, "").replace(/\/connexion$/, "");
  const offre = bienvenue?.trim();

  if (offre) {
    const sujet = fr(`Accès ouvert : ${offre}`);
    const ouvert = `Votre accès est ouvert : ${offre}.`;
    const espace = google
      ? `Votre espace de formation est sur ${domaine}. Pour y revenir, sans mot de passe : saisissez cette adresse e-mail sur la page de connexion pour recevoir un lien, ou choisissez « Continuer avec Google » si c’est un compte Google.`
      : `Votre espace de formation est sur ${domaine}. Pour y revenir, saisissez cette adresse e-mail sur la page de connexion : un lien vous est envoyé, sans mot de passe.`;
    const note = `Ce bouton est valable ${duree.libelle} et ne sert qu’une fois. Ensuite, demandez un nouveau lien sur`;
    const message = merci?.message ? rendreMessage(merci.message, prenom) : null;
    const corps = [
      bloc.salut(salut),
      bloc.paragraphe(ouvert, 12),
      ...(message ? [message.html] : []),
      ...(merci?.bouton ? [lienMerci(merci.bouton.libelle, merci.bouton.url)] : []),
      bloc.paragraphe(espace, 20),
      bloc.bouton("Me connecter", url),
      bloc.note(note, { libelle: `${domaine}/connexion`, url: connexion }),
    ].join("\n");
    const raison = `Vous recevez ce message parce qu’un accès vient de vous être ouvert sur l’espace de formation ${marque.nom}.`;
    const html = enveloppe({ sujet, apercu: ouvert, corps, raison });
    const texte = [
      fr(salut),
      fr(ouvert),
      ...(message ? [message.texte] : []),
      ...(merci?.bouton ? [`${fr(`${merci.bouton.libelle} :`)}\n${merci.bouton.url}`] : []),
      fr(espace),
      `${fr("Me connecter :")}\n${url}`,
      `${fr(note)} ${connexion}.`,
      piedTexte(raison),
    ].join("\n\n");
    return { sujet, html, texte };
  }

  const sujet = "Votre lien de connexion";
  const intro = "Voici votre lien pour vous connecter à votre espace de formation.";
  const note = `Ce lien est valable ${duree.libelle} et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`;
  const corps = [bloc.salut(salut), bloc.paragraphe(intro, 20), bloc.bouton("Me connecter", url), bloc.note(note)].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps });
  const texte = [fr(salut), fr(intro), `${fr("Me connecter :")}\n${url}`, fr(note), piedTexte()].join("\n\n");
  return { sujet, html, texte };
}
