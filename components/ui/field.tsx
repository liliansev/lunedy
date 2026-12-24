"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/field";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

import { LIBELLE } from "@/components/ui/label";
import { FINE } from "@/lib/typographie";

// Champ de formulaire : le Field d'UI SDK relie le libellé, la description, l'exemple et l'erreur à son contrôle (id,
// for, aria-describedby, aria-invalid) ; aucun id à poser à la main. Erreur de l'application (React Hook Form, serveur)
// : `invalid` sur le Field et `<FieldError match>{message}</FieldError>` dedans.
type Chaine<P> = Omit<P, "className"> & { className?: string };

// `min-w-0` : dans une grille ou une rangée, un champ ne s'élargit pas à la mesure de son contenu (un menu dont le choix
// ne passe pas à la ligne poussait toute la colonne hors de sa carte au téléphone) ; c'est le contrôle qui tronque.
const fieldVariants = cva("group/field flex w-full min-w-0 gap-2 max-sm:gap-1.5", {
  variants: {
    orientation: {
      vertical: "flex-col",
      // Case ou interrupteur suivi de son libellé (et d'un FieldContent pour libellé et description empilés)
      horizontal: "flex-row items-center has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>button]:mt-px",
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

function Field({ className, orientation = "vertical", ...props }: Chaine<React.ComponentProps<typeof Base.Field>> & VariantProps<typeof fieldVariants>) {
  return <Base.Field data-orientation={orientation} className={cn(fieldVariants({ orientation }), className)} {...props} />;
}

function FieldLabel({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FieldLabel>>) {
  return <Base.FieldLabel className={cn(LIBELLE, "w-fit leading-snug", className)} {...props} />;
}

// Description sous le champ : méta en encre 3, à la mesure du texte ; un lien y est souligné en jaune.
function FieldDescription({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FieldDescription>>) {
  return (
    <Base.FieldDescription
      className={cn(
        "texte-meta max-w-texte text-left leading-normal font-normal text-ink-3 data-[disabled]:opacity-50 [[data-variant=legend]+&]:-mt-1.5",
        "[&>a]:text-accent-text [&>a]:underline [&>a]:decoration-primary/35 [&>a]:decoration-[1.5px] [&>a]:underline-offset-3 [&>a:hover]:decoration-primary",
        className,
      )}
      {...props}
    />
  );
}

// Exemple sous le champ : « Ex. : Gestion de projet, session de mars ». L'exemple ne va jamais dans le champ lui-même : un
// contenu réaliste en texte indicatif se lit comme déjà rempli. Le texte indicatif, s'il en faut un, dit ce qu'on
// attend en deux ou trois mots (« Nom de l'offre »). C'est une description du Field : le contrôle le lit avec son nom.
function FieldExemple({ children, ...props }: Omit<React.ComponentProps<typeof FieldDescription>, "children"> & { children?: React.ReactNode }) {
  return (
    <FieldDescription {...props}>
      Ex.{FINE}: {children}
    </FieldDescription>
  );
}

// Messages qu'UI SDK écrit lui-même (dates, heures) : en anglais, quelle que soit la langue de la page. Ceux du
// navigateur (champ requis, adresse mal formée) sont déjà dans sa langue.
// Bêta UI SDK : messages de validation de DateInput, TimeInput et DatePicker en anglais, traduits ici.
const MESSAGES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Enter a valid date\.$/, () => "Saisissez une date valide."],
  [/^Enter a valid time\.$/, () => "Saisissez une heure valide."],
  [/^This date isn't available\.$/, () => "Cette date n’est pas disponible."],
  [/^Value must be (.+) or later\.$/, (m) => `Saisissez ${m[1]} ou plus tard.`],
  [/^Value must be (.+) or earlier\.$/, (m) => `Saisissez ${m[1]} ou plus tôt.`],
];

function enFrancais(message: string) {
  for (const [motif, traduire] of MESSAGES) {
    const m = message.match(motif);
    if (m) return traduire(m);
  }
  return message;
}

// Erreur du champ : n'apparaît que quand le Field se montre invalide (après une tentative d'envoi, ou `invalid`).
// Sans enfants, le message du navigateur (ou d'UI SDK, traduit) ; `match="valueMissing"` et consorts pour un message
// à soi selon le problème, `match` seul pour une erreur de l'application.
function FieldError({ className, children, ...props }: Chaine<React.ComponentProps<typeof Base.FieldError>>) {
  return (
    <Base.FieldError className={cn("texte-meta font-normal text-error", className)} {...props}>
      {children ?? ((etat) => enFrancais(etat.message))}
    </Base.FieldError>
  );
}

// Contrôle natif qu'UI SDK ne fournit pas (rare : préférez Input, Select, NumberInput…), relié au Field.
function FieldControl({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FieldControl>>) {
  return <Base.FieldControl className={className} {...props} />;
}

// Groupe de champs sous une légende (fieldset natif : `disabled` désactive tout ce qu'il contient).
function FieldSet({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FieldSet>>) {
  return (
    <Base.FieldSet
      className={cn("flex min-w-0 flex-col gap-4 has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3", className)}
      {...props}
    />
  );
}

// Légende : `legend` (16 px 500, titre d'un groupe) ou `label` (même dessin qu'un libellé de champ).
const legendVariants = cva("mb-1.5 font-medium data-[disabled]:opacity-50", {
  variants: {
    variant: {
      legend: "text-base",
      label: "texte-meta font-semibold",
    },
  },
  defaultVariants: {
    variant: "legend",
  },
});

function FieldLegend({ className, variant = "legend", ...props }: Chaine<React.ComponentProps<typeof Base.FieldLegend>> & VariantProps<typeof legendVariants>) {
  return <Base.FieldLegend data-variant={variant} className={cn(legendVariants({ variant }), className)} {...props} />;
}

// Pile de champs, sans rôle : le FieldSet est ce qui nomme et désactive un groupe.
function FieldGroup({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FieldGroup>>) {
  return (
    <Base.FieldGroup
      className={cn(
        "@container/field-group flex w-full flex-col gap-5 max-sm:gap-3.5 *:data-[slot=field-group]:gap-4 max-sm:*:data-[slot=field-group]:gap-3",
        className,
      )}
      {...props}
    />
  );
}

// Libellé et description empilés à côté d'une case ou d'un interrupteur (Field orientation="horizontal").
function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="field-content" className={cn("flex min-w-0 flex-1 flex-col gap-0.5 leading-snug", className)} {...props} />;
}

export { Field, FieldContent, FieldControl, FieldDescription, FieldError, FieldExemple, FieldGroup, FieldLabel, FieldLegend, FieldSet };
