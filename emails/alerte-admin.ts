import { bloc, enveloppe, fr, piedTexte } from "@/emails/enveloppe";

// Alerte à l'adresse de contact des réglages (lib/offres.ts, alerterAdmin) : ce qui s'est passé, les faits utiles en
// lignes « Libellé : valeur » (événement, session, offre, erreur), ce qu'il faut faire, puis un bouton vers la page où
// agir. Sobre, sans salutation : c'est un message de service lu par l'équipe.
export function emailAlerteAdmin({
  sujet,
  resume,
  faits,
  aFaire,
  lien,
}: {
  sujet: string;
  // Une phrase : ce qui s'est passé
  resume: string;
  // Valeurs vides ou nulles écartées
  faits: [libelle: string, valeur: string | null | undefined][];
  aFaire: string;
  lien?: { libelle: string; url: string };
}) {
  const titre = fr(`Alerte : ${sujet}`);
  const lignes = faits.filter((f): f is [string, string] => Boolean(f[1]?.trim()));
  const pourquoi = "Vous recevez ce message parce que votre adresse est l’adresse de contact des réglages de l’espace de formation.";
  const corps = [
    bloc.paragraphe(resume),
    ...(lignes.length ? [bloc.citation(lignes.map(([libelle, valeur]) => `${libelle} : ${valeur}`).join("\n"))] : []),
    bloc.paragraphe(`À faire : ${aFaire}`, lien ? 16 : 0),
    ...(lien ? [bloc.bouton(lien.libelle, lien.url)] : []),
  ].join("\n");
  const html = enveloppe({ sujet: titre, apercu: resume, corps, raison: pourquoi });
  const texte = [
    fr(resume),
    ...(lignes.length ? [lignes.map(([libelle, valeur]) => fr(`${libelle} : ${valeur}`)).join("\n")] : []),
    fr(`À faire : ${aFaire}`),
    ...(lien ? [`${fr(`${lien.libelle} :`)}\n${lien.url}`] : []),
    piedTexte(pourquoi),
  ].join("\n\n");
  return { sujet: titre, html, texte };
}
