"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert, MonitorPlay, MoreHorizontal, PenLine, Plus, Signature, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerCreneau, signerCreneauFormateur, supprimerCreneau } from "@/app/(admin)/admin/sessions/actions";
import { Button, Input } from "@/components/admin/controles";
import { SignatureFormateur } from "@/components/admin/qualiopi/sessions/signature-formateur";
import { type FormulaireCreneau, formulaireCreneauSchema } from "@/components/admin/qualiopi/sessions/schemas";
import { EtatVide } from "@/components/etat-vide";
import { Etat } from "@/components/etat";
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
import { cardVariants } from "@/components/ui/card";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableHead, TableHeader, TableRow, TableCell } from "@/components/ui/table";
import { TimeInput } from "@/components/ui/time-input";
import { dateParis } from "@/lib/heure-paris";
import { FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";
const SANS_LIVE = "aucun";

export type CreneauLigne = {
  id: string;
  // Textes déjà écrits par le serveur (heure de Paris)
  jour: string;
  plage: string;
  intitule: string | null;
  live: string | null;
  formateurNom: string | null;
  formateurSigneLe: string | null;
  // Le créneau a commencé : la signature du formateur est attendue (bouton « Signer » sur la ligne)
  commence: boolean;
  signatures: number;
  valeurs: FormulaireCreneau;
};
export type StagiaireEmargement = { id: string; nom: string; signatures: Record<string, string> };
export type LiveChoix = { id: string; libelle: string };

export function Emargement({
  sessionId,
  creneaux,
  stagiaires,
  lives,
  formateurParDefaut,
  jourParDefaut,
}: {
  sessionId: string;
  creneaux: CreneauLigne[];
  stagiaires: StagiaireEmargement[];
  lives: LiveChoix[];
  formateurParDefaut: string;
  jourParDefaut: string;
}) {
  const [nouveau, setNouveau] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="outline" onClick={() => setNouveau(true)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Nouveau créneau
        </Button>
      </div>
      <Dialog open={nouveau} onOpenChange={setNouveau}>
        <DialogContent>
          {nouveau ? (
            <FormulaireCreneauDialog
              sessionId={sessionId}
              lives={lives}
              valeurs={{ jour: jourParDefaut, debut: "09:00", fin: "12:30", intitule: "", evenementId: "" }}
              fermer={() => setNouveau(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <section aria-label="Créneaux" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        {creneaux.length ? (
          <ul>
            {creneaux.map((c) => (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 border-t border-line px-ligne py-3.5 first:border-t-0">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm font-semibold text-ink">
                    {/* Espace insécable avant le point médian : une ligne ne commence pas par « · ». Sous 640 px, l'intitulé
                        a sa ligne, sans point : à la suite, il laissait le point en fin ou en début de ligne selon sa longueur. */}
                    {c.jour}
                    {INSECABLE}· <Plage creneau={c} />
                    {c.intitule ? (
                      <span className="block font-normal text-ink-2 @min-[640px]:inline">
                        <span className="hidden @min-[640px]:inline">{INSECABLE}· </span>
                        {typographie(c.intitule)}
                      </span>
                    ) : null}
                  </span>
                  <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
                    <span>
                      <span className="donnee text-ink-2">
                        {formaterNombre(c.signatures)}/{formaterNombre(stagiaires.length)}
                      </span>{" "}
                      {stagiaires.length > 1 ? "stagiaires ont signé" : "stagiaire a signé"}
                    </span>
                    {c.formateurSigneLe ? (
                      <Etat ton="succes" detail={c.formateurSigneLe}>
                        {c.formateurNom ? `Signé par ${c.formateurNom}` : "Signé par le formateur"}
                      </Etat>
                    ) : (
                      <Etat ton="creux">{c.commence ? "Formateur pas encore signé" : "À venir"}</Etat>
                    )}
                    {c.live ? (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <MonitorPlay className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                        <span className="min-w-0 truncate">{typographie(c.live)}</span>
                      </span>
                    ) : null}
                  </span>
                </div>
                <ActionsCreneau sessionId={sessionId} creneau={c} lives={lives} formateurParDefaut={formateurParDefaut} />
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={Signature} titre="Aucun créneau à émarger" className="py-8">
            Demi-journée ou classe virtuelle
          </EtatVide>
        )}
      </section>

      {creneaux.length && stagiaires.length ? <Grille creneaux={creneaux} stagiaires={stagiaires} /> : null}
    </>
  );
}

// « 15:00 à 17:00 » : les heures en mono, le mot en Inter (le texte entier reste `plage`, pour les libellés)
function Plage({ creneau }: { creneau: CreneauLigne }) {
  return (
    <span className="whitespace-nowrap">
      <span className="donnee">{creneau.valeurs.debut}</span> à{INSECABLE}
      <span className="donnee">{creneau.valeurs.fin}</span>
    </span>
  );
}

// Grille créneaux × stagiaires : signé (heure de signature) ou non. Tableau dès 640 px, une liste par créneau en dessous.
function Grille({ creneaux, stagiaires }: { creneaux: CreneauLigne[]; stagiaires: StagiaireEmargement[] }) {
  const cellule = (s: StagiaireEmargement, c: CreneauLigne) => {
    const heure = s.signatures[c.id];
    return heure ? (
      <span className="inline-flex items-center gap-1 text-success-text">
        <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
        <span className="donnee text-xs">{heure}</span>
        <span className="sr-only">signé</span>
      </span>
    ) : (
      <span className="texte-meta text-ink-3">
        <span aria-hidden="true">·</span>
        <span className="sr-only">pas signé</span>
      </span>
    );
  };
  return (
    <section aria-label="Grille d’émargement" className={cn(cardVariants({ variant: "cadre" }), "overflow-hidden dark:border-line-strong")}>
      <div className="hidden @min-[640px]:block">
        <Table etiquette="Grille d’émargement" className="w-auto min-w-full">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="sticky left-0 z-[1] w-[220px] min-w-[180px] px-4">
                Stagiaire
              </TableHead>
              {creneaux.map((c) => (
                <TableHead key={c.id} scope="col" className="h-auto px-2 py-2 text-center normal-case">
                  <span className="block text-xs font-medium text-ink-2">{c.jour}</span>
                  <span className="block text-xs font-normal text-ink-3">
                    <Plage creneau={c} />
                  </span>
                </TableHead>
              ))}
              <TableHead scope="col" className="px-4 text-right">
                Signés
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stagiaires.map((s) => (
              <TableRow key={s.id} className="group">
                <TableCell className="sticky left-0 z-[1] max-w-[220px] truncate bg-surface px-4 py-2.5 text-sm font-medium group-hover:bg-hover">
                  {s.nom}
                </TableCell>
                {creneaux.map((c) => (
                  <TableCell key={c.id} className="px-2 py-2.5 text-center">
                    {cellule(s, c)}
                  </TableCell>
                ))}
                <TableCell className="px-4 text-right">
                  <span className="donnee text-ink-2">
                    {formaterNombre(Object.keys(s.signatures).length)}/{formaterNombre(creneaux.length)}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid @min-[640px]:hidden" aria-label="Signatures, par créneau">
        {creneaux.map((c) => (
          <li key={c.id} className="grid border-b border-line last:border-b-0">
            <div className="flex items-center justify-between gap-3 bg-surface-2 px-4 py-2.5">
              <span className="text-xs font-medium text-ink-2">
                {c.jour} · <Plage creneau={c} />
              </span>
              <span className="donnee text-xs text-ink-2">
                {formaterNombre(c.signatures)}/{formaterNombre(stagiaires.length)}
              </span>
            </div>
            <ul className="grid">
              {stagiaires.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
                  <span className="min-w-0 truncate text-sm">{s.nom}</span>
                  {cellule(s, c)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActionsCreneau({
  sessionId,
  creneau,
  lives,
  formateurParDefaut,
}: {
  sessionId: string;
  creneau: CreneauLigne;
  lives: LiveChoix[];
  formateurParDefaut: string;
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [signer, setSigner] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [enCours, demarrer] = useTransition();
  const titre = `${creneau.jour}, ${creneau.plage}`;

  function confirmerSuppression() {
    demarrer(async () => {
      try {
        const r = await supprimerCreneau({ id: creneau.id });
        if (!r.ok) return void toast.error(r.erreur);
        setSupprimer(false);
        toast("Créneau supprimé.");
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <div className="flex items-center gap-1.5">
      {creneau.formateurSigneLe || !creneau.commence ? null : (
        <Button variant="outline" size="sm" onClick={() => setSigner(true)} aria-label={`Signer le créneau du ${titre} en tant que formateur`}>
          <Signature strokeWidth={1.75} aria-hidden="true" />
          Signer
        </Button>
      )}
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour le créneau du ${titre}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          {creneau.formateurSigneLe || creneau.commence ? null : (
            <MenuItem onSelect={() => setSigner(true)}>
              <MenuItemIcon>
                <Signature strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Signer en tant que formateur
            </MenuItem>
          )}
          <MenuItem onSelect={() => setModifier(true)}>
            <MenuItemIcon>
              <PenLine strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setSupprimer(true)}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer
          </MenuItem>
        </MenuContent>
      </Menu>

      <Dialog open={modifier} onOpenChange={setModifier}>
        <DialogContent>
          {modifier ? (
            <FormulaireCreneauDialog
              id={creneau.id}
              sessionId={sessionId}
              lives={lives}
              valeurs={creneau.valeurs}
              signatures={creneau.signatures}
              fermer={() => setModifier(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={signer} onOpenChange={setSigner}>
        <DialogContent>
          {signer ? (
            <SignatureFormateur
              titre={titre}
              nomParDefaut={creneau.formateurNom ?? formateurParDefaut}
              envoyer={(nom, trace) => signerCreneauFormateur({ creneauId: creneau.id, nom, trace })}
              fermer={() => {
                setSigner(false);
                router.refresh();
              }}
            />
          ) : null}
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
              Supprimer le créneau du {titre}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {creneau.signatures || creneau.formateurSigneLe
                ? `Il a déjà été signé par ${[
                    creneau.signatures ? `${formaterNombre(creneau.signatures)}${INSECABLE}stagiaire${creneau.signatures > 1 ? "s" : ""}` : null,
                    creneau.formateurSigneLe ? "le formateur" : null,
                  ]
                    .filter(Boolean)
                    .join(" et ")}${FINE}: ces signatures sont des preuves de présence et partent avec lui, sans retour possible.`
                : "Personne ne l’a encore signé."}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={confirmerSuppression}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              {creneau.signatures ? "Supprimer avec les signatures" : "Supprimer le créneau"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FormulaireCreneauDialog({
  id,
  sessionId,
  lives,
  valeurs,
  signatures = 0,
  fermer,
}: {
  id?: string;
  sessionId: string;
  lives: LiveChoix[];
  valeurs: FormulaireCreneau;
  signatures?: number;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<FormulaireCreneau>({ resolver: zodResolver(formulaireCreneauSchema), defaultValues: valeurs });
  const { errors, isSubmitting } = form.formState;
  const intitule = useWatch({ control: form.control, name: "intitule" });
  const choixLives = [{ value: SANS_LIVE, label: "Aucun live" }, ...lives.map((l) => ({ value: l.id, label: l.libelle }))];

  async function envoyer(v: FormulaireCreneau) {
    setErreurServeur(null);
    try {
      const r = await enregistrerCreneau({
        id,
        sessionId,
        debut: dateParis(v.jour, v.debut).toISOString(),
        fin: dateParis(v.jour, v.fin).toISOString(),
        intitule: v.intitule,
        evenementId: v.evenementId || null,
      });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(id ? "Créneau modifié." : "Créneau ajouté.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier le créneau" : "Nouveau créneau"}</DialogTitle>
        <DialogDescription>Heure de Paris</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {signatures ? (
          <Alert variant="attention">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              {formaterNombre(signatures)}
              {INSECABLE}
              {signatures > 1 ? "stagiaires ont" : "stagiaire a"} déjà signé ce créneau{FINE}: ne changez ses heures que pour corriger une erreur de saisie.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5 max-[420px]:grid-cols-2">
          <Field invalid={errors.jour ? true : undefined} className="gap-1.5 max-[420px]:col-span-2">
            <FieldLabel>Date</FieldLabel>
            <Controller
              control={form.control}
              name="jour"
              render={({ field }) => (
                <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(v) => field.onChange(typeof v === "string" ? v : "")}>
                  <InputGroup className="pr-1">
                    <DatePickerInput onBlur={field.onBlur} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
              )}
            />
            <FieldError match>{errors.jour?.message}</FieldError>
          </Field>
          <Field invalid={errors.debut ? true : undefined} className="gap-1.5">
            <FieldLabel>Début</FieldLabel>
            <Controller
              control={form.control}
              name="debut"
              render={({ field }) => <TimeInput value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />}
            />
            <FieldError match>{errors.debut?.message}</FieldError>
          </Field>
          <Field invalid={errors.fin ? true : undefined} className="gap-1.5">
            <FieldLabel>Fin</FieldLabel>
            <Controller
              control={form.control}
              name="fin"
              render={({ field }) => <TimeInput value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />}
            />
            <FieldError match>{errors.fin?.message}</FieldError>
          </Field>
        </div>
        <Field invalid={errors.intitule ? true : undefined} className="gap-1.5">
          <FieldLabel>Intitulé (facultatif)</FieldLabel>
          <Input autoComplete="off" {...form.register("intitule")} />
          {intitule ? null : <FieldExemple>Classe virtuelle 1</FieldExemple>}
          <FieldError match>{errors.intitule?.message}</FieldError>
        </Field>
        <Field className="gap-1.5">
          <FieldLabel>Live lié</FieldLabel>
          <Controller
            control={form.control}
            name="evenementId"
            render={({ field }) => (
              <Select items={choixLives} value={field.value || SANS_LIVE} onValueChange={(v) => field.onChange(!v || v === SANS_LIVE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {choixLives.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldDescription>Pour une classe virtuelle</FieldDescription>
        </Field>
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
          {id ? "Enregistrer" : "Ajouter le créneau"}
        </Button>
      </DialogFooter>
    </form>
  );
}
