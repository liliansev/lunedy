"use client";

import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Braces, ChevronDown, FlaskConical, Globe, SquareFunction, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/admin/controles";
import { BacASableNode } from "@/components/admin/editeur-riche/extensions";
import { typographie } from "@/lib/typographie";
import { lireBacASable, type TypeBacASable } from "@/lib/validations/bac-a-sable";

const TYPES: Record<TypeBacASable, { libelle: string; Icone: LucideIcon }> = {
  expression: { libelle: "Expression n8n", Icone: SquareFunction },
  code: { libelle: "Code JavaScript", Icone: Braces },
  http: { libelle: "Requête HTTP", Icone: Globe },
};

// Bac à sable dans le texte mis en forme : une carte (type, titre, réglage valide ou non) qui ne se modifie pas au fil du
// texte, pour que son JSON reste intact. « Modifier le réglage » déplie le JSON dans un champ ; la page de l'élève et
// l'aperçu de la leçon montrent le bac lui-même.
function VueBacASable({ node, updateAttributes, deleteNode, editor }: ReactNodeViewProps) {
  const source = String(node.attrs.source ?? "");
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const lecture = lireBacASable(source);
  const type = lecture.ok ? TYPES[lecture.config.type] : null;
  const Icone = type?.Icone ?? FlaskConical;
  const titre = lecture.ok ? lecture.config.titre : undefined;
  const modifiable = editor.isEditable;

  return (
    <NodeViewWrapper
      data-drag-handle=""
      // Choisie, la carte prend le contour de sélection de l'éditeur (ProseMirror-selectednode).
      className="rounded-lg border border-line bg-surface-2 px-4 py-3 text-ink"
    >
      <Collapsible open={ouvert} onOpenChange={(valeur) => setOuvert(valeur)} className="grid gap-2.5">
        {/* Étroit (téléphone) : les boutons passent sous le titre plutôt que de le réduire à une lettre. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5" contentEditable={false}>
          <span className="grid size-8 flex-none place-items-center rounded-md bg-surface text-ink-2">
            <Icone className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="grid min-w-40 flex-1 gap-0.5">
            <span className="truncate font-medium">{titre ? typographie(titre) : "Bac à sable"}</span>
            <span className="texte-meta truncate text-ink-3">
              {type ? `Bac à sable · ${type.libelle}` : "Bac à sable"}
              {lecture.ok ? null : " · réglage à corriger"}
            </span>
          </span>
          {modifiable ? (
            <span className="ml-auto flex flex-none items-center gap-1">
              <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="flex-none gap-1.5" />}>
                {ouvert ? "Fermer le réglage" : "Modifier le réglage"}
                <ChevronDown data-chevron className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              </CollapsibleTrigger>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Retirer ce bac à sable"
                title="Retirer ce bac à sable"
                onClick={() => deleteNode()}
                className="flex-none"
              >
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </span>
          ) : null}
        </div>
        {lecture.ok ? null : (
          <p className="texte-meta flex items-start gap-1.5 text-warn-text" contentEditable={false}>
            <TriangleAlert className="mt-px size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
            {typographie(lecture.raison)}
          </p>
        )}
        <CollapsiblePanel className="grid gap-1.5" contentEditable={false}>
          <label htmlFor={id} className="texte-meta text-ink-3">
            Réglage du bac à sable, en JSON (type, titre, consigne, données, attendu)
          </label>
          <textarea
            id={id}
            // Non contrôlé : chaque frappe réécrit le nœud, et un champ contrôlé renverrait alors le curseur en fin de texte.
            defaultValue={source}
            spellCheck={false}
            onChange={(e) => updateAttributes({ source: e.target.value })}
            // Les touches restent dans le champ : ni Entrée ni Retour arrière n'agissent sur le texte autour.
            onKeyDown={(e) => e.stopPropagation()}
            className="field-sizing-content block max-h-[60dvh] min-h-40 w-full resize-y rounded-md border border-control-line bg-surface px-3 py-2.5 font-mono text-base leading-[1.6] text-ink outline-none focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] @min-[760px]:text-[0.8125rem] pointer-coarse:text-base"
          />
        </CollapsiblePanel>
      </Collapsible>
    </NodeViewWrapper>
  );
}

// Le nœud du schéma (extensions.ts), avec sa vue React ; les événements de la carte (boutons, champ) ne passent pas à
// l'éditeur.
export const BacASableAvecVue = BacASableNode.extend({
  addNodeView() {
    return ReactNodeViewRenderer(VueBacASable, {
      stopEvent: ({ event }) =>
        !(event.type === "dragstart" || event.type === "drop") && event.target instanceof HTMLElement && event.target.closest("button, textarea") !== null,
    });
  },
});
