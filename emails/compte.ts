import { bloc, enveloppe, fr, JETON_CONTACT, piedTexte } from "@/emails/enveloppe";
import { INSECABLE } from "@/lib/typographie";
import { marque } from "@/lib/marque";

const salutation = (prenom?: string) => (prenom ? `Bonjour ${prenom},` : "Bonjour,");

// Changement d'adresse, à la nouvelle adresse : l'adresse du compte ne change qu'au clic (lib/auth.ts, emailVerification).
export function emailNouvelleAdresse({ prenom, url, adresse }: { prenom?: string; url: string; adresse: string }) {
  const salut = salutation(prenom);
  const sujet = "Confirmez votre nouvelle adresse";
  const intro = `Vous avez demandé à utiliser ${adresse} pour votre espace de formation ${marque.nom}. Confirmez cette adresse pour qu’elle remplace l’ancienne.`;
  const note = `Ce bouton est valable 1${INSECABLE}heure. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : rien ne change.`;
  const corps = [bloc.salut(salut), bloc.paragraphe(intro, 20), bloc.bouton("Confirmer cette adresse", url), bloc.note(note)].join("\n");
  const raison = `Vous recevez ce message parce que cette adresse a été saisie dans « Mon compte » sur l’espace de formation ${marque.nom}.`;
  const html = enveloppe({ sujet, apercu: intro, corps, raison });
  const texte = [fr(salut), fr(intro), `${fr("Confirmer cette adresse :")}\n${url}`, fr(note), piedTexte(raison)].join("\n\n");
  return { sujet, html, texte };
}

// Changement d'adresse, à l'adresse actuelle : prévient l'élève si quelqu'un d'autre a la main sur sa session.
export function emailAvisChangementAdresse({ prenom, adresse }: { prenom?: string; adresse: string }) {
  const salut = salutation(prenom);
  const sujet = "Changement d’adresse demandé";
  const intro = `Une demande a été faite depuis votre compte pour remplacer cette adresse par ${adresse}. Rien ne change tant que le lien envoyé à ${adresse} n’a pas été ouvert.`;
  const suite = `Si vous n’êtes pas à l’origine de cette demande, écrivez-nous à ${JETON_CONTACT}.`;
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.paragraphe(suite, 0)].join("\n");
  const raison = `Vous recevez ce message pour la sécurité de votre compte sur l’espace de formation ${marque.nom}.`;
  const html = enveloppe({ sujet, apercu: intro, corps, raison });
  const texte = [fr(salut), fr(intro), fr(suite), piedTexte(raison)].join("\n\n");
  return { sujet, html, texte };
}

// Après la suppression du compte : ce qui est effacé, ce qui reste, et à qui écrire.
export function emailCompteSupprime({ prenom }: { prenom?: string }) {
  const salut = salutation(prenom);
  const sujet = "Votre compte a été supprimé";
  const intro = `Votre compte sur l’espace de formation ${marque.nom} a été supprimé, comme vous l’avez demandé : vos accès, votre progression, vos notes et vos livrables sont effacés.`;
  const reste = "Vos questions sous les leçons restent visibles, signées « Ancien élève ». Vos factures restent disponibles auprès du service de paiement.";
  const suite = `Une erreur, ou envie de revenir ? Écrivez-nous à ${JETON_CONTACT}.`;
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.paragraphe(reste), bloc.paragraphe(suite, 0)].join("\n");
  const raison = "Vous recevez ce dernier message parce que vous avez supprimé votre compte.";
  const html = enveloppe({ sujet, apercu: intro, corps, raison });
  const texte = [fr(salut), fr(intro), fr(reste), fr(suite), piedTexte(raison)].join("\n\n");
  return { sujet, html, texte };
}
