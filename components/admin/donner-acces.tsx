"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, CircleAlert, KeyRound, Send, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { toast } from "@ui-sdk/react/toast";
import { type BilanDon, donnerAcces } from "@/app/(admin)/admin/actions";
import { useMarquerNouveaux } from "@/components/admin/eleves/nouveaux";
import { SelecteurEtiquettes, useEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { SelecteurTags } from "@/components/selecteur-tags";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, Input } from "@/components/admin/controles";
import { DateInput } from "@/components/ui/date-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import type { CouleurTag } from "@/generated/prisma/enums";
import { dateInsecable, EMAIL, FINE, guillemets, INSECABLE } from "@/lib/typographie";
import { CLE_TAG_LAB, donnerAccesSchema, type DonnerAccesInput, separerEmails } from "@/lib/validations/acces";
import { bilanInquietant, phraseBilan } from "@/lib/validations/automatisations";
import { BoutonEntete } from "@/components/admin/entete-page";
import { useMarque } from "@/components/marque";

// `ouvre` : titres des formations que le tag donne à voir ; `archive` : tag archivé, retiré des choix (lib/tags.ts)
export type TagAcces = { cle: string; nom: string; couleur: CouleurTag; ouvre: string[]; archive?: boolean };

// « 31 déc. 2026 » : la date de fin résumée sur « Plus d’options » fermé
const JOUR_FIN = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

