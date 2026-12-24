"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/token-input";
import { cn } from "cn";
import { XIcon } from "lucide-react";

// Champ de texte mêlé de jetons (personnes, tags) : dessiné comme une zone de texte du projet, jetons en pastilles des
// puces du Combobox. Le texte indicatif passe par aria-placeholder, affiché tant que le champ est vide.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function TokenInputEditor({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TokenInputEditor>>) {
  return (
    <Base.TokenInputEditor
      className={cn(
        "block min-h-(--h-controle) w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 py-2 text-base leading-[1.6] max-sm:py-[5px] break-words whitespace-pre-wrap text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil outline-none hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] focus-visible:outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[empty]:before:pointer-events-none data-[empty]:before:text-indicatif data-[empty]:before:content-[attr(aria-placeholder)]",
        className,
      )}
      {...props}
    />
  );
}

function TokenInputToken({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TokenInputToken>>) {
  return (
    <Base.TokenInputToken
      className={cn(
        "mx-px inline-flex h-[24px] max-w-full items-center gap-1 rounded-full border border-line bg-surface-2 px-2 align-[-2px] text-xs font-medium whitespace-nowrap text-ink data-[selected]:border-cta data-[selected]:bg-choisi data-[pending]:opacity-60 data-[unresolved]:border-dashed has-[[data-slot=token-input-token-remove]]:pr-0.5",
        className,
      )}
      {...props}
    />
  );
}

// Croix d'un jeton (le clavier retire par retour arrière, d'où son absence de l'arbre d'accessibilité).
function TokenInputTokenRemove({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.TokenInputTokenRemove>>) {
  return (
    <Base.TokenInputTokenRemove
      className={cn(
        "inline-flex size-5 shrink-0 cursor-default items-center justify-center rounded-full text-ink-3 hover:bg-hover hover:text-ink [&_svg]:size-3",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.TokenInputTokenRemove>
  );
}

const TokenInput = Base.TokenInput;
const createTokenInputController = Base.createTokenInputController;

export type { Token, TokenInputValue, TokenInputController, TokenInputValueChangeDetails } from "@ui-sdk/react/token-input";

export { TokenInput, TokenInputEditor, TokenInputToken, TokenInputTokenRemove, createTokenInputController };
