"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Mail, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { enregistrerReglages } from "@/app/(admin)/admin/formations/actions";
import type { TagAcces } from "@/components/admin/donner-acces";
import { CouvertureFormation, type ModuleCouverture } from "@/components/admin/constructeur/couverture-formation";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { type CibleMessageFin, FenetreMessageFin } from "@/components/admin/constructeur/message-fin";
import { nomModule, numerosDesModules } from "@/components/admin/constructeur/numero";
import { Tag } from "@/components/tag";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { Card } from "@/components/ui/card";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { confirmerEnregistrement } from "@/lib/formulaire-suivi";
import { EMAIL, FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { reglagesSchema, type ReglagesInput, SOUS_TITRE_MAX } from "@/lib/validations/formation";
import { useMarque } from "@/components/marque";

export type MessageFinModule = { id: string; titre: string; optionnel: boolean; messageFin: string | null };

// Une section au gabarit des réglages (« Mon compte », /admin/reglages) : titre et phrase facultative à gauche dès
// 860 px de contenu, la carte à droite ; au-dessus avant. La phrase tient sur une ligne de la colonne de 15rem (35
// caractères environ), ou elle n'est pas là.
function Section({ id, titre, description, children }: { id: string; titre: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-3 @min-[860px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @min-[860px]:gap-8">
      <div className="grid content-start gap-1 @min-[860px]:pt-4">
        <h2 id={id} className="titre-section">
          {titre}
        </h2>
        {description ? <p className="texte-meta max-w-texte text-pretty text-ink-3">{description}</p> : null}
      </div>
      <Card className="min-w-0 gap-0 py-0 dark:border-line-strong">{children}</Card>
    </section>
  );
}

// Réglages d'une formation, enregistrés seuls comme le reste du constructeur : en quittant un champ, en cochant un
// groupe. L'adresse d'une formation déjà publiée ne change que sur confirmation : les liens partagés casseraient.
// La couverture (mot-titre) se règle à côté de son aperçu. Plus de champ « Surtitre » (2026-11-13) : l'élève ne le voit
// plus nulle part ; la valeur déjà saisie reste en base et repart telle quelle à l'enregistrement.
// Les messages de fin (formation et modules) se règlent dans la même fenêtre, avec leur aperçu.
// `publiee` : la formation est en ligne ; son dernier groupe ne se décoche pas (le serveur le refuse aussi, R-ADM-2).
export function ReglagesFormation({
  reglages,
  tags,
  dejaPubliee,
  publiee = false,
  titre = "",
  modules = [],
  messageFin,
  messagesModules,
}: {
  reglages: ReglagesInput;
  tags: TagAcces[];
  dejaPubliee: boolean;
  publiee?: boolean;
  titre?: string;
  modules?: ModuleCouverture[];
  messageFin: string | null;
  messagesModules: MessageFinModule[];
}) {
  const { domaineApp } = useMarque();
  // Les numéros que l'élève lit (un bonus n'en a pas, un titre peut porter le sien), pas les rangs.
  const numeros = numerosDesModules(messagesModules);
  const { suivre } = useEnregistrement();
  const form = useForm<ReglagesInput>({ resolver: zodResolver(reglagesSchema), defaultValues: reglages, mode: "onBlur" });
  const { errors, dirtyFields } = form.formState;
  const [slug, motTitre, sousTitre] = useWatch({ control: form.control, name: ["slug", "motTitre", "sousTitre"] });
  const longueurSousTitre = (sousTitre ?? "").trim().length;
  const adresseModifiee = slug !== reglages.slug;
  const adresseAConfirmer = dejaPubliee && adresseModifiee;
  // Seuls les messages écrits restent à l'écran ; les modules sans message se rangent sous leur nombre
  const lignes = messagesModules.map((m, i) => ({ ...m, numero: numeros[i] ?? i + 1 }));
  const vides = lignes.filter((m) => !m.messageFin?.trim());
  const [message, setMessage] = useState<{ cible: CibleMessageFin; texte: string | null } | null>(null);

  // Un sous-titre saisi avant le plafond actuel (240 caractères au départ) : l'erreur se montre dès l'ouverture, le
  // texte reste dans le champ pour être raccourci (rien ne s'enregistre tant qu'il dépasse).
  const { trigger } = form;
  const sousTitreInitial = reglages.sousTitre;
  useEffect(() => {
    if (sousTitreInitial.trim().length > SOUS_TITRE_MAX) trigger("sousTitre").catch(console.error);
  }, [trigger, sousTitreInitial]);

  async function envoyer(valeurs: ReglagesInput) {
    const envoyees = structuredClone(form.getValues());
    // Formation publiée : tant que la nouvelle adresse n'est pas confirmée, on garde l'ancienne.
    const aEnvoyer = adresseAConfirmer ? { ...valeurs, slug: reglages.slug } : valeurs;
    const resultat = await suivre(() => enregistrerReglages(aEnvoyer), { cle: `reglages:${reglages.id}` });
    if (resultat?.ok) confirmerEnregistrement(form, envoyees);
  }

  const enregistrerSiModifie = () => {
    if (Object.keys(dirtyFields).length) form.handleSubmit(envoyer)().catch(console.error);
  };

  const ligneModule = (m: (typeof lignes)[number]) => (
    <LigneMessage
      key={m.id}
      nom={nomModule(m.titre, m.numero, m.optionnel)}
      texte={m.messageFin}
      onModifier={() => setMessage({ cible: { genre: "module", id: m.id, numero: m.numero, optionnel: m.optionnel }, texte: m.messageFin })}
    />
  );

  return (
    <div className="grid gap-carte">
      <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
        <Section id="reglages-presentation" titre="Présentation">
          <div className="grid gap-5 px-5 py-5">
            <Field invalid={errors.slug ? true : undefined} className="gap-1.5">
              <FieldLabel>Adresse</FieldLabel>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="donnee shrink-0 text-ink-3">{domaineApp}/formations/</span>
                <Input
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  className="min-w-[180px] flex-1"
                  {...form.register("slug", { onBlur: () => (adresseAConfirmer ? undefined : enregistrerSiModifie()) })}
                />
              </div>
              {adresseAConfirmer ? (
                <Alert variant="attention" className="flex flex-wrap items-center gap-3">
                  <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
                  <AlertDescription className="min-w-0 flex-1">
                    {/* Description du champ (lue avec lui), au dessin du texte de l'alerte */}
                    <FieldDescription render={<span />} className="max-w-none text-[length:inherit] leading-[inherit] text-inherit">
                      Formation déjà publiée{FINE}: les liens vers l’ancienne adresse ne marcheront plus.
                    </FieldDescription>
                  </AlertDescription>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      form
                        .handleSubmit((valeurs) => suivre(() => enregistrerReglages(valeurs), { cle: `reglages:${reglages.id}` }))()
                        .catch(console.error)
                    }
                  >
                    Changer l’adresse
                  </Button>
                </Alert>
              ) : (
                <FieldDescription>
                  {dejaPubliee ? "La changer casse les liens déjà partagés" : "Suit le titre jusqu’à la première publication"}
                </FieldDescription>
              )}
              <FieldError match>{errors.slug?.message}</FieldError>
            </Field>

            <Field invalid={errors.sousTitre ? true : undefined} className="gap-1.5">
              <FieldLabel>Sous-titre</FieldLabel>
              {/* Une ligne qui grandit avec le texte : au téléphone, un sous-titre ne se coupe plus à la largeur du champ. */}
              <Textarea
                rows={1}
                autoComplete="off"
                className="min-h-10 resize-none field-sizing-content"
                {...form.register("sousTitre", {
                  onBlur: enregistrerSiModifie,
                  setValueAs: (v: string) => v.replace(/\n/g, " "),
                })}
              />
              {/* Le compteur dit la limite (2026-11-13 : plus de phrase « Une ligne : 60 caractères au plus ») ; l'exemple
                  seulement tant que le champ est vide. */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                {longueurSousTitre ? <span /> : <FieldExemple>Prenez la parole en public avec assurance</FieldExemple>}
                <FieldDescription className={cn("whitespace-nowrap", longueurSousTitre > SOUS_TITRE_MAX && "text-error")}>
                  <span className="donnee text-xs">{formaterNombre(longueurSousTitre)}</span>
                  {FINE}/{FINE}
                  <span className="donnee text-xs">{formaterNombre(SOUS_TITRE_MAX)}</span>
                  <span className="sr-only"> caractères au plus</span>
                </FieldDescription>
              </div>
              <FieldError match>{errors.sousTitre?.message}</FieldError>
            </Field>

            <Field invalid={errors.description ? true : undefined} className="gap-1.5">
              <FieldLabel>Description</FieldLabel>
              <Textarea rows={4} className="min-h-[104px] field-sizing-content" {...form.register("description", { onBlur: enregistrerSiModifie })} />
              <FieldDescription>Texte simple, sans mise en forme</FieldDescription>
              <FieldError match>{errors.description?.message}</FieldError>
            </Field>
          </div>
        </Section>

        <Section id="reglages-couverture" titre="Couverture">
          {/* Les champs et l'aperçu dans la même section : au téléphone, l'aperçu suit ses champs au lieu de tomber
              tout en bas de la page. */}
          <div className="grid gap-5 px-5 py-5 @min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,300px)] @min-[720px]:items-start">
            <div className="grid gap-5">
              <Field invalid={errors.motTitre ? true : undefined} className="gap-1.5">
                <FieldLabel>Mot-titre</FieldLabel>
                <Input autoComplete="off" maxLength={24} {...form.register("motTitre", { onBlur: enregistrerSiModifie })} />
                <FieldDescription>Vide, la couverture prend le titre</FieldDescription>
                {motTitre ? null : <FieldExemple>Accueil</FieldExemple>}
                <FieldError match>{errors.motTitre?.message}</FieldError>
              </Field>
            </div>
            {/* Aperçu de la couverture, mis à jour à la frappe (la carte élève la montre à cette taille) : la couverture
                seule, sans surtitre « Aperçu » ni légende (2026-11-13). */}
            <figure className="grid">
              <figcaption className="sr-only">Aperçu de la couverture</figcaption>
              <CouvertureFormation taille="apercu" titre={titre} motTitre={motTitre} modules={modules} className="w-full max-w-[340px]" />
            </figure>
          </div>
        </Section>

        <Section id="reglages-acces" titre="Groupes d’accès">
          <FieldSet className="grid gap-2 px-5 py-4">
            <FieldLegend className="sr-only">Groupes d’accès qui ouvrent la formation</FieldLegend>
            <Controller
              control={form.control}
              name="tags"
              render={({ field }) => (
                <CheckboxGroup
                  value={field.value}
                  onValueChange={(valeurs) => {
                    field.onChange(valeurs);
                    form.handleSubmit(envoyer)().catch(console.error);
                  }}
                  className="grid gap-x-6 gap-y-0.5 @min-[560px]:grid-cols-2"
                >
                  {tags.map((tag) => {
                    const dernier = publiee && field.value.length === 1 && field.value[0] === tag.cle;
                    return (
                      <label
                        key={tag.cle}
                        className={cn("flex min-h-10 min-w-0 items-center gap-2.5 text-sm", dernier ? "cursor-not-allowed" : "cursor-pointer")}
                      >
                        <Checkbox value={tag.cle} disabled={dernier} />
                        <Tag nom={tag.nom} couleur={tag.couleur} className="max-w-full" />
                      </label>
                    );
                  })}
                </CheckboxGroup>
              )}
            />
            {/* L'aide sous les cases, description du groupe : la règle du dernier groupe s'y lit. */}
            <FieldDescription>{publiee ? "Le dernier groupe ne se retire qu’en brouillon" : "Leurs élèves la voient une fois publiée"}</FieldDescription>
          </FieldSet>
        </Section>

        {/* Leçons dans l'ordre (2026-11-13) : enregistré à la bascule, comme les groupes. */}
        <Section id="reglages-parcours" titre="Parcours">
          <div className="px-5 py-4">
            <Controller
              control={form.control}
              name="ordreImpose"
              render={({ field }) => (
                <Field orientation="horizontal" className="items-start gap-3">
                  <Switch
                    checked={field.value}
                    onCheckedChange={(coche) => {
                      field.onChange(coche);
                      form.handleSubmit(envoyer)().catch(console.error);
                    }}
                    className="mt-0.5"
                  />
                  <FieldContent className="grid gap-0.5">
                    <FieldLabel className="text-sm font-medium">Leçons dans l’ordre</FieldLabel>
                    <FieldDescription>Une leçon s’ouvre quand les précédentes sont terminées</FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          </div>
        </Section>
      </form>

      <Section id="reglages-messages-fin" titre="Messages de fin" description={`Un ${EMAIL} à l’élève qui termine`}>
        <ul className="grid">
          <LigneMessage
            nom="Formation entière"
            texte={messageFin}
            onModifier={() => setMessage({ cible: { genre: "formation", id: reglages.id }, texte: messageFin })}
          />
          {lignes.filter((m) => m.messageFin?.trim()).map(ligneModule)}
        </ul>
        {vides.length ? (
          <details className="group/vides border-t border-line">
            <summary className="anneau-dedans flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 text-sm font-medium text-ink hover:bg-hover [&::-webkit-details-marker]:hidden">
              <span>
                Modules sans message <span className="font-normal text-ink-3 tabular-nums">{vides.length}</span>
              </span>
              <ChevronDown
                className="size-[18px] flex-none text-ink-3 transition-transform group-open/vides:rotate-180"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </summary>
            <ul className="grid border-t border-line">{vides.map(ligneModule)}</ul>
          </details>
        ) : null}
      </Section>

      {message ? (
        <FenetreMessageFin
          key={message.cible.id}
          cible={message.cible}
          message={message.texte}
          ouvert
          onOuvertChange={(ouvert) => (ouvert ? undefined : setMessage(null))}
        />
      ) : null}
    </div>
  );
}

// Une ligne de « Messages de fin » : à qui, le début du message (ou « Aucun message »), « Modifier ».
function LigneMessage({ nom, texte, onModifier }: { nom: string; texte: string | null; onModifier: () => void }) {
  const extrait = texte?.trim().replace(/\s+/g, " ");
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-line px-5 py-3 first:border-t-0">
      <div className="grid min-w-0 gap-0.5">
        <span className="truncate text-sm font-medium text-ink">{nom}</span>
        <span className={cn("texte-meta truncate", extrait ? "text-ink-2" : "text-ink-3")}>{extrait || "Aucun message"}</span>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onModifier} aria-label={`${extrait ? "Modifier" : "Écrire"} le message de fin${FINE}: ${nom}`}>
        <Mail strokeWidth={1.75} aria-hidden="true" />
        {extrait ? "Modifier" : "Écrire"}
      </Button>
    </li>
  );
}
