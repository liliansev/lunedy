"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerApresAchat } from "@/app/(admin)/admin/offres/actions";
import { Input, Textarea } from "@/components/admin/controles";
import { soumettre, useFormulaireEtape } from "@/components/admin/offres/etapes";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Alert } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE, formaterNombre } from "@/lib/typographie";
import { type ApresAchatEntree, apresAchatSchema, MERCI_LIBELLE_MAX, MERCI_MESSAGE_MAX } from "@/lib/validations/vitrines";

// Après l'achat (section de la page d'une offre) : un message de remerciement en Markdown et un bouton (libellé et
// adresse https:// ou chemin du site), montrés sur la page de bienvenue de la session de paiement et dans l'e-mail
// d'accès d'un achat. Tout est facultatif : vides, la page et l'e-mail restent ceux de toujours. L'aperçu du message suit
// le rendu des leçons. Saisie en Inter (de la prose) ; seul {{prenom}} est en mono. Enregistré par le pied de l'étape
// (« Enregistrer », « Continuer », ⌘S).
export function FormulaireApresAchat({ offreId, valeurs }: { offreId: string; valeurs: ApresAchatEntree }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<ApresAchatEntree>({ resolver: zodResolver(apresAchatSchema), defaultValues: valeurs });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [message, url] = useWatch({ control: form.control, name: ["message", "url"] });
  const apercu = useDeferredValue(message);

  // Vrai si c'est enregistré (Continuer passe alors à l'étape suivante).
  async function envoyer(v: ApresAchatEntree) {
    setErreurServeur(null);
    try {
      const r = await enregistrerApresAchat({ offreId, apresAchat: v });
      if (!r.ok) {
        setErreurServeur(r.erreur);
        return false;
      }
      form.reset(v);
      toast.success(v.message || v.libelle ? "Message après l’achat enregistré." : `Message après l’achat vidé${FINE}: la page et l’${EMAIL} habituels.`);
      router.refresh();
      return true;
    } catch (erreur) {
      setErreurServeur(echecAction("offres, après l’achat", erreur));
      return false;
    }
  }

  useFormulaireEtape({
    modifie: isDirty,
    occupe: isSubmitting,
    enregistrer: () => soumettre(form.handleSubmit, envoyer),
    abandonner: () => {
      setErreurServeur(null);
      form.reset();
    },
  });

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="@container grid gap-5 px-4 py-4">
      <div className="grid gap-3 @min-[760px]:grid-cols-2">
        <Field invalid={errors.message ? true : undefined} className="gap-1.5">
          <FieldLabel>Message de remerciement</FieldLabel>
          <Textarea
            rows={7}
            maxLength={MERCI_MESSAGE_MAX}
            placeholder="Message en Markdown"
            className="min-h-[10.5rem] leading-[1.55]"
            {...form.register("message")}
          />
          {/* Une seule description : deux (description puis exemple) portaient le même identifiant, et l'exemple n'était
              jamais lu avec le champ (repasse du 2026-12-05). */}
          <FieldDescription>
            <span className="donnee text-xs">{"{{prenom}}"}</span> devient le prénom dans l’{EMAIL} ·{" "}
            <span className="donnee text-xs">{formaterNombre(message.length)}</span> caractère{message.length > 1 ? "s" : ""}
            {message.trim() ? null : (
              <span className="mt-2 block">
                Ex.{FINE}: Merci et bienvenue{FINE}! Rejoignez le groupe WhatsApp de la promotion, le lien est ci-dessous.
              </span>
            )}
          </FieldDescription>
          <FieldError match>{errors.message?.message}</FieldError>
        </Field>
        <div className="grid min-w-0 content-start gap-1.5">
          <span className="surtitre">Aperçu</span>
          {/* Vide : une ligne, pas un cadre vide */}
          {apercu.trim() ? (
            <div className="rounded-md border border-line bg-background px-4 py-3">
              <ContenuMarkdown source={apercu} />
            </div>
          ) : (
            <p className="texte-meta text-ink-3">Votre message s’affichera ici</p>
          )}
        </div>
      </div>

      <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <Field invalid={errors.libelle ? true : undefined} className="gap-1.5">
          <FieldLabel>Texte du bouton</FieldLabel>
          <Input autoComplete="off" maxLength={MERCI_LIBELLE_MAX} aria-describedby="merci-bouton-aide" {...form.register("libelle")} />
          <FieldError match>{errors.libelle?.message}</FieldError>
        </Field>
        <Field invalid={errors.url ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse du bouton</FieldLabel>
          <Input
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
            placeholder="https://… ou /…"
            className="font-mono text-[0.875rem] [font-variant-ligatures:none] placeholder:font-sans pointer-coarse:text-base"
            aria-describedby="merci-bouton-aide"
            {...form.register("url")}
          />
          {url.trim() ? null : <FieldExemple>https://chat.whatsapp.com/…, ou /espaces/bootcamp</FieldExemple>}
          <FieldError match>{errors.url?.message}</FieldError>
        </Field>
      </div>
      {/* Une ligne (2026-11-13) : la règle ; où le bouton se montre, l'étape le dit, et l'exemple donne les deux formes d'adresse */}
      <p id="merci-bouton-aide" className="texte-meta -mt-2 max-w-texte text-ink-3">
        Remplissez les deux pour montrer un bouton
      </p>

      {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
    </form>
  );
}
