"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { creerFormation } from "@/app/(admin)/admin/formations/actions";
import type { TagAcces } from "@/components/admin/donner-acces";
import { BoutonEntete } from "@/components/admin/entete-page";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { useRaccourci } from "@/components/raccourcis/registre";
import { Tag } from "@/components/tag";
import { Alert } from "@/components/ui/alert";
import { Button, Input } from "@/components/admin/controles";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { creerFormationSchema, type CreerFormationInput } from "@/lib/validations/formation";

// Touche N (« Nouveau » de la page, components/raccourcis/registre.ts) : le bouton de l'en-tête et celui de l'état vide
// n'en font qu'un.
export function BoutonNouvelleFormation({ tags }: { tags: TagAcces[] }) {
  const [ouvert, setOuvert] = useState(false);
  useRaccourci("n", () => setOuvert(true), { description: "Nouvelle formation" });
  return (
    <>
      <AvecRaccourci libelle="Nouvelle formation" touches="n">
        <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
          Nouvelle formation
        </BoutonEntete>
      </AvecRaccourci>
      <Dialog open={ouvert} onOpenChange={(valeur) => setOuvert(valeur)}>
        <DialogContent>
          <FormulaireNouvelleFormation tags={tags} fermer={() => setOuvert(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireNouvelleFormation({ tags, fermer }: { tags: TagAcces[]; fermer: () => void }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<CreerFormationInput>({ resolver: zodResolver(creerFormationSchema), defaultValues: { titre: "", tags: [] } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(valeurs: CreerFormationInput) {
    setErreurServeur(null);
    try {
      const resultat = await creerFormation(valeurs);
      if (!resultat.ok) return setErreurServeur(resultat.erreur);
      // Next garde la liste en mémoire : sans cela, un retour en arrière rouvrirait la fenêtre remplie (doublon au second clic).
      form.reset();
      fermer();
      router.push(`/admin/formations/${resultat.donnees.id}`);
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur("La création n’a pas abouti. Vérifiez votre connexion puis réessayez.");
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouvelle formation</DialogTitle>
        <DialogDescription>En brouillon : les élèves ne la voient pas</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.titre ? true : undefined} className="gap-1.5">
          <FieldLabel>Titre</FieldLabel>
          <Input autoComplete="off" placeholder="Titre de la formation" {...form.register("titre")} />
          <FieldError match>{errors.titre?.message}</FieldError>
        </Field>
        <fieldset className="grid gap-1">
          <legend className="texte-meta mb-1 font-semibold">Accès</legend>
          <p className="texte-meta mb-1.5 text-ink-3">Ouverte aux élèves de ces groupes</p>
          <Controller
            control={form.control}
            name="tags"
            render={({ field }) => (
              <CheckboxGroup value={field.value} onValueChange={(valeurs) => field.onChange(valeurs)} aria-label="Accès" className="grid gap-0.5">
                {tags.map((tag) => (
                  <label key={tag.cle} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                    <Checkbox value={tag.cle} />
                    <Tag nom={tag.nom} couleur={tag.couleur} />
                  </label>
                ))}
              </CheckboxGroup>
            )}
          />
        </fieldset>
        {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Créer la formation
        </Button>
      </DialogFooter>
    </form>
  );
}
