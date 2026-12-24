"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, MessageSquarePlus, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { proposerTheme, retirerTheme } from "@/app/(eleve)/espaces/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { echecAction } from "@/lib/action-echouee";
import type { ThemePropose } from "@/lib/espace-offre";
import { FINE, formaterNombre, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { THEME_MAX, THEMES_PAR_LIVE, themeSchema } from "@/lib/validations/espace-offre";

const formulaireSchema = themeSchema.pick({ texte: true });
type Formulaire = { texte: string };

// Changement de la liste en cours : un thème ajouté (identifiant provisoire jusqu'à la réponse) ou retiré.
type Changement = { type: "ajout"; theme: ThemePropose } | { type: "retrait"; id: string };

// « Proposer un thème » sous un live à venir de l'espace d'un tag qui en recueille (Tag.themesLives) : un champ court
// toujours là (l'élève qui arrive de la page des lives par l'ancre du live tombe dessus), puis la liste de SES
// propositions, « Traité » quand l'équipe l'a lu, « Retirer » sinon. Ajout et retrait s'affichent tout de suite, le
// serveur suit ; un refus remet la liste en place avec le message (sous le champ pour un ajout, en toast pour un
// retrait). Chaque issue est lue par les lecteurs d'écran (aria-live).
export function ThemesLive({ evenementId, titreLive, themes }: { evenementId: string; titreLive: string; themes: ThemePropose[] }) {
  // Liste confirmée : celle du serveur, mise à jour par les réponses des actions ; une nouvelle liste venue du serveur
  // (revalidation, autre onglet) la remplace.
  const [confirmes, setConfirmes] = useState(themes);
  const [serveur, setServeur] = useState(themes);
  if (themes !== serveur) {
    setServeur(themes);
    setConfirmes(themes);
  }
  const [affiches, appliquer] = useOptimistic(confirmes, (liste: ThemePropose[], c: Changement) =>
    c.type === "ajout" ? [...liste, c.theme] : liste.filter((t) => t.id !== c.id),
  );
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [annonce, setAnnonce] = useState("");
  const form = useForm<Formulaire>({ resolver: zodResolver(formulaireSchema), defaultValues: { texte: "" } });
  const { isSubmitting, errors } = form.formState;
  const longueur = useWatch({ control: form.control, name: "texte" }).trim().length;
  const complet = affiches.length >= THEMES_PAR_LIVE;

  // Un envoi à la fois (le bouton attend la réponse) : l'identifiant provisoire n'a pas à être plus unique.
  async function proposer({ texte }: Formulaire) {
    const provisoire: ThemePropose = { id: `provisoire-${confirmes.length}`, texte: texte.trim(), creeLe: new Date(), traite: false };
    await new Promise<void>((fin) => {
      startTransition(async () => {
        appliquer({ type: "ajout", theme: provisoire });
        const r = await proposerTheme({ evenementId, texte }).catch((erreur: unknown) => ({
          ok: false as const,
          erreur: echecAction("espace, proposition de thème", erreur),
        }));
        if (r.ok) {
          startTransition(() => setConfirmes((liste) => [...liste, r.donnees]));
          form.reset({ texte: "" });
          setAnnonce(`Thème proposé pour ${guillemets(titreLive)}.`);
        } else {
          form.setError("texte", { message: r.erreur }, { shouldFocus: true });
          setAnnonce(r.erreur);
          // Le live a pu commencer, ou l'inscription changer : la page se relit
          router.refresh();
        }
        fin();
      });
    });
  }

  function retirer(theme: ThemePropose) {
    startTransition(async () => {
      appliquer({ type: "retrait", id: theme.id });
      const r = await retirerTheme({ id: theme.id }).catch((erreur: unknown) => ({
        ok: false as const,
        erreur: echecAction("espace, retrait de thème", erreur),
      }));
      if (r.ok) {
        startTransition(() => setConfirmes((liste) => liste.filter((t) => t.id !== theme.id)));
        setAnnonce(`Thème ${guillemets(theme.texte)} retiré.`);
      } else {
        toast.error(r.erreur);
        setAnnonce(r.erreur);
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-3 rounded-controle bg-surface-2 px-4 py-3.5 dark:bg-hover/60">
      {complet ? (
        <p className="texte-meta flex items-center gap-2 text-ink-2">
          <MessageSquarePlus className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          Vous avez proposé {THEMES_PAR_LIVE}
          {FINE}thèmes pour ce live, merci{FINE}!
        </p>
      ) : (
        <form noValidate onSubmit={form.handleSubmit(proposer)} className="grid gap-1.5">
          <Field invalid={errors.texte ? true : undefined} className="gap-1.5">
            <FieldLabel className="inline-flex items-center gap-2">
              <MessageSquarePlus className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              Proposer un thème
            </FieldLabel>
            <div className="flex flex-wrap items-start gap-2">
              <Input
                maxLength={THEME_MAX}
                autoComplete="off"
                placeholder={`Une question, un cas concret${FINE}…`}
                className="min-w-0 flex-[1_1_16rem]"
                {...form.register("texte")}
              />
              <Button type="submit" variant="outline" chargement={isSubmitting} className="flex-none">
                <Send data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                Proposer
                <span className="sr-only"> pour {guillemets(titreLive)}</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <FieldDescription className="texte-meta text-ink-3">L’équipe lit les propositions avant le live</FieldDescription>
              <span className={cn("donnee text-xs", longueur > THEME_MAX ? "text-error" : "text-ink-3")} aria-hidden="true">
                {formaterNombre(longueur)}
                {FINE}/{FINE}
                {formaterNombre(THEME_MAX)}
              </span>
            </div>
            <FieldError match>{errors.texte?.message}</FieldError>
          </Field>
        </form>
      )}

      {affiches.length ? (
        <div className="grid gap-1.5">
          <p className="surtitre">
            Vos propositions · <span className="donnee">{affiches.length}</span>
          </p>
          <ul className="grid gap-1" aria-label={`Vos thèmes proposés pour ${titreLive}`}>
            {affiches.map((t) => {
              const provisoire = t.id.startsWith("provisoire-");
              return (
                <li key={t.id} className="flex min-h-11 items-center gap-3 rounded-md bg-card px-3 py-1.5 shadow-pose">
                  <span className={cn("min-w-0 flex-1 text-[0.9375rem] text-pretty [overflow-wrap:anywhere]", provisoire ? "text-ink-3" : "text-ink")}>
                    {t.texte}
                  </span>
                  {t.traite ? (
                    <Badge variant="valide" className="flex-none">
                      <Check data-icon="inline-start" strokeWidth={2} aria-hidden="true" />
                      Traité
                    </Badge>
                  ) : provisoire ? (
                    <span className="texte-meta flex-none text-ink-3">Envoi…</span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => retirer(t)}
                      aria-label={`Retirer le thème ${guillemets(t.texte)}`}
                      title="Retirer ce thème"
                      className="flex-none"
                    >
                      <X strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <span role="status" aria-live="polite" className="sr-only">
        {annonce}
      </span>
    </div>
  );
}
