import { bloc, COULEURS, echapper, enveloppe, fr, piedTexte } from "@/emails/enveloppe";
import { guillemets } from "@/lib/typographie";

// Message de fin d'un module ou d'une formation, écrit par l'administration dans le constructeur (Markdown,
// {{prenom}}), puis un bouton vers la suite.

// Styles repris des blocs de l'enveloppe (paragraphe en encre 2, encre du salut) : mêmes couleurs, sans les recopier.
const styleDe = (html: string) => /style="([^"]*)"/.exec(html)?.[1] ?? "";
// Lus à chaque usage, comme les couleurs : la marque est celle de l'organisme courant
const paragraphe = () => styleDe(bloc.paragraphe(""));
const styleGras = () => `font-weight:600;color:${COULEURS.encre}`;
const styleLien = () => `color:${COULEURS.encre};text-decoration:underline`;

// Le prénom entre après le rendu, à la place de ce signet (caractère d'usage privé) : un prénom qui contient des
// astérisques ou des crochets reste du texte, jamais de la mise en forme.
const SIGNET = "";
const VARIABLE_PRENOM = /\{\{\s*prenom\s*\}\}/gi;

// Gras (**…** ou __…__), italique (*…* ou _…_ hors d'un mot), lien [libellé](https://…) et adresse nue en http(s).
// Un lien vers autre chose que http(s) (javascript:, mailto:) n'est pas reconnu : il reste du texte, échappé.
const EN_LIGNE = new RegExp(
  [
    String.raw`\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)`,
    String.raw`\*\*(.+?)\*\*`,
    String.raw`__(.+?)__`,
    String.raw`\*([^*\s](?:[^*]*[^*\s])?)\*`,
    String.raw`(?<![\p{L}\p{N}_])_([^_\s](?:[^_]*[^_\s])?)_(?![\p{L}\p{N}_])`,
    String.raw`(https?:\/\/[^\s<>]*[^\s<>.,;:!?»)\]'"])`,
  ].join("|"),
  "gu",
);

type Rendu = { html: string; texte: string };

// Texte d'une ligne, déjà passé par la typographie française : tout ce qui n'est pas reconnu est échappé.
function enLigne(source: string, profondeur = 0): Rendu {
  let html = "";
  let texte = "";
  let dernier = 0;
  for (const m of source.matchAll(EN_LIGNE)) {
    const avant = source.slice(dernier, m.index);
    html += echapper(avant);
    texte += avant;
    dernier = m.index + m[0].length;
    const [brut, libelle, url, gras, gras2, italique, italique2, nue] = m;
    // Mise en forme imbriquée sur deux niveaux au plus (un lien en gras) ; au-delà, le texte reste tel quel.
    const dedans = (contenu: string) => (profondeur < 2 ? enLigne(contenu, profondeur + 1) : { html: echapper(contenu), texte: contenu });
    if (url) {
      const l = dedans(libelle);
      html += `<a href="${echapper(url)}" style="${styleLien()}">${l.html}</a>`;
      texte += `${l.texte} (${url})`;
    } else if (gras ?? gras2) {
      const g = dedans(gras ?? gras2);
      html += `<strong style="${styleGras()}">${g.html}</strong>`;
      texte += g.texte;
    } else if (italique ?? italique2) {
      const i = dedans(italique ?? italique2);
      html += `<em>${i.html}</em>`;
      texte += i.texte;
    } else if (nue) {
      html += `<a href="${echapper(nue)}" style="${styleLien()}">${echapper(nue)}</a>`;
      texte += nue;
    } else {
      html += echapper(brut);
      texte += brut;
    }
  }
  const reste = source.slice(dernier);
  return { html: html + echapper(reste), texte: texte + reste };
}

type Liste = { liste: "ul" | "ol"; elements: string[] };
type Bloc = { paragraphe: string[]; titre: boolean } | Liste;

