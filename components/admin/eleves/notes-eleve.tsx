"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { NotebookPen, Trash2, Workflow } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { z } from "zod";
import { ajouterNoteAction, retablirNoteAction, supprimerNoteAction } from "@/app/(admin)/admin/eleves/[id]/notes";
import { Button, Textarea } from "@/components/admin/controles";
import { CarteFiche, RETRAIT_CARTE_FICHE } from "@/components/admin/eleves/carte-fiche";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toastAnnulable } from "@/components/ui/toast";
import { ilYa } from "@/lib/date-relative";
import type { NoteDeFiche } from "@/lib/notes-fiche";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { NOTE_MAX } from "@/lib/validations/automatisations";
import { ajouterNoteSchema } from "@/lib/validations/notes-fiche";

const ERREUR_RESEAU = "La note n’a pas été enregistrée. Vérifiez votre connexion puis réessayez.";
type Entree = z.input<typeof ajouterNoteSchema>;
type Sortie = z.output<typeof ajouterNoteSchema>;

// Section « Notes » de la fiche élève : notes internes, visibles de l'équipe seulement, écrites à la main ici ou par une
// automatisation (étape « écrire une note sur la fiche »). Une note supprimée disparaît tout de suite ; « Annuler » (10 s)
// la rétablit telle qu'elle était.
export function NotesEleve({ eleve, notes, className }: { eleve: { id: string; nom: string }; notes: NoteDeFiche[]; className?: string }) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  const [masquees, masquer] = useOptimistic<string[], string>([], (l, id) => [...l, id]);
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree, unknown, Sortie>({ resolver: zodResolver(ajouterNoteSchema), defaultValues: { userId: eleve.id, texte: "" } });
  const { errors, isSubmitting } = form.formState;
  const visibles = notes.filter((n) => !masquees.includes(n.id));

  async function ajouter(v: Sortie) {
    setErreur(null);
    try {
      const r = await ajouterNoteAction(v);
      if (!r.ok) return void setErreur(r.erreur);
      form.reset({ userId: eleve.id, texte: "" });
      toast.success("Note ajoutée.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }

  function supprimer(n: NoteDeFiche) {
    demarrer(async () => {
      masquer(n.id);
      try {
        const r = await supprimerNoteAction({ id: n.id, userId: eleve.id });
        if (!r.ok) return void toast.error(r.erreur);
        const supprimee = r.donnees;
        toastAnnulable("Note supprimée.", () =>
          demarrer(async () => {
            try {
              const retour = await retablirNoteAction(supprimee);
              if (!retour.ok) return void toast.error(retour.erreur);
              toast.success("Note rétablie.");
              router.refresh();
            } catch (e) {
              console.error(e);
              toast.error(ERREUR_RESEAU);
            }
          }),
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    // Jamais visibles de l'élève ni dans son export : un cadenas, comme les tags (2026-11-13).
    <CarteFiche id="titre-notes" titre="Notes" reserve="réservées à l’équipe" className={className}>
      <form onSubmit={form.handleSubmit(ajouter)} noValidate className={cn(RETRAIT_CARTE_FICHE, "grid gap-2 border-t border-line py-3.5")}>
        <Field invalid={errors.texte || erreur ? true : undefined} className="gap-1.5">
          <FieldLabel className="sr-only">Nouvelle note sur {eleve.nom}</FieldLabel>
          <Textarea rows={2} maxLength={NOTE_MAX} placeholder="Écrire une note" {...form.register("texte")} />
          <FieldError match>{errors.texte?.message ?? erreur}</FieldError>
        </Field>
        <Button type="submit" variant="outline" size="sm" className="justify-self-start" chargement={isSubmitting}>
          <NotebookPen strokeWidth={1.75} aria-hidden="true" />
          Ajouter la note
        </Button>
      </form>
      {visibles.length ? (
        <ul className="grid">
          {visibles.map((n) => (
            <li key={n.id} className={cn(RETRAIT_CARTE_FICHE, "flex min-w-0 items-start gap-2.5 border-t border-line py-3")}>
              {n.automatisationId || n.origine ? (
                <Workflow className="mt-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <NotebookPen className="mt-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm whitespace-pre-line text-ink">{n.texte}</span>
                <span className="texte-meta text-ink-3">
                  {n.auteur ? (
                    n.auteur
                  ) : n.automatisationId ? (
                    <Link
                      href={`/admin/automatisations/${n.automatisationId}`}
                      className="hover:underline hover:decoration-primary/35 hover:underline-offset-3"
                    >
                      {n.origine ?? "Automatisation"}
                    </Link>
                  ) : (
                    (n.origine ?? "Automatisation supprimée")
                  )}
                  {` · ${ilYa(new Date(n.date))}`}
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="-my-1 -mr-2 text-ink-3"
                onClick={() => supprimer(n)}
                aria-label={`Supprimer la note${FINE}: ${n.texte.slice(0, 40)}`}
              >
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </CarteFiche>
  );
}
