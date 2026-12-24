import type { ComponentProps } from "react";
import { Button as BoutonBase, buttonVariants as variantesBouton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

// Contrôles de l'administration : les mêmes que l'espace élève. Avant, coins de 10 px et boutons à plat, propres à
// l'admin. Il ne reste que la densité d'outil : un bouton sans taille prend 32 px (`sm`, `icon-sm` pour un bouton
// icône) au lieu de 40, comme les champs de l'admin (--h-controle de globals.css) ; la zone tactile de 44 px reste
// (cible-tactile). Une taille passée explicitement (`xs`, `lg`, `icon-xs`…) est gardée. Le champ de date s'importe de
// components/ui/date-input, pas d'ici : son calendrier pèse 22 Ko, qui suivraient chaque bouton de l'administration sur
// toutes les pages.
type Taille = NonNullable<Parameters<typeof variantesBouton>[0]>["size"];
const TAILLE_ADMIN: Partial<Record<NonNullable<Taille>, Taille>> = { default: "sm", icon: "icon-sm" };
const tailleAdmin = (taille: Taille): Taille => TAILLE_ADMIN[taille ?? "default"] ?? taille;

function Button({ size, ...props }: ComponentProps<typeof BoutonBase>) {
  return <BoutonBase size={tailleAdmin(size)} {...props} />;
}

// Pour un lien habillé en bouton : <Link className={buttonVariants({ variant: "outline" })}>.
function buttonVariants(props?: Parameters<typeof variantesBouton>[0]) {
  return variantesBouton({ ...props, size: tailleAdmin(props?.size) });
}

export { Button, buttonVariants, Input, Textarea };
