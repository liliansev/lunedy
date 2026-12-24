import { bloc, COULEURS, echapper, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { rendreMessage } from "@/emails/fin";
import { guillemets } from "@/lib/typographie";
import { marque } from "@/lib/marque";

// E-mails des automatisations (lib/actions-automatisations.ts).

const VARIABLE_PRENOM = /\{\{\s*prenom\s*\}\}/gi;

// Objet avec {{prenom}} : remplacé par le prénom, ou effacé avec l'espace qui le précède (« Bravo {{prenom}} ! » →
// « Bravo ! »). Texte brut : passe par la typographie française, jamais par le Markdown.
export function objetAvecPrenom(objet: string, prenom?: string) {
  const brut = prenom ? objet.replace(VARIABLE_PRENOM, () => prenom) : objet.replace(/[ \t]*\{\{\s*prenom\s*\}\}/gi, "");
  return fr(brut.trim());
}

// « Envoyer un e-mail au membre » : objet et message écrits par l'équipe (Markdown réduit des messages de fin, rendu sûr,
// {{prenom}} remplacé), dans l'enveloppe du projet, puis le lien pour ne plus recevoir ces e-mails (préférence
// `emailsAutomatisations`, lib/compte.ts). Sans salutation ajoutée : le texte est celui de l'équipe en entier.
export function emailAutomatisation({
  objet,
  message,
  prenom,
  desabonnement,
}: {
  objet: string;
  message: string;
  prenom?: string;
  desabonnement: string | null;
}) {
  const sujet = objetAvecPrenom(objet, prenom);
  const rendu = rendreMessage(message, prenom);
  const pourquoi = `Vous recevez ce message parce que vous êtes membre de l’espace de formation ${marque.nom}.`;
  const couper = "Trop d’e-mails ?";
  const apercu =
    rendu.texte
      .split("\n")
      .find((l) => l.trim())
      ?.slice(0, 140) ?? sujet;
  const corps = [rendu.html, desabonnement ? bloc.note(couper, { libelle: "Ne plus recevoir ces e-mails", url: desabonnement }) : null]
    .filter(Boolean)
    .join("\n");
  const html = enveloppe({ sujet, apercu, corps, raison: pourquoi });
  const texte = [rendu.texte, desabonnement ? `${fr(couper)} ${fr("Ne plus recevoir ces e-mails :")}\n${desabonnement}` : null, piedTexte(pourquoi)]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}

export type MembreAlerte = { nom: string; email: string; fiche: string; quand: string };

// « M'envoyer une alerte » : un e-mail à l'adresse de contact par automatisation et par tour (une minute), qui regroupe
// les membres concernés depuis le précédent : déclencheur, message de l'équipe, puis chaque membre (nom, adresse, lien
// vers sa fiche). Au-delà de 50 membres, le compte des autres et un bouton vers la liste des élèves de cette alerte.
// Sobre, sans salutation : un message de service.
export function emailAlerteAutomatisation({
  automatisation,
  declencheur,
  message,
  membres,
  autres,
  liste,
}: {
  automatisation: string;
  declencheur: string;
  message: string | null;
  membres: MembreAlerte[];
  autres: number;
  // Liste des élèves de cette alerte (tous, au-delà des 50 nommés ici)
  liste: string;
}) {
  const total = membres.length + autres;
  const sujet = fr(`Automatisation ${guillemets(automatisation)} : ${total} membre${total > 1 ? "s" : ""}`);
  const resume = `${declencheur} : l’automatisation ${guillemets(automatisation)} s’est déclenchée pour ${total > 1 ? `${total} membres` : "un membre"}.`;
  const pourquoi = "Vous recevez ce message parce qu’une automatisation de l’espace de formation vous alerte, à l’adresse de contact des réglages.";
  const lignes = membres.map(
    (m) =>
      `<li style="margin:0 0 8px"><a href="${echapper(m.fiche)}" style="color:${COULEURS.encre};text-decoration:underline">${echapper(fr(m.nom))}</a> · ${echapper(m.email)} · ${echapper(fr(m.quand))}</li>`,
  );
  const corps = [
    bloc.paragraphe(resume),
    message ? bloc.citation(message) : null,
    `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:15px;line-height:1.5;color:${COULEURS.encre2}">${lignes.join("")}</ul>`,
    autres ? bloc.paragraphe(`Et ${autres} autre${autres > 1 ? "s" : ""}.`, 16) : null,
    autres ? bloc.bouton(`Voir les ${total} membres`, liste) : null,
  ]
    .filter(Boolean)
    .join("\n");
  const html = enveloppe({ sujet, apercu: resume, corps, raison: pourquoi });
  const texte = [
    fr(resume),
    message ? fr(message) : null,
    membres.map((m) => `- ${fr(m.nom)} · ${m.email} · ${fr(m.quand)}\n  ${m.fiche}`).join("\n"),
    autres ? `${fr(`Et ${autres} autre${autres > 1 ? "s" : ""}. Voir les ${total} membres :`)}\n${liste}` : null,
    piedTexte(pourquoi),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { sujet, html, texte };
}
