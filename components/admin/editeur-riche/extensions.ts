import { mergeAttributes, Node, type AnyExtension, type JSONContent } from "@tiptap/core";
import Heading from "@tiptap/extension-heading";
import Image from "@tiptap/extension-image";
import { ListItem, OrderedList } from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import { TableKit } from "@tiptap/extension-table";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

// Schéma de l'éditeur riche : exactement ce que ContenuMarkdown (components/lecon/contenu-markdown.tsx) sait rendre
// (titres, gras, italique, barré, listes, encadrés, code, liens, séparateurs, tableaux, images jointes, bacs à sable),
// rien de plus. Ce qui n'a pas d'écriture Markdown (souligné) est retiré : rien ne se perd à l'enregistrement.
// Chaque élément porte les classes de ContenuMarkdown : on écrit dans le rendu de la page de l'élève.
// Ce fichier ne dépend ni de React ni du DOM : le contrôle d'aller-retour sur les vraies leçons le charge sous Node.

// Mêmes classes que ContenuMarkdown, élément par élément.
export const CLASSES = {
  racine: "grid max-w-lecon min-w-0 gap-3.5 leading-[1.65] text-ink-2",
  titre: "titre-section mt-2 text-balance text-ink",
  sousTitre: "titre-carte mt-1 text-ink",
  puces: "grid list-disc gap-1.5 pl-[1.4em]",
  numeros: "grid list-decimal gap-1.5 pl-[1.4em]",
  encadre: "grid gap-2 rounded-controle bg-accent-soft px-4 py-3 text-ink",
  blocCode: "texte-meta overflow-x-auto rounded-lg bg-canvas px-4 py-3.5 leading-[1.6] text-on-canvas",
  code: "rounded-chip border border-line bg-surface-2 px-1.5 py-px font-mono text-[0.8125em] text-ink",
  gras: "font-semibold text-ink",
  lien: "lien",
  image: "h-auto max-w-full rounded-lg border border-line",
  tableau: "w-full border border-line text-sm [&_code]:whitespace-nowrap [&_p]:m-0",
  entete: "border-b border-line bg-surface-2 px-3 py-2 text-left font-semibold text-ink",
  cellule: "border-b border-line px-3 py-2",
} as const;

