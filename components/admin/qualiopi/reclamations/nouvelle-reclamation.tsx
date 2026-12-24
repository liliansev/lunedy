"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { noterReclamation } from "@/app/(admin)/admin/reclamations/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { LIBELLES_ORIGINE_RECLAMATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL } from "@/lib/typographie";
import { ORIGINES_RECLAMATION } from "@/lib/validations/qualiopi";

export type SessionChoix = { id: string; libelle: string };

const AUCUNE = "aucune";

// Formulaire : les mêmes contraintes que reclamationAdminSchema, avec des chaînes (la liste des sessions rend « aucune »).
const schema = z.object({
  origine: z.enum(ORIGINES_RECLAMATION),
  nom: z.string().trim().min(1, "Indiquez qui la fait.").max(200),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse invalide."),
  session: z.string(),
  objet: z.string().trim().min(1, "Donnez un objet.").max(200),
  message: z.string().trim().min(10, "Décrivez la difficulté en quelques mots.").max(5000),
});
type Entree = z.infer<typeof schema>;

// « Nouvelle réclamation » : notée par l'équipe pour un tiers (entreprise, financeur, formateur…) ou un stagiaire qui
// l'a faite par téléphone ou par e-mail. Une adresse de stagiaire connue rattache la réclamation à son compte.
export function BoutonNouvelleReclamation({ sessions }: { sessions: SessionChoix[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        Nouvelle réclamation
      </BoutonEntete>
      <Dialog open={ouvert} onOpenChange={(v) => setOuvert(v)}>
        <DialogContent>
          <Formulaire sessions={sessions} fermer={() => setOuvert(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Formulaire({ sessions, fermer }: { sessions: SessionChoix[]; fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({
    resolver: zodResolver(schema),
    defaultValues: { origine: "entreprise", nom: "", email: "", session: AUCUNE, objet: "", message: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const origines = ORIGINES_RECLAMATION.map((o) => ({ value: o, label: LIBELLES_ORIGINE_RECLAMATION[o] }));
  const choixSessions = [{ value: AUCUNE, label: "Aucune session en particulier" }, ...sessions.map((s) => ({ value: s.id, label: s.libelle }))];

  async function envoyer(v: Entree) {
    setErreur(null);
    const r = await noterReclamation({
      origine: v.origine,
      nom: v.nom,
      email: v.email,
      sessionId: v.session === AUCUNE ? null : v.session,
      objet: v.objet,
      message: v.message,
    }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("réclamations, création", e) }));
    if (!r.ok) return setErreur(r.erreur);
    form.reset();
    fermer();
    router.push(`/admin/reclamations/${r.donnees.id}`);
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouvelle réclamation</DialogTitle>
        <DialogDescription>Reçue par téléphone, par e-mail ou d’un tiers</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="origine"
            render={({ field }) => (
              <Field className="gap-1.5">
                <FieldLabel>Origine</FieldLabel>
                <Select items={origines} value={field.value} onValueChange={(o) => o && field.onChange(o)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {origines.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
            <FieldLabel>Nom</FieldLabel>
            <Input data-icone="personne" autoComplete="off" {...form.register("nom")} />
            <FieldError match>{errors.nom?.message}</FieldError>
          </Field>
        </div>
        <Field invalid={errors.email ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse {EMAIL} (facultative)</FieldLabel>
          <Input type="email" autoComplete="off" {...form.register("email")} />
          <FieldDescription>Pour lui envoyer la réponse</FieldDescription>
          <FieldError match>{errors.email?.message}</FieldError>
        </Field>
        <Controller
          control={form.control}
          name="session"
          render={({ field }) => (
            <Field className="gap-1.5">
              <FieldLabel>Session</FieldLabel>
              <Select items={choixSessions} value={field.value} onValueChange={(s) => s && field.onChange(s)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {choixSessions.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        <Field invalid={errors.objet ? true : undefined} className="gap-1.5">
          <FieldLabel>Objet</FieldLabel>
          <Input autoComplete="off" maxLength={200} {...form.register("objet")} />
          <FieldError match>{errors.objet?.message}</FieldError>
        </Field>
        <Field invalid={errors.message ? true : undefined} className="gap-1.5">
          <FieldLabel>Réclamation</FieldLabel>
          <Textarea rows={4} maxLength={5000} className="min-h-28" {...form.register("message")} />
          <FieldError match>{errors.message?.message}</FieldError>
        </Field>
        {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Enregistrer la réclamation
        </Button>
      </DialogFooter>
    </form>
  );
}
