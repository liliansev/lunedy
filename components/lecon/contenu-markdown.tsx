import { ExternalLink } from "lucide-react";
import { Children, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BacASable } from "@/components/bac-a-sable/bac-a-sable";
import { BacMalRegle } from "@/components/bac-a-sable/bac-mal-regle";
import { typographie } from "@/lib/typographie";
import { lireBacASable } from "@/lib/validations/bac-a-sable";

// Espaces insécables et apostrophes du français sur les morceaux de texte d'un élément (pas dans le code : seuls les
// textes directs d'un paragraphe, d'un élément de liste ou d'un titre passent ici).
function francais(children: ReactNode) {
  return Children.map(children, (enfant) => (typeof enfant === "string" ? typographie(enfant) : enfant));
}

// Un bloc sans langage arrive sans classe sur son <code> : le style du code en ligne ne doit pas s'y appliquer.
// Focus clavier (bloc qui défile) : anneau jaune rentré dans le noir du bloc (11,4:1) ; posé dehors, sur le papier,
// le jaune ne se verrait pas (NOUVEAU-F-2).
function BlocCode({ children }: { children?: ReactNode }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label="Bloc de code"
      className="anneau-canevas anneau-dedans texte-meta overflow-x-auto rounded-lg bg-canvas px-4 py-3.5 leading-[1.6] text-on-canvas [&_code]:rounded-none [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[length:inherit] [&_code]:text-inherit"
    >
      {children}
    </pre>
  );
}

// Mise en forme des éléments du Markdown, commune à la leçon et à la consigne d'un bac à sable.
const composants: Components = {
  // Un titre de niveau 1 ou 2 du Markdown devient un intertitre de la leçon (voix Headline, 22 px), sous le h1 de la page.
  h1: ({ children }) => <h2 className="titre-section mt-2 text-balance text-ink">{francais(children)}</h2>,
  h2: ({ children }) => <h2 className="titre-section mt-2 text-balance text-ink">{francais(children)}</h2>,
  h3: ({ children }) => <h3 className="titre-carte mt-1 text-ink">{francais(children)}</h3>,
  p: ({ children }) => <p>{francais(children)}</p>,
  li: ({ children }) => <li>{francais(children)}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{francais(children)}</strong>,
  em: ({ children }) => <em>{francais(children)}</em>,
  ul: ({ children }) => <ul className="grid grid-cols-1 list-disc gap-1.5 pl-[1.4em]">{children}</ul>,
  ol: ({ children }) => <ol className="grid grid-cols-1 list-decimal gap-1.5 pl-[1.4em]">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="grid grid-cols-1 gap-2 rounded-controle bg-accent-soft px-4 py-3 text-ink">{children}</blockquote>,
  pre: BlocCode,
  code: ({ children, className }) =>
    className ? (
      <code className={`font-mono ${className}`}>{children}</code>
    ) : (
      <code className="rounded-chip border border-line bg-surface-2 px-1.5 py-px font-mono text-[0.8125em] text-ink">{children}</code>
    ),
  a: ({ children, href }) => {
    const externe = href?.startsWith("http");
    return externe ? (
      <a href={href} className="lien" target="_blank" rel="noopener noreferrer">
        {children}
        <ExternalLink className="ml-0.5 inline size-[0.85em] -translate-y-px align-baseline" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only"> (nouvel onglet)</span>
      </a>
    ) : (
      <a href={href} className="lien">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      // Images jointes à la leçon (lien signé de courte durée) : pas d'optimisation de Next, chargées à la demande.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" className="h-auto max-w-full rounded-lg border border-line" />
    ) : null,
  // Un tableau plus large que la mesure défile au lieu d'écraser ses colonnes : les en-têtes tiennent sur une ligne et
  // un identifiant en code n'est jamais coupé (« X-Signature-256 » sur trois lignes) ; le texte des cellules passe à la
  // ligne entre les mots.
  table: ({ children }) => (
    <div tabIndex={0} role="region" aria-label="Tableau" className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full text-sm [&_code]:whitespace-nowrap">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-line bg-surface-2 px-3 py-2 text-left font-semibold whitespace-nowrap text-ink">{francais(children)}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2">{francais(children)}</td>,
};

// Consigne d'un bac à sable : Markdown simple (paragraphes, listes, gras, italique, code, liens), mis en forme ici :
// le composant client du bac la reçoit toute prête.
const CONSIGNE = ["p", "strong", "em", "code", "a", "ul", "ol", "li", "br", "del"];

// Bloc ```bac-a-sable : son JSON est lu ici (Zod), puis le bac s'exécute dans le navigateur de l'élève. Mal réglé :
// un encadré qui dit pourquoi, jamais une page en erreur. La clé suit le texte du bloc : dans l'aperçu de l'éditeur,
// un bloc modifié repart de zéro.
function BlocBacASable({ source }: { source: string }) {
  const lecture = lireBacASable(source);
  if (!lecture.ok) return <BacMalRegle raison={lecture.raison} detail={lecture.detail} />;
  const { consigne } = lecture.config;
  return (
    <BacASable
      key={source}
      config={lecture.config}
      consigne={
        consigne ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={composants} allowedElements={CONSIGNE} unwrapDisallowed>
            {consigne}
          </ReactMarkdown>
        ) : undefined
      }
    />
  );
}

// Un bloc de code dont le langage est bac-a-sable devient un bac à sable ; les autres gardent leur rendu.
const composantsLecon: Components = {
  ...composants,
  pre: ({ node, children }) => {
    const code = node?.children[0];
    if (code?.type === "element" && code.tagName === "code") {
      const classes = code.properties.className;
      if (Array.isArray(classes) && classes.includes("language-bac-a-sable")) {
        return <BlocBacASable source={code.children.map((enfant) => (enfant.type === "text" ? enfant.value : "")).join("")} />;
      }
    }
    return <BlocCode>{children}</BlocCode>;
  },
};

// Markdown posé dans un encart déjà titré (corrigé type de l'atelier, sous un h2 en voix Title) : ses titres descendent
// d'un cran, pour ne jamais dépasser le titre de l'encart.
const composantsEncart: Components = {
  ...composantsLecon,
  h1: ({ children }) => <h3 className="titre-carte mt-1 text-ink">{francais(children)}</h3>,
  h2: ({ children }) => <h3 className="titre-carte mt-1 text-ink">{francais(children)}</h3>,
  h3: ({ children }) => <h4 className="mt-1 font-semibold text-ink">{francais(children)}</h4>,
};

// Lecture d'une leçon texte. Le HTML brut du Markdown n'est pas interprété. Mesure de la leçon (max-w-lecon, 560 px) :
// titres, tableaux, blocs de code et paragraphes partagent le bord droit des autres blocs de la leçon. Blocs de code et
// tableaux qui débordent : zones focusables, pour défiler au clavier. `encart` : titres descendus d'un cran (Markdown
// sous le titre d'un encart). `data-markdown` : le texte saisi garde sa longueur (la règle « une ligne sous un titre »
// ne vaut pas pour lui). Une adresse web longue se coupe à la mesure au lieu d'élargir la page au téléphone : chaque
// grille tient sur une colonne qui peut rétrécir (grid-cols-1), et un mot plus long que la ligne passe à la suivante
// (overflow-wrap). Les tableaux gardent leurs mots entiers.
export function ContenuMarkdown({ source, encart = false }: { source: string; encart?: boolean }) {
  return (
    <div data-markdown="" className="grid max-w-lecon min-w-0 grid-cols-1 gap-3.5 leading-[1.65] [overflow-wrap:break-word] text-ink-2">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={encart ? composantsEncart : composantsLecon}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
