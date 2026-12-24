import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";
import { marque } from "@/lib/marque";

// E-mail d'essai envoyé à l'administrateur qui règle un nouvel expéditeur (/admin/reglages), avant l'enregistrement :
// si Resend le refuse, rien n'est enregistré et les e-mails des élèves continuent de partir comme avant.
export function emailEssaiExpediteur({ nom, email }: { nom: string | null; email: string }) {
  const sujet = "Essai du nouvel expéditeur";
  const de = nom ? `${email}, au nom de ${guillemets(nom)}` : email;
  const intro = `Ce message part de ${de}, l’expéditeur que vous venez de saisir dans les réglages de l’espace de formation.`;
  const suite = "Resend l’a accepté : les e-mails aux élèves partiront de cette adresse dès que les réglages seront enregistrés.";
  const corps = [bloc.salut("Bonjour,"), bloc.paragraphe(intro), bloc.paragraphe(suite, 0)].join("\n");
  const raison = `Vous recevez ce message parce que vous avez changé l’expéditeur des e-mails dans les réglages de l’espace de formation ${marque.nom}.`;
  const html = enveloppe({ sujet, apercu: intro, corps, raison });
  const texte = [fr("Bonjour,"), fr(intro), fr(suite), piedTexte(raison)].join("\n\n");
  return { sujet, html, texte };
}
