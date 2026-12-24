"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, CircleAlert, PenLine, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { contenuSession, enregistrerSession, supprimerSession } from "@/app/(admin)/admin/sessions/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { BoutonEntete, MenuEntete } from "@/components/admin/entete-page";
import { type FormulaireSession, formulaireSessionSchema, nombreOuNull } from "@/components/admin/qualiopi/sessions/schemas";
import { type FormateurChoix, SelecteurFormateurs } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { MenuItem, MenuItemIcon, MenuSeparator } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeInput } from "@/components/ui/time-input";
import { dateParis } from "@/lib/heure-paris";
import { FINE, formaterNombre, guillemets, INSECABLE, nomCite } from "@/lib/typographie";
import { LIBELLES_MODALITE, MODALITES_SESSION } from "@/lib/validations/qualiopi";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

export type FormationChoix = { id: string; titre: string };
export type { FormateurChoix };

// Champ date + heure de Paris, posé dans une grille à deux colonnes
function ChampDate({
  control,
  nomJour,
  nomHeure,
  libelle,
}: {
  control: ReturnType<typeof useForm<FormulaireSession>>["control"];
  nomJour: "jourDebut" | "jourFin";
  nomHeure: "heureDebut" | "heureFin";
  libelle: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2.5">
      <Controller
        control={control}
        name={nomJour}
        render={({ field, fieldState }) => (
          <Field invalid={fieldState.invalid || undefined} className="gap-1.5">
            <FieldLabel>{libelle}</FieldLabel>
            <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(v) => field.onChange(typeof v === "string" ? v : "")}>
              <InputGroup className="pr-1">
                <DatePickerInput onBlur={field.onBlur} />
                <DatePickerTrigger />
              </InputGroup>
              <DatePickerContent />
            </DatePicker>
            <FieldError match>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />
      <Controller
        control={control}
        name={nomHeure}
        render={({ field, fieldState }) => (
          <Field invalid={fieldState.invalid || undefined} className="gap-1.5">
            <FieldLabel>Heure</FieldLabel>
            <TimeInput value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />
            <FieldError match>{fieldState.error?.message}</FieldError>
          </Field>
        )}
      />
    </div>
  );
}

function FormulaireSessionDialog({
  id,
  valeurs,
  formations,
  formateurs,
  fermer,
}: {
  id?: string;
  valeurs: FormulaireSession;
  formations: FormationChoix[];
  formateurs: FormateurChoix[];
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<FormulaireSession>({ resolver: zodResolver(formulaireSessionSchema), defaultValues: valeurs });
  const { errors, isSubmitting } = form.formState;
  // L'exemple des horaires ne s'affiche que sous un champ vide
  const horaires = useWatch({ control: form.control, name: "horaires" });
  const choisis = useWatch({ control: form.control, name: "formateursIds" });

  async function envoyer(v: FormulaireSession) {
    setErreurServeur(null);
    try {
      const r = await enregistrerSession({
        id,
        formationId: v.formationId,
        nom: v.nom,
        debut: dateParis(v.jourDebut, v.heureDebut).toISOString(),
        fin: dateParis(v.jourFin, v.heureFin).toISOString(),
        modalite: v.modalite,
        lieu: v.lieu,
        dureeHeures: nombreOuNull(v.dureeHeures),
        formateurNom: v.formateurNom,
        formateursIds: v.formateursIds,
        referentsIds: v.referentsIds.filter((f) => v.formateursIds.includes(f)),
        horaires: v.horaires,
        lienVisio: v.lienVisio,
        notes: v.notes,
      });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(id ? "Session modifiée." : "Session créée.");
      if (id) router.refresh();
      else router.push(`/admin/sessions/${r.donnees.id}`);
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  const [details, setDetails] = useState(Boolean(valeurs.horaires || valeurs.lienVisio || valeurs.formateurNom || valeurs.notes));
  const detailRefuse = Boolean(errors.horaires || errors.lienVisio || errors.formateurNom || errors.notes);

  const invalide = (nom: keyof FormulaireSession) => (errors[nom] ? true : undefined);
  const erreur = (nom: keyof FormulaireSession) => <FieldError match>{errors[nom]?.message}</FieldError>;
  const itemsFormations = formations.map((f) => ({ value: f.id, label: f.titre }));
  const itemsModalites = MODALITES_SESSION.map((m) => ({ value: m, label: LIBELLES_MODALITE[m] }));

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier la session" : "Nouvelle session"}</DialogTitle>
        <DialogDescription>Dates déclarées aux financeurs, heure de Paris</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={invalide("formationId")} className="gap-1.5">
          <FieldLabel>Formation</FieldLabel>
          <Controller
            control={form.control}
            name="formationId"
            render={({ field }) => (
              <Select items={itemsFormations} value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} placeholder="Choisir une formation">
                <SelectTrigger aria-invalid={invalide("formationId")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {itemsFormations.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {erreur("formationId")}
        </Field>

        <Field invalid={invalide("nom")} className="gap-1.5">
          <FieldLabel>Nom de la session</FieldLabel>
          <Input autoComplete="off" {...form.register("nom")} />
          {erreur("nom")}
        </Field>

        <FieldSet className="gap-3">
          <FieldLegend className="sr-only">Dates de la session</FieldLegend>
          <ChampDate control={form.control} nomJour="jourDebut" nomHeure="heureDebut" libelle="Début" />
          <ChampDate control={form.control} nomJour="jourFin" nomHeure="heureFin" libelle="Fin" />
        </FieldSet>

        <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
          <Field invalid={invalide("modalite")} className="gap-1.5">
            <FieldLabel>Modalité</FieldLabel>
            <Controller
              control={form.control}
              name="modalite"
              render={({ field }) => (
                <Select items={itemsModalites} value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {itemsModalites.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field invalid={invalide("dureeHeures")} className="gap-1.5">
            <FieldLabel>Durée prévue, en heures</FieldLabel>
            <Input inputMode="decimal" autoComplete="off" {...form.register("dureeHeures")} />
            {erreur("dureeHeures")}
          </Field>
        </div>

        <Field invalid={invalide("lieu")} className="gap-1.5">
          <FieldLabel>Lieu</FieldLabel>
          <Input autoComplete="off" {...form.register("lieu")} />
          <FieldDescription>Adresse de la salle, ou la plateforme à distance</FieldDescription>
          {erreur("lieu")}
        </Field>

        <Field invalid={invalide("formateursIds")} className="gap-1.5">
          <FieldLabel>Formateurs</FieldLabel>
          <Controller
            control={form.control}
            name="formateursIds"
            render={({ field }) => (
              <SelecteurFormateurs formateurs={formateurs} valeur={field.value} onChange={field.onChange} invalide={invalide("formateursIds")} />
            )}
          />
          <FieldDescription>
            {formateurs.length ? "La session apparaît dans leur espace formateur" : "Ajoutez des formateurs depuis la page Équipe"}
          </FieldDescription>
          {erreur("formateursIds")}
        </Field>

        {choisis.length ? (
          <FieldSet className="gap-2">
            <FieldLegend variant="label">Référents</FieldLegend>
            <FieldDescription>Ils gèrent aussi créneaux et salles</FieldDescription>
            <Controller
              control={form.control}
              name="referentsIds"
              render={({ field }) => (
                <CheckboxGroup value={field.value} onValueChange={(v) => field.onChange(v)}>
                  {formateurs
                    .filter((f) => choisis.includes(f.id))
                    .map((f) => (
                      <label key={f.id} className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-ink pointer-coarse:min-h-11">
                        <Checkbox value={f.id} />
                        <span className="min-w-0 truncate">{f.nom}</span>
                      </label>
                    ))}
                </CheckboxGroup>
              )}
            />
          </FieldSet>
        ) : null}

        {/* Facultatif, rangé à la création ; ouvert d'emblée si la session en porte déjà ou si l'un d'eux est refusé */}
        <Collapsible open={details || detailRefuse} onOpenChange={setDetails} className="border-t border-line">
          <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-medium text-ink">
            <span>
              Horaires, visio, notes <span className="font-normal text-ink-3">(facultatif)</span>
            </span>
            <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="grid gap-4 pt-1 pb-2">
              <Field invalid={invalide("horaires")} className="gap-1.5">
                <FieldLabel>Horaires</FieldLabel>
                <Input autoComplete="off" {...form.register("horaires")} />
                {horaires ? null : (
                  <FieldExemple>
                    9{INSECABLE}h{INSECABLE}30 à 12{INSECABLE}h{INSECABLE}30 et 14{INSECABLE}h à 17{INSECABLE}h
                  </FieldExemple>
                )}
                {erreur("horaires")}
              </Field>

              <Field invalid={invalide("lienVisio")} className="gap-1.5">
                <FieldLabel>Lien de la classe virtuelle</FieldLabel>
                <Input type="url" inputMode="url" autoComplete="off" spellCheck={false} {...form.register("lienVisio")} />
                <FieldDescription>Envoyé aux inscrits avec la convocation</FieldDescription>
                {erreur("lienVisio")}
              </Field>

              <Field invalid={invalide("formateurNom")} className="gap-1.5">
                <FieldLabel>Nom affiché du formateur</FieldLabel>
                <Input autoComplete="off" {...form.register("formateurNom")} />
                <FieldDescription>Sur les documents, si aucun compte ne signe</FieldDescription>
                {erreur("formateurNom")}
              </Field>

              <Field invalid={invalide("notes")} className="gap-1.5">
                <FieldLabel>Notes</FieldLabel>
                <Textarea rows={3} className="min-h-20" {...form.register("notes")} />
                <FieldDescription>Visibles de l’équipe seulement</FieldDescription>
                {erreur("notes")}
              </Field>
            </div>
          </CollapsiblePanel>
        </Collapsible>

        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {id ? "Enregistrer" : "Créer la session"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// « Nouvelle session » : en-tête de la liste (BoutonEntete) ou état vide
export function BoutonNouvelleSession({
  formations,
  formateurs,
  entete = false,
}: {
  formations: FormationChoix[];
  formateurs: FormateurChoix[];
  entete?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const valeurs: FormulaireSession = {
    formationId: formations.length === 1 ? formations[0]!.id : "",
    nom: "",
    // Dates laissées vides : déclarées aux financeurs, elles se choisissent, une date proposée passerait inaperçue
    jourDebut: "",
    heureDebut: "09:00",
    jourFin: "",
    heureFin: "17:00",
    modalite: "DISTANCIEL",
    lieu: "",
    dureeHeures: "",
    formateurNom: "",
    formateursIds: [],
    referentsIds: [],
    horaires: "",
    lienVisio: "",
    notes: "",
  };
  return (
    <>
      {entete ? (
        <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
          Nouvelle session
        </BoutonEntete>
      ) : (
        <Button onClick={() => setOuvert(true)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Nouvelle session
        </Button>
      )}
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <FormulaireSessionDialog formations={formations} formateurs={formateurs} valeurs={valeurs} fermer={() => setOuvert(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

// Épreuves du jury : leurs passages partent aussi, grilles signées comprises (`grillesSignees`, dites à part)
type Contenu = { inscrits: number; signatures: number; reponses: number; creneaux: number; epreuves: number; passages: number; grillesSignees: number };

const pluriel = (n: number, un: string, plusieurs: string) => `${formaterNombre(n)}${INSECABLE}${n > 1 ? plusieurs : un}`;

// « 3 stagiaires inscrits, 2 créneaux d’émargement et 5 signatures » : seulement ce qui existe
function enumerer(c: Contenu) {
  const parties = [
    c.inscrits ? pluriel(c.inscrits, "stagiaire inscrit", "stagiaires inscrits") : null,
    c.creneaux ? pluriel(c.creneaux, "créneau d’émargement", "créneaux d’émargement") : null,
    c.signatures ? pluriel(c.signatures, "signature", "signatures") : null,
    c.reponses ? pluriel(c.reponses, "réponse aux questionnaires", "réponses aux questionnaires") : null,
    c.passages
      ? pluriel(c.passages, "grille de jury", "grilles de jury") +
        (c.grillesSignees ? ` (dont ${formaterNombre(c.grillesSignees)} signée${c.grillesSignees > 1 ? "s" : ""})` : "")
      : null,
  ].filter((p): p is string => p !== null);
  return parties.length > 1 ? `${parties.slice(0, -1).join(", ")} et ${parties.at(-1)}` : (parties[0] ?? "");
}

// Menu « … » de la page d'une session : modifier, supprimer (la confirmation donne ce qui part avec elle)
export function MenuSession({
  id,
  nom,
  valeurs,
  formations,
  formateurs,
}: {
  id: string;
  nom: string;
  valeurs: FormulaireSession;
  formations: FormationChoix[];
  formateurs: FormateurChoix[];
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [contenu, setContenu] = useState<Contenu | null>(null);
  const [erreurContenu, setErreurContenu] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const lecture = useRef(0);

  function ouvrirSuppression() {
    const n = ++lecture.current;
    setContenu(null);
    setErreurContenu(null);
    setSupprimer(true);
    contenuSession({ id })
      .then((r) => {
        if (n !== lecture.current) return;
        if (r.ok) setContenu(r.donnees);
        else setErreurContenu(r.erreur);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (n === lecture.current) setErreurContenu("Le contenu de la session n’a pas pu être lu.");
      });
  }

  function confirmer() {
    demarrer(async () => {
      try {
        const r = await supprimerSession({ id });
        if (!r.ok) return void toast.error(r.erreur);
        setSupprimer(false);
        toast(`Session ${guillemets(nom)} supprimée.`);
        router.push("/admin/sessions");
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const traces = contenu ? contenu.inscrits + contenu.signatures + contenu.reponses + contenu.creneaux + contenu.epreuves + contenu.passages : 0;

  return (
    <>
      <MenuEntete libelle={`Actions pour la session ${guillemets(nom)}`}>
        <MenuItem onSelect={() => setModifier(true)}>
          <MenuItemIcon>
            <PenLine strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Modifier la session
        </MenuItem>
        <MenuSeparator />
        <MenuItem destructive onSelect={ouvrirSuppression}>
          <MenuItemIcon>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Supprimer
        </MenuItem>
      </MenuEntete>

      <Dialog open={modifier} onOpenChange={setModifier}>
        <DialogContent>
          <FormulaireSessionDialog id={id} formations={formations} formateurs={formateurs} valeurs={valeurs} fermer={() => setModifier(false)} />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={supprimer}
        onOpenChange={(o, details) => {
          if (enCours) return details.cancel();
          setSupprimer(o);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer {nomCite(nom)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            {contenu ? (
              traces ? (
                <AlertDialogDescription>
                  Partent avec elle{FINE}: {enumerer(contenu)}. Ce sont des preuves pour l’audit Qualiopi, et rien ne pourra être rétabli.
                </AlertDialogDescription>
              ) : (
                <AlertDialogDescription>Elle n’a ni stagiaire ni créneau{FINE}: rien d’autre ne part avec elle.</AlertDialogDescription>
              )
            ) : null}
            {contenu?.grillesSignees ? (
              <Alert variant="attention">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>
                  {contenu.grillesSignees > 1
                    ? `${formaterNombre(contenu.grillesSignees)} grilles de jury signées seront supprimées`
                    : "Une grille de jury signée sera supprimée"}
                  {FINE}: ce sont des pièces de certification. Exportez les résultats et les grilles avant de supprimer.
                </AlertDescription>
              </Alert>
            ) : null}
            {erreurContenu ? (
              <Alert variant="attention">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreurContenu}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button
              variant="destructive"
              chargement={enCours || (!contenu && !erreurContenu)}
              onClick={() => (contenu || erreurContenu ? confirmer() : undefined)}
            >
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer la session
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
