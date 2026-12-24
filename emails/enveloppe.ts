import { marque } from "@/lib/marque";
import { COULEURS_LUNEDY } from "@/lib/marque-base";
import { typographie } from "@/lib/typographie";

// Enveloppe commune des e-mails, aux couleurs de l'application en thème clair (un e-mail se lit dans un client de
// messagerie, pas dans l'application) : fond gris très clair, carte blanche aux coins des cartes (22 px) cernée d'un
// filet, bouton en pilule au texte blanc. Les valeurs sont celles de l'application (app/globals.css) : encre aubergine,
// bouton violet et carré jaune du logo ; avec un accent de marque (MARQUE_ACCENT), gris neutres et accent. Tableaux et styles en ligne, sans image ni SVG : le logo est écrit en HTML. Polices
// système : les clients de messagerie chargent mal les polices web (Figtree n'est prise que si elle est installée). Tout
// texte passe par `fr` : espaces fines insécables avant « : ; ! ? % » et dans les guillemets, apostrophes
// typographiques. En tête (2026-12-19) : Apple Mail ne réduit plus la mise en page
// (`x-apple-disable-message-reformatting`), et iOS ne transforme plus en liens bleus les dates, heures et adresses du
// texte (« jeudi 7 janvier à 18:30 »), qui cassaient l'encadré d'un rappel de live (`format-detection`).

// Lues à chaque usage : la marque est celle de l'organisme courant (lib/marque.ts)
export const COULEURS = {
  papier: "#ffffff",
  get papierGris() {
    return marque.accent ? "#f5f5f6" : "#f6f3fc";
  },
  get filet() {
    return marque.accent ? "#e7e7e9" : "#e6e1f1";
  },
  get encre() {
    return marque.accent ? "#18181b" : COULEURS_LUNEDY.encre;
  },
  get encre2() {
    return marque.accent ? "#3f3f46" : "#43386a";
  },
  get encre3() {
    return marque.accent ? "#5d5d66" : "#5f5587";
  },
  // Bouton, texte blanc dessus (4,5:1 au moins)
  get action() {
    return marque.accent?.texte ?? COULEURS_LUNEDY.violet;
  },
  // Carré du logo : un aplat, jamais un texte
  get jaune() {
    return marque.accent?.couleur ?? COULEURS_LUNEDY.jaune;
  },
};
const POLICE = "Figtree,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const fr = (texte: string) => typographie(texte);

// Adresse de contact dans un e-mail : les gabarits écrivent ce jeton, et `envoyerEmail` (lib/email.ts) le remplace
// toujours par l'adresse des réglages (ou l'adresse par défaut), dans le HTML, le texte et les liens mailto:. Seul ce
// jeton est remplacé : une adresse citée dans le corps (celle d'un élève, par exemple) n'est jamais réécrite. Ni
// `fr()` ni `echapper()` ne le modifient (ni espace, ni ponctuation française, ni caractère HTML).
export const JETON_CONTACT = "__CONTACT_ORGANISME__";