// Bloc ```bac-a-sable : gardé tel quel, texte du bloc compris (le JSON n'est jamais réécrit). Il passe avant le bloc de
// code ordinaire (priorité) et laisse les autres langages à celui-ci. Sa vue (carte et réglage) est posée par
// l'éditeur (bac-a-sable-vue.tsx).
export const BacASableNode = Node.create({
  name: "bacASable",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  priority: 200,
  markdownTokenName: "code",

  addAttributes() {
    return { source: { default: "" } };
  },

  parseHTML() {
    return [{ tag: "div[data-bac-a-sable]", getAttrs: (el) => ({ source: (el as HTMLElement).getAttribute("data-source") ?? "" }) }];
  },

  renderHTML({ node }) {
    return ["div", { "data-bac-a-sable": "", "data-source": node.attrs.source }];
  },

  parseMarkdown: (token) => {
    if (token.type !== "code" || token.lang !== "bac-a-sable") return [];
    return { type: "bacASable", attrs: { source: typeof token.text === "string" ? token.text : "" } };
  },

  renderMarkdown: (node) => {
    const source = String(node.attrs?.source ?? "");
    // Une clôture plus longue que toute suite d'accents graves du JSON (cas rarissime, mais sans perte).
    const plusLongue = Math.max(2, ...(source.match(/`+/g) ?? []).map((s) => s.length));
    const cloture = "`".repeat(plusLongue + 1);
    return `${cloture}bac-a-sable\n${source}\n${cloture}`;
  },
});

// Début de ligne qui ouvrirait un bloc s'il était relu tel quel : titre, encadré, liste, séparateur ou soulignement de
// titre. Le sérialiseur de Tiptap n'échappe que la syntaxe en ligne (*, _, `, [, ], ~, \) : un paragraphe qui commence
// par « 1. », « - » ou « ------- » (écrit échappé par Circle : « 1\. ») redeviendrait une liste ou un séparateur.
const DEBUT_DE_BLOC = /^( {0,3})(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|\d{1,9}(?=[.)](?:\s|$))|[-=](?=[-=\s]*$))/;

function echapperDebutsDeLigne(texte: string) {
  return texte
    .split("\n")
    .map((ligne) =>
      ligne.replace(DEBUT_DE_BLOC, (_tout, espaces: string, marque: string) => (/^\d/.test(marque) ? `${espaces}${marque}\\` : `${espaces}\\${marque}`)),
    )
    .join("\n");
}

// Paragraphe : rendu d'origine, puis débuts de ligne échappés (« 1. » devient « 1\. », « - » devient « \- »). Un
// paragraphe vide (lignes blanches en trop dans le texte d'origine, Entrée deux fois) ne s'écrit pas : Tiptap l'écrirait
// « &nbsp; », un paragraphe blanc que la page de l'élève montrerait alors qu'il n'y était pas.
const ParagrapheSur = Paragraph.extend({
  renderMarkdown(node, helpers, contexte) {
    if (!node.content?.length) return "";
    const rendu = this.parent?.(node, helpers, contexte) ?? "";
    return echapperDebutsDeLigne(rendu);
  },
});

// Titres : h1 et h2 dans la voix des intertitres de la leçon, h3 en titre de carte, comme ContenuMarkdown. Un titre
// vide (« ## » seul, il y en a dans l'import de Circle) est gardé : Tiptap l'effacerait.
const TitreSur = Heading.extend({
  renderHTML({ node, HTMLAttributes }) {
    const niveau = Number(node.attrs.level) || 2;
    const classe = niveau <= 2 ? CLASSES.titre : niveau === 3 ? CLASSES.sousTitre : undefined;
    return [`h${niveau}`, mergeAttributes(HTMLAttributes, classe ? { class: classe } : {}), 0];
  },
  renderMarkdown(node, helpers, contexte) {
    if (!node.content?.length) return "#".repeat(Number(node.attrs?.level) || 1);
    return this.parent?.(node, helpers, contexte) ?? "";
  },
});

const LISTES = new Set(["bulletList", "orderedList", "taskList"]);

// Élément de liste : Tiptap colle les blocs qui suivent le premier paragraphe par un seul retour à la ligne. Deux
// encadrés de suite (ou un encadré puis un bloc de code) ne font alors plus qu'un à la relecture. Une ligne vide les
// sépare ici ; une sous-liste reste collée (liste serrée, comme avant).
const ElementDeListeSur = ListItem.extend({
  renderMarkdown(node, helpers, contexte) {
    const enfants = node.content ?? [];
    const rendu = (n: JSONContent) => this.parent?.(n, helpers, contexte) ?? "";
    if (enfants.slice(1).every((enfant) => LISTES.has(enfant.type ?? "") || enfant.type === "paragraph")) return rendu(node);
    const [premier, ...suite] = enfants;
    let sortie = rendu({ ...node, content: [premier] });
    const marque = /^(\d+[.)] |[-+*] )/.exec(sortie)?.[1] ?? "- ";
    const retrait = " ".repeat(Math.max(2, marque.length));
    suite.forEach((enfant, i) => {
      const texte = helpers.renderChild?.(enfant, i + 1) ?? helpers.renderChildren([enfant]);
      const decale = texte
        .split("\n")
        .map((ligne) => (ligne ? retrait + ligne : ""))
        .join("\n");
      sortie += LISTES.has(enfant.type ?? "") ? `\n${decale}` : `\n\n${decale}`;
    });
    return sortie;
  },
});

// Liste numérotée : le découpage maison de Tiptap perd un bloc de code ou un encadré placé dans un élément (« 1. … »
// puis un bloc ```) et décale les lignes qui suivent. Sans lui, c'est le découpage standard de marked (CommonMark), le
// même que celui de la page de l'élève, et chaque élément est lu comme ceux d'une liste à puces (ListItem).
const ListeNumeroteeSure = OrderedList.extend({
  // Un découpeur qui ne prend jamais rien : marked garde le sien (une valeur vide reprendrait celui de Tiptap).
  markdownTokenizer: { name: "listeNumeroteeStandard", level: "block", start: () => -1, tokenize: () => undefined },
  parseMarkdown: (token, helpers) => {
    if (token.type !== "list" || !token.ordered) return [];
    const debut = typeof token.start === "number" && token.start !== 1 ? { start: token.start } : undefined;
    return { type: "orderedList", ...(debut ? { attrs: debut } : {}), content: token.items ? helpers.parseChildren(token.items) : [] };
  },
});

export function extensionsDeBase(): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false,
      paragraph: false,
      heading: false,
      listItem: false,
      orderedList: false,
      bold: { HTMLAttributes: { class: CLASSES.gras } },
      bulletList: { HTMLAttributes: { class: CLASSES.puces } },
      blockquote: { HTMLAttributes: { class: CLASSES.encadre } },
      code: { HTMLAttributes: { class: CLASSES.code } },
      codeBlock: { HTMLAttributes: { class: CLASSES.blocCode }, enableTabIndentation: true },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: "https",
        // Pas de target ni de rel posés dans le texte : la page de l'élève les ajoute elle-même aux liens externes.
        HTMLAttributes: { class: CLASSES.lien, target: null, rel: null },
      },
    }),
    ParagrapheSur,
    TitreSur,
    ElementDeListeSur,
    ListeNumeroteeSure.configure({ HTMLAttributes: { class: CLASSES.numeros } }),
    TableKit.configure({
      table: { resizable: false, HTMLAttributes: { class: CLASSES.tableau } },
      tableHeader: { HTMLAttributes: { class: CLASSES.entete } },
      tableCell: { HTMLAttributes: { class: CLASSES.cellule } },
    }),
    Image.configure({ inline: false, HTMLAttributes: { class: CLASSES.image, loading: "lazy" } }),
    BacASableNode,
  ];
}

