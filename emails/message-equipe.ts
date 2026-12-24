import { objetAvecPrenom } from "@/emails/automatisation";
import { enveloppe, piedTexte } from "@/emails/enveloppe";
import { rendreMessage } from "@/emails/fin";
import { marque } from "@/lib/marque";

// « Écrire à l'élève » : objet et message écrits par l'équipe, en Markdown réduit comme les messages de fin et les
// automatisations ({{prenom}} remplacé, rendu sûr), dans l'enveloppe commune. Un message d'une personne à une autre :
// ni salutation ajoutée, ni lien de désabonnement ; l'élève répond à l'e-mail, et sa réponse va à l'adresse de contact
// (Reply-To, lib/email.ts).
export function emailMessageEquipe({ objet, message, prenom }: { objet: string; message: string; prenom?: string }) {
  const sujet = objetAvecPrenom(objet, prenom);
  const rendu = rendreMessage(message, prenom);
  const raison = `Vous recevez ce message de l’équipe de l’espace de formation ${marque.nom}. Pour lui répondre, répondez simplement à cet e-mail.`;
  const apercu =
    rendu.texte
      .split("\n")
      .find((l) => l.trim())
      ?.slice(0, 140) ?? sujet;
  const html = enveloppe({ sujet, apercu, corps: rendu.html, raison });
  const texte = [rendu.texte, piedTexte(raison)].join("\n\n");
  return { sujet, html, texte };
}