// Paragraphes séparés par une ligne vide (un retour simple passe à la ligne), listes à puces (-, *, +) ou numérotées
// (1. ou 1)), titres (#) rendus en paragraphe gras. Le reste (images, code, HTML, tableaux) s'écrit tel quel.
function decouper(markdown: string): Bloc[] {
  const blocs: Bloc[] = [];
  // Bloc en cours, que la ligne suivante peut prolonger ; une ligne vide ou un titre le ferme.
  let paragraphe = null as string[] | null;
  let liste = null as Liste | null;
  for (const brute of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const ligne = brute.trim();
    const puce = /^[-*+]\s+(.+)$/.exec(ligne);
    const numero = /^\d{1,3}[.)]\s+(.+)$/.exec(ligne);
    const titre = /^#{1,6}\s+(.+)$/.exec(ligne);
    if (!ligne || titre) {
      paragraphe = liste = null;
      if (titre) blocs.push({ paragraphe: [titre[1]], titre: true });
    } else if (puce || numero) {
      const type = puce ? "ul" : "ol";
      const element = (puce ?? numero)![1];
      paragraphe = null;
      if (liste?.liste === type) liste.elements.push(element);
      else blocs.push((liste = { liste: type, elements: [element] }));
    } else if (liste && /^\s{2,}/.test(brute)) {
      // Ligne en retrait sous un élément de liste : la suite de cet élément.
      liste.elements[liste.elements.length - 1] += ` ${ligne}`;
    } else if (paragraphe) paragraphe.push(ligne);
    else {
      liste = null;
      blocs.push({ paragraphe: (paragraphe = [ligne]), titre: false });
    }
  }
  return blocs;
}

// Markdown réduit d'un e-mail, en HTML sûr (styles en ligne) et en texte brut.
export function rendreMessage(markdown: string, prenom?: string): Rendu {
  // Sans prénom connu, la variable s'efface avec l'espace qui la précède (« Salut {{prenom}}, » → « Salut, »).
  const source = prenom ? markdown.replace(VARIABLE_PRENOM, SIGNET) : markdown.replace(/[ \t]*\{\{\s*prenom\s*\}\}/gi, "");
  const ligne = (contenu: string) => enLigne(fr(contenu));
  const html: string[] = [];
  const texte: string[] = [];
  for (const b of decouper(source)) {
    if ("liste" in b) {
      const elements = b.elements.map(ligne);
      html.push(
        `<${b.liste} style="${paragraphe()};padding:0 0 0 22px">${elements.map((e) => `<li style="margin:0 0 6px">${e.html}</li>`).join("")}</${b.liste}>`,
      );
      texte.push(elements.map((e, i) => `${b.liste === "ol" ? `${i + 1}.` : "-"} ${e.texte}`).join("\n"));
    } else {
      const lignes = b.paragraphe.map(ligne);
      html.push(`<p style="${b.titre ? `${paragraphe()};${styleGras()}` : paragraphe()}">${lignes.map((l) => l.html).join("<br>")}</p>`);
      texte.push(lignes.map((l) => l.texte).join("\n"));
    }
  }
  // Remplacement par une fonction : un prénom qui contient « $& » ou « $1 » reste tel quel.
  const remettre = (contenu: string, valeur: string) => (prenom ? contenu.replaceAll(SIGNET, () => valeur) : contenu);
  return { html: remettre(html.join("\n"), echapper(prenom ?? "")), texte: remettre(texte.join("\n\n"), prenom ?? "") };
}

// `portee` : module ou formation terminé ; `suite` : le module suivant, ou la page de la formation.
export function emailFin({
  portee,
  titre,
  message,
  prenom,
  suite,
}: {
  portee: "module" | "formation";
  titre: string;
  message: string;
  prenom?: string;
  suite: { libelle: string; url: string };
}) {
  const nom = guillemets(titre);
  const sujet = fr(portee === "module" ? `Bravo, vous avez terminé ${nom}` : `Bravo, vous avez terminé la formation ${nom}`);
  const pourquoi =
    portee === "module"
      ? "Vous recevez ce message parce que vous avez terminé un module sur votre espace de formation."
      : "Vous recevez ce message parce que vous avez terminé une formation sur votre espace de formation.";
  const rendu = rendreMessage(message, prenom);
  // Aperçu dans la boîte de réception : la première ligne du message (le salut, en général).
  const apercu =
    rendu.texte
      .split("\n")
      .find((l) => l.trim())
      ?.slice(0, 140) ?? sujet;
  const corps = [rendu.html, bloc.bouton(suite.libelle, suite.url)].join("\n");
  const html = enveloppe({ sujet, apercu, corps, raison: pourquoi });
  const texte = [rendu.texte, `${fr(`${suite.libelle} :`)}\n${suite.url}`, piedTexte(pourquoi)].join("\n\n");
  return { sujet, html, texte };
}
