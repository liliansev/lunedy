import type { DefaultValues, FieldValues, Path, UseFormReturn } from "react-hook-form";

// Formulaire enregistré seul, champ par champ : l'enregistrement devient la nouvelle référence sans toucher à ce qui a été
// saisi pendant l'envoi. Un champ modifié entre-temps garde sa saisie et reste à enregistrer.
export function confirmerEnregistrement<T extends FieldValues>(form: Pick<UseFormReturn<T>, "reset" | "getValues" | "setValue">, envoyees: T) {
  const actuelles = structuredClone(form.getValues());
  form.reset(envoyees as DefaultValues<T>, { keepValues: true });
  for (const nom of Object.keys(actuelles) as Path<T>[]) {
    if (JSON.stringify(actuelles[nom]) !== JSON.stringify(envoyees[nom])) form.setValue(nom, actuelles[nom], { shouldDirty: true });
  }
}
