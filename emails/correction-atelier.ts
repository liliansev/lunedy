import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Retour de l'équipe sur un livrable d'atelier : la leçon, le retour en entier (il est court), un bouton vers
// l'atelier. « Retour » pour l'avis de l'équipe, « corrigé type » pour la solution (vocabulaire unique, revue E-32).
// `auteur` : qui a relu ; sans lui, la phrase parle de l'équipe.
export function emailCorrectionAtelier({
  prenom,
  lecon,
  correction,
  url,
  auteur,
}: {
  prenom?: string;
  lecon: string;
  correction: string;
  url: string;
  auteur?: string;
}) {
  const salut = prenom ? `Bonjour ${prenom},` : "Bonjour,";
  const titre = guillemets(lecon);
  const sujet = fr(`Retour sur votre livrable pour l’atelier ${titre}`);
  const intro = auteur ? `${auteur} a relu votre livrable pour l’atelier ${titre} :` : `Voici le retour de l’équipe sur votre livrable pour l’atelier ${titre} :`;
  const pourquoi = "Vous recevez ce message parce que vous avez déposé un livrable sur votre espace de formation.";
  const corps = [bloc.salut(salut), bloc.paragraphe(intro), bloc.citation(correction), bloc.bouton("Revoir l’atelier", url)].join("\n");
  const html = enveloppe({ sujet, apercu: intro, corps, raison: pourquoi });
  const texte = [fr(salut), fr(intro), fr(correction), `${fr("Revoir l’atelier :")}\n${url}`, piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}