export function echapper(texte: string) {
  return texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Blocs du corps : chacun reçoit un texte brut (échappé ici) ou du HTML déjà construit par ces fonctions.
export const bloc = {
  salut: (texte: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.55;color:${COULEURS.encre}">${echapper(fr(texte))}</p>`,
  paragraphe: (texte: string, marge = 16) =>
    `<p style="margin:0 0 ${marge}px;font-size:16px;line-height:1.55;color:${COULEURS.encre2}">${echapper(fr(texte))}</p>`,
  // Citation d'un texte saisi (extrait de commentaire, retour d'atelier) : papier gris, filet, coins de 12 px
  citation: (texte: string) =>
    `<p style="margin:0 0 20px;padding:14px 16px;border:1px solid ${COULEURS.filet};border-radius:12px;background:${COULEURS.papierGris};font-size:15px;line-height:1.55;color:${COULEURS.encre};white-space:pre-line">${echapper(fr(texte))}</p>`,
  // Encadré d'un moment (le live d'un rappel, une session) : papier gris, coins de 12 px, titre en encre 16 px 600 (voix
  // Title), puis une ligne par information en encre 2 (jamais enchaînées par des « · », qui cassent n'importe où au
  // téléphone) et, en dernier, un lien éventuel (la classe virtuelle) en encre soulignée, nommé et seul sur sa
  // ligne ; l'adresse en clair reste dans la version texte.
  encadre: (titre: string, lignes: string | string[], lien?: { texte: string; url: string }) => {
    const texte = (Array.isArray(lignes) ? lignes : [lignes]).map((l) => echapper(fr(l)));
    if (lien) texte.push(`<a href="${echapper(lien.url)}" style="color:${COULEURS.encre};text-decoration:underline">${echapper(fr(lien.texte))}</a>`);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr><td bgcolor="${COULEURS.papierGris}" style="padding:14px 16px;border:1px solid ${COULEURS.filet};border-radius:12px;background:${COULEURS.papierGris}"><p style="margin:0 0 6px;font-size:16px;line-height:1.35;font-weight:600;color:${COULEURS.encre}">${echapper(fr(titre))}</p><p style="margin:0;font-size:15px;line-height:1.6;color:${COULEURS.encre2}">${texte.join("<br>")}</p></td></tr></table>`;
  },
  // Bouton principal : pilule violette au texte blanc (9,9:1), 46 px de haut au doigt (16 px, marges de 15 × 24).
  // Outlook ignore les coins : la pilule y devient un rectangle, toujours lisible.
  bouton: (libelle: string, url: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px"><tr><td bgcolor="${COULEURS.action}" style="border-radius:999px;background:${COULEURS.action}"><a href="${echapper(url)}" style="display:inline-block;padding:15px 24px;border-radius:999px;background:${COULEURS.action};color:#ffffff;font-family:${POLICE};font-size:16px;font-weight:600;line-height:16px;text-decoration:none">${echapper(fr(libelle))}</a></td></tr></table>`,
  // Note sous le bouton, 13 px encre 3, avec un lien éventuel en encre soulignée ; plusieurs lignes (une liste de
  // contacts) passent chacune à la ligne
  // `titre` : première ligne en gras (« Vos contacts »)
  note: (texte: string | string[], lien?: { libelle: string; url: string }, titre?: string) => {
    const suite = lien ? ` <a href="${echapper(lien.url)}" style="color:${COULEURS.encre};text-decoration:underline">${echapper(lien.libelle)}</a>.` : "";
    const lignes = [
      ...(titre ? [`<strong style="font-weight:600;color:${COULEURS.encre2}">${echapper(fr(titre))}</strong>`] : []),
      ...(Array.isArray(texte) ? texte : [texte]).map((l) => echapper(fr(l))),
    ].join("<br>");
    return `<p style="margin:20px 0 0;font-size:13px;line-height:1.55;color:${COULEURS.encre3}">${lignes}${suite}</p>`;
  },
};

// Logo écrit en HTML (pas d'image : bloquée par défaut dans plusieurs messageries) : le monogramme (initiale dans un
// carré d'accent de 28 px, encre lisible calculée sur l'accent), puis le nom de la marque.
const mot = () =>
  `<td valign="bottom" style="padding:0 0 1px 10px;font-family:${POLICE};font-size:19px;line-height:19px;font-weight:700;letter-spacing:-0.02em;color:${COULEURS.encre}">${echapper(marque.nomCourt)}</td>`;
const signe = () =>
  `<td width="28" height="28" align="center" valign="middle" bgcolor="${COULEURS.jaune}" style="width:28px;height:28px;background:${COULEURS.jaune};border-radius:7px;font-family:${POLICE};font-size:17px;line-height:28px;font-weight:700;color:${marque.accent?.encre ?? COULEURS_LUNEDY.encre}">${echapper(marque.initiale)}</td>`;
const logo = () => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
${signe()}
${mot()}
</tr></table>`;

// Après le texte d'aperçu, des caractères invisibles : sans eux, Gmail et Apple Mail complètent l'aperçu de la liste
// des messages avec le début du corps (« Bonjour Camille, … »), qui répète ce qu'on vient de lire.
const BOURRAGE_APERCU = "&#847;&zwnj;&nbsp;".repeat(90);

const lienPied = (libelle: string, url: string) =>
  `<a href="${echapper(url)}" style="color:${COULEURS.encre3};text-decoration:underline">${echapper(libelle)}</a>`;

// `raison` : pourquoi l'élève reçoit ce message (une phrase, en tête du pied).
export function enveloppe({ sujet, apercu, corps, raison }: { sujet: string; apercu: string; corps: string; raison?: string }) {
  const legaux = marque.liensLegaux.map((l) => lienPied(l.libelle, l.href)).join(" · ");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${echapper(fr(sujet))}</title>
</head>
<body style="margin:0;padding:0;background:${COULEURS.papierGris};font-family:${POLICE};color:${COULEURS.encre};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${echapper(fr(apercu))}${BOURRAGE_APERCU}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COULEURS.papierGris}" style="background:${COULEURS.papierGris}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px">
<tr><td style="padding:0 4px 18px">${logo()}</td></tr>
<tr><td bgcolor="${COULEURS.papier}" style="padding:24px;background:${COULEURS.papier};border:1px solid ${COULEURS.filet};border-radius:22px;font-family:${POLICE}">
${corps}
</td></tr>
<tr><td style="padding:18px 8px 0;font-family:${POLICE};font-size:12px;line-height:1.55;color:${COULEURS.encre3};text-align:center">
${raison ? `<p style="margin:0 0 8px">${echapper(fr(raison))}</p>` : ""}
<p style="margin:0 0 8px">${echapper(marque.nomCourt)} · ${lienPied(JETON_CONTACT, `mailto:${JETON_CONTACT}`)}</p>
<p style="margin:0">${legaux}</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

// Pied de la version texte : raison, contact, pages légales, mention des marques.
export function piedTexte(raison?: string) {
  const legaux = marque.liensLegaux.map((l) => `${l.libelle} : ${l.href}`).join("\n");
  return [raison ? fr(raison) : null, fr(`${marque.nomCourt} · ${JETON_CONTACT}`), fr(legaux)].filter(Boolean).join("\n\n");
}
