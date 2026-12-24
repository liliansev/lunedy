import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

const GRAPHEMES = new Intl.Segmenter("fr", { granularity: "grapheme" });

// Réponse ou mention sous une leçon : qui, où, un extrait, les captures jointes, un bouton vers le commentaire, puis le
// lien pour ne plus recevoir ces e-mails (page de confirmation, lib/compte.ts : lienDesabonnement).
// `prenom` : prénom du destinataire, pour saluer comme les autres e-mails (sans lui, « Bonjour, »).
export function emailNotificationCommentaire({
  auteur,
  raison,
  lecon,
  extrait,
  captures = 0,
  url,
  desabonnement,
  prenom,
}: {
  auteur: string;
  raison: "reponse" | "mention";
  lecon: string;
  extrait: string;
  // Nombre de captures jointes au message : elles ne partent pas dans l'e-mail (elles se lisent sur la leçon)
  captures?: number;
  url: string;
  desabonnement: string;
  prenom?: string;
}) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const titre = guillemets(lecon);
  const sujet = fr(raison === "reponse" ? `${auteur} vous a répondu sous ${titre}` : `${auteur} vous a mentionné sous ${titre}`);
  const intro = raison === "reponse" ? `${auteur} a répondu à votre message sous la leçon ${titre} :` : `${auteur} vous a mentionné sous la leçon ${titre} :`;
  // Coupe à 280 caractères visibles, par graphèmes : un emoji (même composé, 👩‍💻) n'est jamais coupé en deux.
  const caracteres = Array.from(GRAPHEMES.segment(extrait), (s) => s.segment);
  const court = caracteres.length > 280 ? `${caracteres.slice(0, 279).join("").trimEnd()}…` : extrait;
  const jointes = captures > 0 ? (captures > 1 ? `${captures} captures jointes, à voir sur la leçon.` : "Une capture jointe, à voir sur la leçon.") : null;
  const pourquoi = "Vous recevez ce message parce qu’on vous a répondu ou mentionné dans les questions d’une leçon.";
  const couper = "Trop d’e-mails ?";
  const corps = [
    bloc.salut(salut),
    bloc.paragraphe(intro),
    bloc.citation(court),
    jointes ? bloc.paragraphe(jointes) : null,
    bloc.bouton("Lire et répondre", url),
    bloc.note(couper, { libelle: "Ne plus recevoir ces e-mails", url: desabonnement }),
  ]
    .filter(Boolean)
    .join("\n");
  const html = enveloppe({ sujet, apercu: court, corps, raison: pourquoi });
  const texte = [
    fr(salut),
    fr(intro),
    guillemets(fr(court)),
    jointes ? fr(jointes) : null,
    `${fr("Lire et répondre :")}\n${url}`,
    `${fr(couper)} ${fr("Ne plus recevoir ces e-mails :")}\n${desabonnement}`,
    piedTexte(pourquoi),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}