const compte = (n: number, un: string, plusieurs: string) => (n > 1 ? `${n}${INSECABLE}${plusieurs}` : `${n}${INSECABLE}${un}`);
const enumeration = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}` : (mots[0] ?? ""));

function resume(b: BilanDon) {
  const parties = [
    b.crees ? compte(b.crees, "accès donné", "accès donnés") : "",
    b.prolonges ? compte(b.prolonges, "accès prolongé", "accès prolongés") : "",
    b.retablis ? compte(b.retablis, "accès rétabli", "accès rétablis") : "",
    b.abonnements ? compte(b.abonnements, "accès passé en abonnement payant", "accès passés en abonnement payant") : "",
    b.deja ? `${compte(b.deja, "accès existait", "accès existaient")} déjà` : "",
  ].filter(Boolean);
  const qui = b.eleves > 1 ? ` (${b.eleves}${INSECABLE}élèves)` : "";
  const mail = b.emailsEnvoyes ? ` ${compte(b.emailsEnvoyes, "invitation envoyée", "invitations envoyées")}.` : "";
  const tags = b.tagsPoses ? ` ${compte(b.tagsPoses, "tag posé", "tags posés")}.` : "";
  // Un compte administrateur reçoit l'accès mais ne figure pas dans la liste des élèves (rôle ELEVE seulement)
  const admins = !b.administrateurs.length
    ? ""
    : b.eleves === 1
      ? ` Ce compte est administrateur${INSECABLE}: il n’apparaît pas dans la liste des élèves.`
      : ` ${b.administrateurs.join(", ")} ${b.administrateurs.length > 1 ? `sont des comptes administrateurs${INSECABLE}: ils n’apparaissent` : `est un compte administrateur${INSECABLE}: il n’apparaît`} pas dans la liste des élèves.`;
  return `${parties.join(", ") || "Rien n’a changé"}${qui}.${mail}${tags}${admins}`.replace(/^./, (c) => c.toUpperCase());
}

// Fenêtre « Inviter un membre » (maquette v5, s10) : une ou plusieurs adresses, le nom d'un nouvel élève, un ou
// plusieurs groupes d'accès, invitation par e-mail ; la durée (à vie par défaut) et les tags à poser attendent sous
// « Plus d’options », fermé par défaut (passe distill du 2026-11-13 : une aide seulement si elle change une décision).
// `emailInitial` : l'élève est connu (fiche, menu d'une ligne), la fenêtre devient « Donner un accès » et le nom ne se
// demande pas. `tagsInitiaux` : redonner.
export function FenetreDonnerAcces({
  tags,
  ouvert,
  onOuvertChange,
  emailInitial = "",
  tagsInitiaux = [],
}: {
  tags: TagAcces[];
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
  emailInitial?: string;
  tagsInitiaux?: string[];
}) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : onOuvertChange(valeur))}>
      <DialogContent>
        <FormulaireDonnerAcces
          tags={tags}
          emailInitial={emailInitial}
          tagsInitiaux={tagsInitiaux}
          verrouiller={(valeur) => {
            enEnvoi.current = valeur;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireDonnerAcces({
  tags,
  emailInitial,
  tagsInitiaux,
  verrouiller,
  fermer,
}: {
  tags: TagAcces[];
  emailInitial: string;
  tagsInitiaux: string[];
  verrouiller: (enEnvoi: boolean) => void;
  fermer: () => void;
}) {
  const { lab: fonctionLab } = useMarque();
  const router = useRouter();
  const marquerNouveaux = useMarquerNouveaux();
  // Tags à poser : seulement dans une page qui fournit les tags (liste et fiche des élèves)
  const contexteEtiquettes = useEtiquettes();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [echecs, setEchecs] = useState<BilanDon["echecs"]>([]);
  const form = useForm<DonnerAccesInput>({
    resolver: zodResolver(donnerAccesSchema),
    defaultValues: { emails: emailInitial, nom: "", tags: tagsInitiaux, duree: "vie", fin: "", inviter: true, abonnementLab: false, etiquettes: [] },
  });
  const { errors, isSubmitting } = form.formState;
  const [duree, tagsChoisis, inviter, emails, fin, etiquettes] = useWatch({
    control: form.control,
    name: ["duree", "tags", "inviter", "emails", "fin", "etiquettes"],
  });
  // « Plus d’options » : fermé par défaut, rouvert de force par une erreur qu'il cache ; fermé, il dit ce qui n'est pas
  // la valeur par défaut (« jusqu’au 31 déc. 2026 · 2 tags »).
  const [options, setOptions] = useState(false);
  const optionsOuvertes = options || Boolean(errors.fin || errors.etiquettes);
  const reglages = [
    duree === "jusqua" && fin && /^\d{4}-\d{2}-\d{2}$/.test(fin) ? `jusqu’au ${dateInsecable(JOUR_FIN.format(new Date(`${fin}T12:00:00Z`)))}` : "",
    etiquettes.length ? `${etiquettes.length}${INSECABLE}tag${etiquettes.length > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  // Le nom ne vaut que pour un élève qu'on crée : une seule adresse, saisie ici.
  const demanderNom = !emailInitial && separerEmails(emails).length <= 1;
  const ouvre = [...new Set(tags.filter((t) => tagsChoisis.includes(t.cle)).flatMap((t) => t.ouvre))];
  // La liste ne montre que les tags ; les formations ouvertes se lisent sous le champ, une fois les tags choisis.
  const tagsSeuls = tags.map(({ cle, nom, couleur, archive }) => ({ cle, nom, couleur, archive }));
  // Invitations non parties, selon que l'élève s'est déjà connecté ou non
  const jamais = echecs.filter((e) => e.genre === "invitation" && !e.connecte);
  const connectes = echecs.filter((e) => e.genre === "invitation" && e.connecte);

  async function envoyer(valeurs: DonnerAccesInput) {
    setErreurServeur(null);
    setEchecs([]);
    verrouiller(true);
    try {
      const resultat = await donnerAcces({ ...valeurs, nom: demanderNom ? valeurs.nom : undefined });
      if (!resultat.ok) return setErreurServeur(resultat.erreur);
      const { donnees } = resultat;
      marquerNouveaux(donnees.ids);
      router.refresh();
      if (donnees.erreurTags) toast.error(donnees.erreurTags);
      // Des adresses à reprendre : la fenêtre reste ouverte et les nomme. Seuls les accès non ouverts reviennent dans le
      // champ ; une invitation non partie se renvoie depuis le menu de la ligne ou la fiche (un second envoi ici
      // répondrait « déjà »).
      if (donnees.echecs.length) {
        setEchecs(donnees.echecs);
        form.setValue(
          "emails",
          donnees.echecs
            .filter((e) => e.genre === "acces")
            .map((e) => e.email)
            .join(", "),
        );
        toast.warning(resume(donnees), { description: phraseBilan(donnees.automatisations) });
        return;
      }
      // Une automatisation en échec, arrêtée ou un e-mail retenu : avertissement plutôt que succès.
      if (bilanInquietant(donnees.automatisations)) toast.warning(resume(donnees), { description: phraseBilan(donnees.automatisations) });
      else toast.success(resume(donnees), { description: phraseBilan(donnees.automatisations) });
      fermer();
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur("L’enregistrement n’a pas abouti. Rechargez la page pour voir ce qui a été fait, puis réessayez.");
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{emailInitial ? "Donner un accès" : "Inviter un membre"}</DialogTitle>
        {/* Une ligne : l'e-mail d'invitation se règle plus bas (« Envoyer l'e-mail d'invitation »). */}
        <DialogDescription>Les formations s’ouvrent tout de suite</DialogDescription>
      </DialogHeader>

      <DialogBody>
        <Field invalid={errors.emails ? true : undefined} className="gap-1.5">
          <FieldLabel>{emailInitial ? `Adresse ${EMAIL} de l’élève` : `Adresses ${EMAIL}`}</FieldLabel>
          <Input
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={emailInitial ? undefined : "Une ou plusieurs adresses"}
            {...form.register("emails")}
          />
          {/* Pour un élève déjà connu (fiche, carte), l'adresse est remplie : l'aide pour plusieurs adresses n'a pas lieu d'être. */}
          {emailInitial ? null : <FieldDescription>Plusieurs élèves{FINE}? Séparez-les par une virgule</FieldDescription>}
          <FieldError match>{errors.emails?.message}</FieldError>
        </Field>

        {demanderNom ? (
          <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
            <FieldLabel>
              Nom <span className="font-normal text-ink-3">(facultatif)</span>
            </FieldLabel>
            <Input data-icone="personne" autoComplete="off" placeholder="Prénom et nom" {...form.register("nom")} />
            <FieldError match>{errors.nom?.message}</FieldError>
          </Field>
        ) : null}

        <Field invalid={errors.tags ? true : undefined} className="gap-1.5">
          <FieldLabel>Groupes d’accès</FieldLabel>
          <Controller
            control={form.control}
            name="tags"
            render={({ field }) => <SelecteurTags tags={tagsSeuls} valeur={field.value} onChange={field.onChange} invalide={Boolean(errors.tags)} />}
          />
          {/* Ce que les groupes choisis ouvrent : la seule aide qui change la décision */}
          {tagsChoisis.length ? (
            <FieldDescription>
              {ouvre.length ? `Ouvre${FINE}: ${enumeration(ouvre)}` : "Ces groupes n’ouvrent aucune formation pour l’instant"}
            </FieldDescription>
          ) : null}
          <FieldError match>{errors.tags?.message}</FieldError>
        </Field>

        <Collapsible open={optionsOuvertes} onOpenChange={(o) => setOptions(o)}>
          <CollapsibleTrigger className="-my-1 inline-flex min-h-10 w-fit items-center gap-1.5 rounded-sm text-sm font-medium text-ink-2 hover:text-ink">
            Plus d’options
            {reglages.length && !optionsOuvertes ? <span className="font-normal text-ink-3">· {reglages.join(" · ")}</span> : null}
            <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="grid gap-5 pt-3">
              <fieldset className="grid gap-1" aria-describedby={errors.fin ? "acces-fin-erreur" : undefined}>
                <legend className="texte-meta mb-1 font-semibold">Durée de l’accès</legend>
                {/* La date, à droite du second choix, reste hors du groupe radio : ses flèches ↑↓ restent à ses parties. */}
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-4">
                  <Controller
                    control={form.control}
                    name="duree"
                    render={({ field }) => (
                      <RadioGroup<"vie" | "jusqua">
                        aria-label="Durée de l’accès"
                        value={field.value}
                        onValueChange={(valeur) => valeur && field.onChange(valeur)}
                        className="gap-0.5"
                      >
                        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
                          <Radio value="vie" />À vie
                        </label>
                        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
                          <Radio value="jusqua" />
                          Jusqu’au
                        </label>
                      </RadioGroup>
                    )}
                  />
                  <Controller
                    control={form.control}
                    name="fin"
                    render={({ field }) => (
                      <DateInput
                        aria-label="Date de fin"
                        value={field.value || null}
                        onValueChange={(valeur) => field.onChange(valeur ?? "")}
                        disabled={duree !== "jusqua"}
                        className="w-auto justify-self-start"
                        aria-invalid={errors.fin ? true : undefined}
                        aria-describedby={errors.fin ? "acces-fin-erreur" : undefined}
                      />
                    )}
                  />
                </div>
                {errors.fin ? (
                  <p id="acces-fin-erreur" role="alert" className="texte-meta text-error">
                    {errors.fin.message}
                  </p>
                ) : null}
              </fieldset>

              {contexteEtiquettes ? (
                <Field invalid={errors.etiquettes ? true : undefined} className="gap-1.5">
                  <FieldLabel>
                    Tags à poser <span className="font-normal text-ink-3">(facultatif)</span>
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="etiquettes"
                    render={({ field }) => (
                      <SelecteurEtiquettes
                        etiquettes={contexteEtiquettes.etiquettes}
                        valeur={field.value}
                        onChange={field.onChange}
                        creer={contexteEtiquettes.creer}
                        invalide={Boolean(errors.etiquettes)}
                        placeholder="Aucun"
                      />
                    )}
                  />
                  <FieldDescription>Leurs automatisations s’appliquent, sans {EMAIL} de plus</FieldDescription>
                  <FieldError match>{errors.etiquettes?.message}</FieldError>
                </Field>
              ) : null}
            </div>
          </CollapsiblePanel>
        </Collapsible>

        {fonctionLab && tagsChoisis.includes(CLE_TAG_LAB) ? (
          <Controller
            control={form.control}
            name="abonnementLab"
            render={({ field }) => (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-sm">
                <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(coche) => field.onChange(coche === true)} />
                <span className="grid gap-0.5">
                  <span className="font-medium">Abonnement payant au Lab</span>
                  <span className="texte-meta text-ink-3">Stripe ferme l’accès à la résiliation</span>
                </span>
              </label>
            )}
          />
        ) : null}

        <Controller
          control={form.control}
          name="inviter"
          render={({ field }) => (
            // Un seul filet au-dessus : le pied de la fenêtre porte déjà le sien.
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line pt-2.5 text-sm">
              <span id="acces-inviter">Envoyer l’{EMAIL} d’invitation</span>
              <Switch checked={field.value} onCheckedChange={(valeur) => field.onChange(valeur)} aria-labelledby="acces-inviter" />
            </div>
          )}
        />

        {echecs.length ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertTitle>À reprendre{FINE}:</AlertTitle>
            <AlertDescription>
              <ul className="grid gap-0.5 text-sm text-ink">
                {echecs.map((e) => (
                  <li key={e.email}>
                    {e.genre === "invitation" && e.eleveId ? (
                      <Link href={`/admin/eleves/${e.eleveId}`} className="lien donnee">
                        {e.email}
                      </Link>
                    ) : (
                      <span className="donnee">{e.email}</span>
                    )}{" "}
                    · {e.raison}
                  </li>
                ))}
              </ul>
              {echecs.some((e) => e.genre === "acces") ? (
                <p className="texte-meta mt-1.5">
                  {echecs.filter((e) => e.genre === "acces").length > 1 ? "Ces adresses sont remises" : "Cette adresse est remise"} dans le champ{FINE}:
                  renvoyez pour réessayer.
                </p>
              ) : null}
              {/* Un seul chemin pour renvoyer le lien, connecté ou non : la fiche de l'élève (adresse en lien ci-dessus). */}
              {jamais.length || connectes.length ? (
                <p className="texte-meta mt-1.5">
                  L’accès est ouvert{FINE}: pour prévenir {jamais.length + connectes.length > 1 ? "ces élèves" : "l’élève"}, utilisez{" "}
                  {guillemets("Renvoyer le lien de connexion")} sur {jamais.length + connectes.length > 1 ? "leur" : "sa"} fiche.
                </p>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {emailInitial ? (
            <KeyRound strokeWidth={1.75} aria-hidden="true" />
          ) : inviter ? (
            <Send strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <UserPlus strokeWidth={1.75} aria-hidden="true" />
          )}
          {emailInitial ? "Donner l’accès" : inviter ? "Inviter" : "Ajouter"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// Touche N (« Nouveau » de la page des élèves).
export function BoutonInviterMembre({ tags }: { tags: TagAcces[] }) {
  const [ouvert, setOuvert] = useState(false);
  useShortcut("n", () => setOuvert(true), { description: "Inviter un membre" });
  return (
    <>
      <AvecRaccourci libelle="Inviter un membre" touches="n">
        <BoutonEntete icone={<UserPlus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
          Inviter un membre
        </BoutonEntete>
      </AvecRaccourci>
      <FenetreDonnerAcces tags={tags} ouvert={ouvert} onOuvertChange={setOuvert} />
    </>
  );
}
