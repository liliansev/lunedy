"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, Info, MessageSquareText, Send, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerSujet } from "@/app/(eleve)/espaces/actions";
import { dateCourte } from "@/components/eleve/format";
import { Etat, type TonEtat } from "@/components/etat";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { echecAction } from "@/lib/action-echouee";
import type { SujetEspace } from "@/lib/espace-offre";
import { FINE, formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { SUJET_MAX, sujetSchema } from "@/lib/validations/espace-offre";

type Sujet = NonNullable<SujetEspace["sujet"]>;
const formulaireSchema = sujetSchema.pick({ texte: true });
type Formulaire = { texte: string };

// Statut du sujet en un point et un mot, avec sa date en détail.
function statut(sujet: Sujet | null, depasse: boolean): { ton: TonEtat; texte: string; detail: string | null } {
  if (!sujet) return depasse ? { ton: "neutre", texte: "Non déposé", detail: null } : { ton: "creux", texte: "Pas encore déposé", detail: null };
  if (sujet.statut === "VALIDE") return { ton: "succes", texte: "Validé", detail: sujet.traiteLe ? `le ${dateCourte(sujet.traiteLe)}` : null };
  if (sujet.statut === "A_REVOIR") return { ton: "attention", texte: "À revoir", detail: sujet.traiteLe ? `depuis le ${dateCourte(sujet.traiteLe)}` : null };
  return { ton: "creux", texte: "En attente de validation", detail: `envoyé le ${dateCourte(sujet.modifieLe)}` };
}

// Retour de l'équipe sur le sujet : à revoir (attention), validé (succès), ou le dernier retour, gardé pendant que le
// sujet modifié attend une nouvelle lecture (info).
function Retour({ sujet }: { sujet: Sujet }) {
  if (!sujet.commentaire) return null;
  const valide = sujet.statut === "VALIDE";
  const aRevoir = sujet.statut === "A_REVOIR";
  const Icone = valide ? CircleCheck : aRevoir ? TriangleAlert : Info;
  return (
    <Alert variant={valide ? "succes" : aRevoir ? "attention" : "info"}>
      <Icone strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>{aRevoir || valide ? "Retour de l’équipe" : "Dernier retour de l’équipe, avant votre modification"}</AlertTitle>
      <AlertDescription className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{typographie(sujet.commentaire)}</AlertDescription>
    </Alert>
  );
}

// Formulaire du sujet de projet (espace d'un tag qui en demande un) : statut, retour de l'équipe, puis le texte. Tant
// que le sujet n'est pas validé et que la date limite n'est pas passée, l'élève le dépose ou le modifie ; le statut
// passe tout de suite à « En attente de validation » (un sujet à revoir y repasse), le serveur suit et un refus remet
// l'ancien statut avec le message sous le champ, et la page se relit (un sujet validé entre-temps passe en lecture).
// Sinon, le texte se lit tel quel. L'issue est lue (aria-live).
export function FormulaireSujet({ cle, sujet, modifiable, depasse }: { cle: string; sujet: Sujet | null; modifiable: boolean; depasse: boolean }) {
  const [confirme, setConfirme] = useState(sujet);
  const [serveur, setServeur] = useState(sujet);
  if (sujet !== serveur) {
    setServeur(sujet);
    setConfirme(sujet);
  }
  const router = useRouter();
  const [affiche, poser] = useOptimistic(confirme);
  const [, startTransition] = useTransition();
  const [annonce, setAnnonce] = useState("");
  const form = useForm<Formulaire>({ resolver: zodResolver(formulaireSchema), defaultValues: { texte: sujet?.texte ?? "" } });
  const { isSubmitting, errors } = form.formState;
  const texte = useWatch({ control: form.control, name: "texte" });
  const longueur = texte.trim().length;
  const inchange = Boolean(affiche && texte.trim() === affiche.texte.trim());
  const etat = statut(affiche, depasse);
  // Validé pendant que la page était ouverte : le serveur le dira, la réponse remet la page à jour
  const ouvert = modifiable && affiche?.statut !== "VALIDE";

  async function envoyer(valeurs: Formulaire) {
    const premierDepot = !confirme;
    await new Promise<void>((fin) => {
      startTransition(async () => {
        poser({
          texte: valeurs.texte.trim(),
          statut: "EN_ATTENTE",
          commentaire: affiche?.commentaire ?? null,
          traiteLe: affiche?.traiteLe ?? null,
          modifieLe: new Date(),
        });
        const r = await enregistrerSujet({ cle, texte: valeurs.texte }).catch((erreur: unknown) => ({
          ok: false as const,
          erreur: echecAction("espace, sujet de projet", erreur),
        }));
        if (r.ok) {
          startTransition(() =>
            setConfirme((avant) => ({
              texte: r.donnees.texte,
              statut: r.donnees.statut,
              modifieLe: r.donnees.modifieLe,
              commentaire: avant?.commentaire ?? null,
              traiteLe: avant?.traiteLe ?? null,
            })),
          );
          form.reset({ texte: r.donnees.texte });
          const message = `${premierDepot ? "Sujet déposé" : "Sujet modifié"}${FINE}: l’équipe le lira et vous répondra ici.`;
          toast.success(message);
          setAnnonce(message);
        } else {
          form.setError("texte", { message: r.erreur }, { shouldFocus: true });
          setAnnonce(r.erreur);
          // Le sujet a pu changer entre-temps (validé, date limite passée) : la page se remet à jour
          router.refresh();
        }
        fin();
      });
    });
  }

  return (
    <div className="grid gap-4">
      <p className="texte-meta flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-3">
        Statut{FINE}:
        <Etat ton={etat.ton} detail={etat.detail}>
          {etat.texte}
        </Etat>
      </p>
      {affiche ? <Retour sujet={affiche} /> : null}

      {ouvert ? (
        <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-3">
          <Field invalid={errors.texte ? true : undefined} className="gap-1.5">
            <FieldLabel>Votre sujet</FieldLabel>
            <Textarea
              rows={7}
              maxLength={SUJET_MAX}
              placeholder={`Le processus que vous voulez automatiser, les outils en jeu, le résultat attendu${FINE}…`}
              className="min-h-40"
              {...form.register("texte")}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <FieldDescription>Modifiable tant qu’il n’est pas validé</FieldDescription>
              <span className={cn("donnee text-xs", longueur > SUJET_MAX ? "text-error" : "text-ink-3")} aria-hidden="true">
                {formaterNombre(longueur)}
                {FINE}/{FINE}
                {formaterNombre(SUJET_MAX)}
              </span>
            </div>
            <FieldError match>{errors.texte?.message}</FieldError>
          </Field>
          <Button type="submit" chargement={isSubmitting} disabled={inchange} className="justify-self-start">
            <Send data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            {!affiche ? "Déposer mon sujet" : affiche.statut === "A_REVOIR" ? "Envoyer la nouvelle version" : "Enregistrer les modifications"}
          </Button>
        </form>
      ) : affiche ? (
        <figure className="grid gap-1.5">
          <figcaption className="surtitre inline-flex items-center gap-1.5">
            <MessageSquareText className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Votre sujet
          </figcaption>
          <p className="rounded-controle bg-surface-2 px-4 py-3 text-[0.9375rem] whitespace-pre-line text-ink-2 [overflow-wrap:anywhere] dark:bg-hover/60">
            {typographie(affiche.texte)}
          </p>
        </figure>
      ) : (
        <p className="texte-meta text-ink-2">Vous n’avez pas déposé de sujet avant la date limite. Écrivez à l’équipe si votre projet est prêt.</p>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {annonce}
      </span>
    </div>
  );
}
