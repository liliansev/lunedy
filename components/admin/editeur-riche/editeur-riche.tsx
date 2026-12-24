"use client";

import { Extension, type Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Link2Off } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button, Input } from "@/components/admin/controles";
import { BacASableAvecVue } from "@/components/admin/editeur-riche/bac-a-sable-vue";
import { BoutonOutil, RangeeOutils, sourceDuModele, type Mise } from "@/components/admin/editeur-riche/barre";
import { CLASSES, creerMarkdown, extensionsDeBase, ressembleAMarkdown } from "@/components/admin/editeur-riche/extensions";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Éditeur « ce qu'on voit est ce qu'on obtient » (Tiptap) de l'éditeur Markdown de l'administration : on écrit dans le
// rendu de la page de l'élève (mêmes classes que ContenuMarkdown), et le texte enregistré reste du Markdown.
// Chargé à la demande (next/dynamic, editeur-markdown.tsx) : Tiptap ne pèse que sur les pages qui l'ouvrent.
// Fidélité : rien n'est renvoyé à l'appelant tant que l'on n'a rien changé, et un texte ramené à son état de départ
// (annuler) rend le Markdown d'origine, octet pour octet. Une leçon importée de Circle s'ouvre et se réenregistre donc
// sans être réécrite. Une fois modifié, le texte est réécrit par extensions.ts (contrôle d'aller-retour sur les vraies
// leçons : même rendu pour l'élève).

const markdown = creerMarkdown();

type Etat = Record<Exclude<Mise, "lien">, boolean> & { lien: boolean };

