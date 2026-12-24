"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { changerAdresse } from "@/app/(eleve)/compte/actions";
import { useContact } from "@/components/contact";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FINE } from "@/lib/typographie";
import { type AdresseInput, adresseSchema } from "@/lib/validations/compte";

type Vue = { etape: "lecture" } | { etape: "saisie" } | { etape: "envoye"; email: string };

// Adresse du compte (« Mon compte ») : la nouvelle ne remplace l'ancienne qu'au clic sur le lien qui lui est envoyé
// (lib/auth.ts) ; l'ancienne reçoit un avis. Le focus suit la vue : champ à l'ouverture, bouton au retour, message après l'envoi.
export function ChangerAdresse({ email }: { email: string }) {
  const contact = useContact();
  const [vue, setVue] = useState<Vue>({ etape: "lecture" });
  const bouton = useRef<HTMLButtonElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const precedente = useRef<Vue["etape"]>("lecture");
  const form = useForm<AdresseInput>({ resolver: zodResolver(adresseSchema), defaultValues: { email: "" } });
  const { isSubmitting, errors } = form.formState;
  const { setFocus } = form;

  useEffect(() => {
    const avant = precedente.current;
    precedente.current = vue.etape;
    if (avant === vue.etape) return;
    if (vue.etape === "saisie") setFocus("email");
    else if (vue.etape === "envoye") message.current?.focus();
    else bouton.current?.focus();
  }, [vue.etape, setFocus]);

  async function envoyer(valeurs: AdresseInput) {
    const r = await changerAdresse(valeurs).catch((erreur: unknown) => {
      console.error(erreur);
      return { ok: false as const, erreur: "Le lien n’est pas parti. Vérifiez votre connexion puis réessayez." };
    });
    if (!r.ok) {
      form.setError("email", { message: r.erreur }, { shouldFocus: true });
      return;
    }
    form.reset({ email: "" });
    setVue({ etape: "envoye", email: r.donnees.email });
  }

  if (vue.etape === "saisie") {
    return (
      <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-3">
        <Field invalid={errors.email ? true : undefined} className="gap-1.5">
          <FieldLabel>Nouvelle adresse e-mail</FieldLabel>
          <Input type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} {...form.register("email")} />
          {errors.email ? (
            <FieldError match>{errors.email.message}</FieldError>
          ) : (
            <FieldDescription>Un lien de confirmation part à cette adresse. {email} reste celle du compte tant qu’il n’est pas ouvert.</FieldDescription>
          )}
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" chargement={isSubmitting}>
            Envoyer le lien
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              form.reset({ email: "" });
              setVue({ etape: "lecture" });
            }}
          >
            Annuler
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <div className="grid min-w-0 gap-1">
          <p className="text-sm font-medium text-ink">Adresse e-mail</p>
          <p className="truncate text-[0.9375rem] text-ink-2" title={email}>
            {email}
          </p>
        </div>
        <Button ref={bouton} type="button" variant="outline" size="sm" onClick={() => setVue({ etape: "saisie" })}>
          Changer
          <span className="sr-only"> d’adresse e-mail</span>
        </Button>
      </div>
      {vue.etape === "envoye" ? (
        <Alert variant="info" role="status" ref={message} tabIndex={-1} className="outline-none">
          <MailCheck strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Lien envoyé à {vue.email}</AlertTitle>
          <AlertDescription>
            Ouvrez-le dans l’heure pour confirmer. Rien reçu{FINE}? Regardez dans les indésirables. Si cette adresse sert déjà à un autre compte, aucun lien ne
            part{contact ? `${FINE}: écrivez à ${contact}` : ""}.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