type Marque = { type: string } | string;
type TexteJSON = { text?: string; marks?: Marque[] };
// Membres internes du gestionnaire de Tiptap, relus ici (version figée dans package.json, vérifiée par le contrôle
// d'aller-retour).
type Interne = { codeTypes: Set<string> };

// Texte écrit dans le Markdown : Tiptap code « & », « < » et « > » en entités (« &amp; ») partout, ce que la page de
// l'élève relit bien mais que les e-mails de fin (Markdown réduit, emails/fin.ts) montreraient tels quels. Ici, seuls
// ce qui ouvrirait une balise ou une entité est codé ; « _ » au milieu d'un mot (snake_case) n'est pas échappé, il
// n'y met jamais d'italique. Le reste de l'échappement de Tiptap est gardé.
function encoderTexte(this: Interne, texte: string, node: TexteJSON, parent?: { type?: string }) {
  const dansDuCode =
    (parent?.type != null && this.codeTypes.has(parent.type)) || (node.marks ?? []).some((m) => this.codeTypes.has(typeof m === "string" ? m : m.type));
  if (dansDuCode) return texte;
  return texte
    .replace(/&(?=#?[a-z0-9]+;)/gi, "&amp;")
    .replace(/<(?=[a-z/!?])/gi, "&lt;")
    .replace(/[\\`*[\]~]|_(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])_/gu, (c) => `\\${c}`);
}

export type Markdown = { versJSON: (markdown: string) => JSONContent; versMarkdown: (doc: JSONContent) => string };

// Lecture et écriture du Markdown, avec le schéma ci-dessus.
export function creerMarkdown(extensions: AnyExtension[] = extensionsDeBase()): Markdown {
  const gestionnaire = new MarkdownManager({ extensions });
  Object.assign(gestionnaire, { encodeTextForMarkdown: encoderTexte });
  return {
    // Un texte vide donne un document sans bloc, où l'on ne pourrait ni écrire ni voir le texte indicatif : un paragraphe vide.
    versJSON: (markdown) => {
      const doc = gestionnaire.parse(markdown);
      return doc.content?.length ? doc : { type: "doc", content: [{ type: "paragraph" }] };
    },
    versMarkdown: (doc) => gestionnaire.serialize(doc).replace(/\s+$/, ""),
  };
}

// Texte brut collé qui ressemble à du Markdown (titre, liste, encadré, gras, code, lien) : il est lu comme tel.
export function ressembleAMarkdown(texte: string) {
  return /^(#{1,6} |\s*[-*+] |\s*\d+[.)] |> |```)|\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/m.test(texte);
}