// Une adresse saisie sans protocole (« exemple.fr ») devient https:// ; les chemins du site (/api/lecons/…, /formations/…),
// les ancres et mailto: restent tels quels.
function adresse(saisie: string) {
  const url = saisie.trim();
  if (!url || /^(https?:\/\/|mailto:|\/|#)/i.test(url)) return url;
  return `https://${url}`;
}

// Refus, avant application, d'un ajout qui ferait dépasser la limite au texte visible (voir plus bas l'appel). La
// limite de chaque éditeur est tenue à part, mise à jour quand la prop change.
const LIMITES = new WeakMap<Editor, number | undefined>();
const LimiteLongueur = Extension.create({
  name: "limiteLongueur",
  addProseMirrorPlugins() {
    const editeur = this.editor;
    return [
      new Plugin({
        filterTransaction: (tr, etat) => {
          const max = LIMITES.get(editeur);
          if (!max || !tr.docChanged) return true;
          const apres = tr.doc.textContent.length;
          return apres <= max || apres <= etat.doc.textContent.length;
        },
      }),
    ];
  },
});

export default function EditeurRiche({
  id,
  valeur,
  onChange,
  onBlur,
  libelle,
  placeholder,
  maxLength,
  decritPar,
  invalide,
  bacASable,
  outils,
  aCote,
  autoFocus,
  compact,
}: {
  id: string;
  valeur: string;
  onChange: (valeur: string) => void;
  onBlur?: () => void;
  libelle: string;
  placeholder?: string;
  maxLength?: number;
  decritPar?: string;
  invalide?: boolean;
  bacASable?: boolean;
  outils?: ReactNode;
  // Au bout de la barre : la bascule vers le Markdown brut.
  aCote?: ReactNode;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  // Texte reçu et sa forme réécrite : un document qui se réécrit comme au départ rend le texte reçu, pas sa réécriture.
  const depart = useRef({ source: valeur, reecrit: markdown.versMarkdown(markdown.versJSON(valeur)) });
  // Dernier texte remis à l'appelant (ou reçu de lui).
  const emis = useRef(valeur);
  const rappels = useRef({ onChange, onBlur, maxLength });
  useEffect(() => {
    rappels.current = { onChange, onBlur, maxLength };
  });
  const [lienOuvert, setLienOuvert] = useState(false);
  const [url, setUrl] = useState("");
  const editeurRef = useRef<Editor | null>(null);
  const champUrl = useId();

  const extensions = useMemo(
    () => [
      ...extensionsDeBase().filter((e) => e.name !== "bacASable"),
      BacASableAvecVue,
      Placeholder.configure({ placeholder: placeholder ?? "", showOnlyCurrent: false }),
      // Limite de longueur (message de fin, aide, corrigé) : un ajout qui ferait dépasser le texte visible est refusé
      // avant d'être appliqué, sans rien défaire d'autre ; les suppressions passent toujours. Le Markdown, un peu plus
      // long que le texte visible (syntaxe), est revérifié à chaque modification plus bas.
      LimiteLongueur,
      // ⌘K : la fenêtre du lien (la recherche de l'administration ignore une touche déjà traitée).
      Extension.create({
        name: "raccourcisEditeur",
        addKeyboardShortcuts: () => ({
          "Mod-k": () => {
            ouvrirLien();
            return true;
          },
        }),
      }),
    ],
    // Le schéma est fixé à la création ; le texte indicatif ne change pas en cours de route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const editeur = useEditor({
    extensions,
    content: markdown.versJSON(valeur),
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": libelle,
        ...(decritPar ? { "aria-describedby": decritPar } : {}),
        ...(invalide ? { "aria-invalid": "true" } : {}),
        spellcheck: "true",
        class: cn(
          CLASSES.racine,
          "min-h-full outline-none",
          // Texte indicatif sur le premier paragraphe vide.
          "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-indicatif [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
          // Nœud choisi (séparateur, image) : le contour de sélection du produit, seulement quand l'éditeur a le focus.
          // Un texte qui commence par un séparateur s'ouvre avec ce séparateur choisi : sans cette condition, un cadre
          // orange vide coiffait la description avant tout clic (leçons venues de Circle, 2026-12-16).
          "[&.ProseMirror-focused_.ProseMirror-selectednode]:outline-2 [&.ProseMirror-focused_.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-focused_.ProseMirror-selectednode]:outline-primary",
          // Le séparateur prend un peu d'air pour se laisser cliquer, comme une ligne.
          "[&_hr]:my-1.5 [&_hr]:border-line-strong",
        ),
      },
      // Texte brut qui ressemble à du Markdown (copié d'un fichier .md, d'une IA) : lu comme du Markdown. Le HTML collé
      // (page web, Google Docs, Notion) passe par le schéma : seul ce qu'il connaît reste (pas de couleurs, de polices).
      handlePaste: (view, event) => {
        const html = event.clipboardData?.getData("text/html") ?? "";
        const texte = event.clipboardData?.getData("text/plain") ?? "";
        if (html.trim() || !texte || !ressembleAMarkdown(texte)) return false;
        if (view.state.selection.$from.parent.type.spec.code) return false;
        editeurRef.current?.commands.insertContent(markdown.versJSON(texte));
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const reecrit = markdown.versMarkdown(editor.getJSON());
      const texte = reecrit === depart.current.reecrit ? depart.current.source : reecrit;
      const { maxLength: max, onChange: changer } = rappels.current;
      // Le Markdown dépasse encore (syntaxe en plus du texte visible) : le texte est transmis quand même, pour que
      // l'appelant et l'éditeur ne divergent jamais, et l'enregistrement le refusera avec la même limite.
      if (max && texte.length > max && emis.current.length <= max)
        toast.error(`Texte trop long${FINE}: ${formaterNombre(max)} caractères au plus, en Markdown.`);
      if (texte === emis.current) return;
      emis.current = texte;
      changer(texte);
    },
    onBlur: () => rappels.current.onBlur?.(),
  });
  useEffect(() => {
    editeurRef.current = editeur;
  }, [editeur]);
  useEffect(() => {
    if (editeur) LIMITES.set(editeur, maxLength);
  }, [editeur, maxLength]);

  // Texte changé par l'appelant (brouillon repris, « Partir du texte par défaut », annulation) : rechargé tel quel.
  useEffect(() => {
    if (!editeur || valeur === emis.current) return;
    emis.current = valeur;
    depart.current = { source: valeur, reecrit: markdown.versMarkdown(markdown.versJSON(valeur)) };
    editeur.commands.setContent(markdown.versJSON(valeur), { emitUpdate: false });
  }, [editeur, valeur]);

  const etat = useEditorState({
    editor: editeur,
    // États actifs pendant que l'on écrit seulement : au repos, le curseur par défaut (début du texte) allumerait un
    // bouton au hasard du premier bloc.
    selector: ({ editor: e }): Etat => {
      const actif = (nom: string, attributs?: Record<string, unknown>) => e.isFocused && e.isActive(nom, attributs);
      return {
        h2: actif("heading", { level: 2 }),
        gras: actif("bold"),
        italique: actif("italic"),
        puces: actif("bulletList"),
        numeros: actif("orderedList"),
        encadre: actif("blockquote"),
        code: actif("code") || actif("codeBlock"),
        lien: e.isActive("link"),
      };
    },
  });

  function ouvrirLien() {
    const e = editeurRef.current;
    if (!e) return;
    setUrl(String(e.getAttributes("link").href ?? ""));
    setLienOuvert(true);
  }

  function appliquerLien() {
    const e = editeurRef.current;
    if (!e) return;
    const href = adresse(url);
    setLienOuvert(false);
    if (!href) {
      e.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const { empty } = e.state.selection;
    if (empty && !e.isActive("link")) {
      // Rien de choisi : l'adresse s'écrit, en lien.
      e.chain()
        .focus()
        .insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] })
        .run();
    } else {
      e.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
  }

  function mettreEnForme(mise: Mise) {
    const e = editeurRef.current;
    if (!e) return;
    const c = e.chain().focus();
    switch (mise) {
      case "h2":
        c.toggleHeading({ level: 2 }).run();
        return;
      case "gras":
        c.toggleBold().run();
        return;
      case "italique":
        c.toggleItalic().run();
        return;
      case "puces":
        c.toggleBulletList().run();
        return;
      case "numeros":
        c.toggleOrderedList().run();
        return;
      case "encadre":
        c.toggleBlockquote().run();
        return;
      case "code": {
        // Code en ligne dans une phrase ; bloc de code sur plusieurs blocs, dans un paragraphe vide, ou pour sortir d'un bloc.
        const { $from, $to, empty } = e.state.selection;
        const enBloc = e.isActive("codeBlock") || $from.parent !== $to.parent || (empty && $from.parent.content.size === 0);
        (enBloc ? c.toggleCodeBlock() : c.toggleCode()).run();
        return;
      }
      case "lien":
        ouvrirLien();
        return;
    }
  }

  function insererBac(texte: string) {
    editeurRef.current
      ?.chain()
      .focus()
      .insertContent({ type: "bacASable", attrs: { source: sourceDuModele(texte) } })
      .run();
  }

  // Le texte défile dans le cadre (comme l'ancien champ) : la barre d'outils reste sous les yeux sur une longue leçon.
  const hauteur = compact ? "min-h-[180px] max-h-[60dvh] overflow-y-auto" : "min-h-[280px] max-h-[75dvh] overflow-y-auto @min-[760px]:min-h-[440px]";

  return (
    <>
      <div className="flex items-center gap-2 border-b border-line bg-surface-2 py-1.5 pr-2 pl-1.5 sm:pr-3 sm:pl-2">
        <RangeeOutils
          bacASable={bacASable}
          insererBac={insererBac}
          focusApresBac={() => editeurRef.current?.view.dom ?? null}
          outils={outils}
          outil={({ mise, libelle: nom, Icone, raccourci }) =>
            mise === "lien" ? (
              <Popover
                key={mise}
                open={lienOuvert}
                onOpenChange={(ouvert) => {
                  if (ouvert) ouvrirLien();
                  else setLienOuvert(false);
                }}
              >
                <BoutonOutil libelle={nom} Icone={Icone} raccourci={raccourci} actif={etat?.lien ?? false} render={<PopoverTrigger />} />
                <PopoverContent align="start" className="w-80" finalFocus={() => editeurRef.current?.view.dom}>
                  <form
                    className="grid gap-2.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      appliquerLien();
                    }}
                  >
                    <PopoverTitle render={<label htmlFor={champUrl} />}>Adresse du lien</PopoverTitle>
                    <Input
                      id={champUrl}
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://… ou /api/lecons/…"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      autoFocus
                    />
                    <div className="flex items-center justify-between gap-2">
                      {etat?.lien ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setLienOuvert(false);
                            editeurRef.current?.chain().focus().extendMarkRange("link").unsetLink().run();
                          }}
                        >
                          <Link2Off strokeWidth={1.75} aria-hidden="true" />
                          Retirer le lien
                        </Button>
                      ) : (
                        <span />
                      )}
                      <Button type="submit" size="sm">
                        Appliquer
                      </Button>
                    </div>
                  </form>
                </PopoverContent>
              </Popover>
            ) : (
              <BoutonOutil key={mise} libelle={nom} Icone={Icone} raccourci={raccourci} actif={etat?.[mise] ?? false} onClick={() => mettreEnForme(mise)} />
            )
          }
        />
        {aCote}
      </div>
      {/* Toute la zone écrit : un clic sous le texte (ou à sa droite, au-delà de la mesure de la leçon) place le curseur à la fin. */}
      <div
        className={cn("grid cursor-text bg-background px-bloc py-[18px]", hauteur)}
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget || !editeur) return;
          e.preventDefault();
          editeur.commands.focus("end");
        }}
      >
        <EditorContent editor={editeur} className="grid min-w-0" />
      </div>
    </>
  );
}
