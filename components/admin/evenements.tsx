"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BellRing, CircleAlert, Link2, MonitorPlay, MoreHorizontal, PenLine, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type RefObject, useMemo, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { creerEvenement, modifierEvenement, supprimerEvenement, usageEvenement } from "@/app/(admin)/admin/evenements/actions";
import { AutomatisationsLiees, phraseDesactivees, type UsageContenu } from "@/components/admin/constructeur/automatisations-liees";
import type { TagAcces } from "@/components/admin/donner-acces";
import { BoutonEntete } from "@/components/admin/entete-page";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { useRaccourci } from "@/components/raccourcis/registre";
import { allerALaSalleInvalide, EditeurSalles } from "@/components/admin/salles-reunion";
import { SelecteurTags } from "@/components/selecteur-tags";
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
import { Button, Input, Textarea } from "@/components/admin/controles";
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { TimeInput } from "@/components/ui/time-input";
import { EMAIL, FINE, guillemets, INSECABLE, nomCite } from "@/lib/typographie";
import { dateParis } from "@/lib/heure-paris";
import { evenementSchema, type EvenementInput } from "@/lib/validations/evenements";
import { useMarque } from "@/components/marque";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

export type LeconsRediffusion = { formation: string; lecons: { id: string; titre: string }[] }[];
type Contexte = { tags: TagAcces[]; lecons: LeconsRediffusion };

// Ouverte au doigt (ou au stylet), une fenêtre garde le focus sur elle-même : un champ focalisé ouvrirait le clavier
// d'iOS sur la moitié du formulaire. « Ajouter le lien » ne place donc le curseur dans le lien qu'à la souris ou au clavier.
const auDoigt = (source: string) => source === "touch" || source === "pen";
const pointeurDe = (evenement: Event) => (evenement instanceof PointerEvent ? evenement.pointerType : "");

// Phrases des rappels demandés (« Me rappeler » des élèves), dites avant de déplacer ou de supprimer un live.
const elevesRappel = (n: number) => (n > 1 ? `${n}${INSECABLE}élèves ont demandé` : `1${INSECABLE}élève a demandé`);
export const phraseRappelsDeplaces = (n: number) =>
  `${elevesRappel(n)} un rappel${FINE}: il sera remis à zéro et repartira 1${INSECABLE}h avant la nouvelle heure.`;
const phraseRappelsSupprimes = (n: number) =>
  `${n > 1 ? `${n}${INSECABLE}élèves avaient demandé` : `1${INSECABLE}élève avait demandé`} un rappel${FINE}: ${n > 1 ? "ils ne le recevront pas" : "il ne le recevra pas"}.`;

// `tagInitial` : arrivé par « Ajouter un live » de la page d'un groupe d'accès (`?nouveau=<clé>`), la fenêtre s'ouvre tout de
// suite avec ce groupe déjà choisi dans « Groupes d'accès qui voient ce live ». À la fermeture, le paramètre quitte l'adresse : recharger la page ne la
// rouvre pas. `entete` : action de l'en-tête de page, bouton icône de 44 px au téléphone (BoutonEntete).
export function BoutonNouvelEvenement({
  tags,
  lecons,
  jourParDefaut,
  tagInitial = null,
  entete = false,
}: Contexte & { jourParDefaut: string; tagInitial?: string | null; entete?: boolean }) {
  const [ouvert, setOuvert] = useState(tagInitial !== null);
  const changerOuvert = (o: boolean) => {
    setOuvert(o);
    if (!o && tagInitial !== null && new URLSearchParams(window.location.search).has("nouveau")) {
      const adresse = new URL(window.location.href);
      adresse.searchParams.delete("nouveau");
      window.history.replaceState(null, "", `${adresse.pathname}${adresse.search}${adresse.hash}`);
    }
  };
  // Touche N (« Nouveau » de la page) : le bouton de l'en-tête et celui de l'état vide n'en font qu'un.
  useRaccourci("n", () => setOuvert(true), { description: "Nouveau live" });
  return (
    <>
      <AvecRaccourci libelle="Nouveau live" touches="n">
        {entete ? (
          <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
            Nouveau live
          </BoutonEntete>
        ) : (
          <Button onClick={() => setOuvert(true)}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Nouveau live
          </Button>
        )}
      </AvecRaccourci>
      <Dialog open={ouvert} onOpenChange={changerOuvert}>
        <DialogContent>
          <FormulaireEvenement
            tags={tags}
            lecons={lecons}
            valeurs={{
              titre: "",
              description: "",
              jour: jourParDefaut,
              debut: "18:30",
              fin: "19:30",
              lienMeet: "",
              salles: [],
              tags: tagInitial ? [tagInitial] : [],
              rediffusionLeconId: "",
            }}
            fermer={() => changerOuvert(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

// Ce que la page sait d'un live existant : ses valeurs, le nombre de rappels demandés (`rappels`) et de ceux pas encore
// partis (`rappelsEnAttente`), s'il est passé.
type LiveExistant = Contexte & { id: string; valeurs: EvenementInput; rappels: number; rappelsEnAttente: number; passe: boolean };

// Fenêtre de modification d'un événement. `vers` : ouverte depuis « Ajouter le lien » ou « Ajouter la rediffusion » à
// la souris ou au clavier, elle place le curseur dans ce champ-là.
function FenetreModifier({
  ouvert,
  onOuvertChange,
  vers,
  ...live
}: LiveExistant & { ouvert: boolean; onOuvertChange: (ouvert: boolean) => void; vers?: "lien" | "rediffusion" }) {
  const lien = useRef<HTMLInputElement | null>(null);
  const rediffusion = useRef<HTMLDivElement | null>(null);
  const focus = vers === "lien" ? () => lien.current : vers === "rediffusion" ? () => rediffusion.current?.querySelector("input") ?? null : undefined;
  return (
    <Dialog open={ouvert} onOpenChange={onOuvertChange}>
      <DialogContent initialFocus={focus}>
        <FormulaireEvenement {...live} fermer={() => onOuvertChange(false)} lienRef={lien} rediffusionRef={rediffusion} />
      </DialogContent>
    </Dialog>
  );
}

// Raccourci « Ajouter le lien » sous l'alerte d'un live proche ou en cours sans lien de visio.
export function BoutonAjouterLien(live: LiveExistant) {
  const [ouvert, setOuvert] = useState<false | "lien" | "doigt">(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={(_, { source }) => setOuvert(auDoigt(source) ? "doigt" : "lien")}>
        <Link2 strokeWidth={1.75} aria-hidden="true" />
        Ajouter le lien
      </Button>
      <FenetreModifier
        {...live}
        ouvert={ouvert !== false}
        onOuvertChange={(o) => setOuvert(o ? "lien" : false)}
        vers={ouvert === "lien" ? "lien" : undefined}
      />
    </>
  );
}

// « Ajouter la rediffusion » sur la ligne d'un live passé qui n'en a pas : le geste le plus fréquent après un live, à la
// place de la mention « Pas de rediffusion ». Ouvre la fenêtre de modification, curseur dans le champ de la rediffusion
// (sauf au doigt).
export function BoutonAjouterRediffusion(live: LiveExistant) {
  const [ouvert, setOuvert] = useState<false | "champ" | "doigt">(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={(_, { source }) => setOuvert(auDoigt(source) ? "doigt" : "champ")}>
        <MonitorPlay strokeWidth={1.75} aria-hidden="true" />
        Ajouter la rediffusion
      </Button>
      <FenetreModifier
        {...live}
        ouvert={ouvert !== false}
        onOuvertChange={(o) => setOuvert(o ? "champ" : false)}
        vers={ouvert === "champ" ? "rediffusion" : undefined}
      />
    </>
  );
}

// Menu « … » d'un événement : ajouter le lien (s'il manque), modifier, supprimer (en dernier, en erreur). La confirmation
// de suppression dit combien d'élèves attendaient un rappel pour un live à venir.
export function ActionsEvenement({ titre, lienManquant = false, ...live }: LiveExistant & { titre: string; lienManquant?: boolean }) {
  const router = useRouter();
  const [modifier, setModifier] = useState<false | "tout" | "lien">(false);
  const [supprimer, setSupprimer] = useState(false);
  const [enCours, demarrer] = useTransition();
  // Automatisations liées au live (source : suppression refusée ; étape : désactivées), lues à l'ouverture de la
  // confirmation et relues après un refus ; une lecture plus ancienne est ignorée.
  const [usage, setUsage] = useState<UsageContenu | null>(null);
  const [erreurUsage, setErreurUsage] = useState<string | null>(null);
  const lecture = useRef(0);
  const refus = Boolean(usage?.sources.length);
  // Seuls les rappels pas encore partis sont perdus à la suppression ; un live passé n'en attend plus.
  const rappelsPerdus = !live.passe && live.rappelsEnAttente > 0;

  function lireUsage() {
    const n = ++lecture.current;
    setErreurUsage(null);
    usageEvenement({ id: live.id })
      .then((r) => {
        if (n !== lecture.current) return;
        if (r.ok) setUsage(r.donnees);
        else setErreurUsage(r.erreur);
      })
      .catch((erreur: unknown) => {
        console.error(erreur);
        if (n === lecture.current) setErreurUsage("Les automatisations liées à ce live n’ont pas pu être lues. La suppression les vérifiera.");
      });
  }

  function ouvrirSuppression() {
    setUsage(null);
    setSupprimer(true);
    lireUsage();
  }

  function confirmerSuppression() {
    demarrer(async () => {
      try {
        const r = await supprimerEvenement({ id: live.id });
        if (!r.ok) {
          toast.error(r.erreur);
          // Une automatisation reliée entre-temps : la fenêtre la nomme, avec son lien
          return lireUsage();
        }
        setSupprimer(false);
        const desactivees = phraseDesactivees(r.donnees.desactivees);
        toast(`${guillemets(titre)} supprimé.`, desactivees ? { description: desactivees } : undefined);
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${guillemets(titre)}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-60">
          {lienManquant ? (
            <MenuItem onSelect={(e) => setModifier(auDoigt(pointeurDe(e)) ? "tout" : "lien")}>
              <MenuItemIcon>
                <Link2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Ajouter le lien de la visio
            </MenuItem>
          ) : null}
          <MenuItem onSelect={() => setModifier("tout")}>
            <MenuItemIcon>
              <PenLine strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={ouvrirSuppression}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer
          </MenuItem>
        </MenuContent>
      </Menu>

      <FenetreModifier
        {...live}
        ouvert={modifier !== false}
        onOuvertChange={(o) => setModifier(o ? "tout" : false)}
        vers={modifier === "lien" ? "lien" : undefined}
      />

      <AlertDialog
        open={supprimer}
        onOpenChange={(ouvert, details) => {
          if (enCours) return details.cancel();
          setSupprimer(ouvert);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer {nomCite(titre)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            {refus ? null : (
              <AlertDialogDescription>
                Il disparaît de la page des élèves et des agendas abonnés à la prochaine mise à jour de leur flux.
                {rappelsPerdus ? ` ${phraseRappelsSupprimes(live.rappelsEnAttente)}` : ""}
              </AlertDialogDescription>
            )}
            {usage ? <AutomatisationsLiees usage={usage} sujet="Ce live" cible="ce live" /> : null}
            {erreurUsage ? (
              <Alert variant="attention">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreurUsage}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              {refus ? "Fermer" : "Annuler"}
            </AlertDialogClose>
            {refus ? null : (
              // Le temps de lire les automatisations liées, le bouton attend.
              <Button
                variant="destructive"
                chargement={enCours || (!usage && !erreurUsage)}
                onClick={() => (usage || erreurUsage ? confirmerSuppression() : undefined)}
              >
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
                Supprimer le live
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type GroupeLecons = { type: "group"; label: string; items: { value: string; label: string; titre: string }[] };

// Rediffusion (C-41) : liste filtrée à la frappe (formation ou titre de leçon), groupée par formation, flèches et
// Entrée pour choisir, croix pour retirer. La valeur s'affiche « Formation · Leçon ».
function ChampRediffusion({ lecons, valeur, onChange }: { lecons: LeconsRediffusion; valeur: string; onChange: (id: string) => void }) {
  const donnees = useMemo<GroupeLecons[]>(
    () =>
      lecons.map((f) => ({
        type: "group" as const,
        label: f.formation,
        items: f.lecons.map((l) => ({ value: l.id, label: `${f.formation} · ${l.titre}`, titre: l.titre })),
      })),
    [lecons],
  );
  return (
    <Combobox items={donnees} value={valeur || null} onValueChange={(id) => onChange(id ?? "")}>
      <InputGroup>
        <ComboboxInput placeholder="Chercher une leçon vidéo" />
        <InputGroupAddon align="inline-end">
          <ComboboxClear />
          <ComboboxTrigger />
        </InputGroupAddon>
      </InputGroup>
      <ComboboxContent>
        <ComboboxEmpty>Aucune leçon vidéo ne correspond</ComboboxEmpty>
        <ComboboxList>
          {(etat) =>
            (etat.items as GroupeLecons[]).map((groupe) => (
              <ComboboxGroup key={groupe.label}>
                <ComboboxGroupLabel>{groupe.label}</ComboboxGroupLabel>
                {groupe.items.map((o) => (
                  <ComboboxItem key={o.value} value={o.value} label={o.label}>
                    <span className="min-w-0 truncate">{o.titre}</span>
                  </ComboboxItem>
                ))}
              </ComboboxGroup>
            ))
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

// `rappels` : élèves qui ont demandé « Me rappeler » (modification) ; si le jour ou l'heure de début change, la fenêtre
// prévient que leurs rappels repartiront à la nouvelle heure (app/(admin)/admin/evenements/actions.ts les remet à zéro).
function FormulaireEvenement({
  id,
  valeurs,
  tags,
  lecons,
  rappels = 0,
  fermer,
  lienRef,
  rediffusionRef,
}: Contexte & {
  id?: string;
  valeurs: EvenementInput;
  rappels?: number;
  rappelsEnAttente?: number;
  passe?: boolean;
  fermer: () => void;
  lienRef?: RefObject<HTMLInputElement | null>;
  rediffusionRef?: RefObject<HTMLDivElement | null>;
}) {
  const { lab: fonctionLab } = useMarque();
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<EvenementInput>({ resolver: zodResolver(evenementSchema), defaultValues: valeurs });
  const { errors, isSubmitting } = form.formState;
  const { ref: refLien, ...champLien } = form.register("lienMeet");
  const [jour, debut, fin, publics, titre] = useWatch({ control: form.control, name: ["jour", "debut", "fin", "tags", "titre"] });
  // Une fin plus tôt que le début compte pour le lendemain : dit seulement quand c'est le cas.
  const finLendemain = /^\d{2}:\d{2}$/.test(debut) && /^\d{2}:\d{2}$/.test(fin) && fin < debut;
  const deplace = Boolean(id) && (jour !== valeurs.jour || debut !== valeurs.debut);
  // Instant d'ouverture de la fenêtre, lu une fois (le rendu reste pur).
  const [ouverteLe] = useState(() => Date.now());
  // Même règle que le serveur (modifierEvenement) : les rappels ne repartent que si le live, déplacé, commence dans le
  // futur. Un live passé dont on corrige l'heure dans le passé ne remet rien à zéro, et rien n'est annoncé.
  const nouveauDebutFutur = (() => {
    try {
      return /^\d{4}-\d{2}-\d{2}$/.test(jour) && /^\d{2}:\d{2}$/.test(debut) && dateParis(jour, debut).getTime() > ouverteLe;
    } catch {
      return false;
    }
  })();
  // Un live passé (`passe`) n'annonce donc ses rappels que s'il repasse dans le futur.
  const avertirRappels = deplace && rappels > 0 && nouveauDebutFutur;

  async function envoyer(v: EvenementInput) {
    setErreurServeur(null);
    try {
      const r = id ? await modifierEvenement({ id, evenement: v }) : await creerEvenement(v);
      if (!r.ok) return setErreurServeur(r.erreur);
      if (!id) form.reset();
      fermer();
      toast.success(
        id
          ? avertirRappels
            ? `Live déplacé${FINE}: ${rappels > 1 ? `les ${rappels}${INSECABLE}rappels repartiront` : "le rappel repartira"} 1${INSECABLE}h avant la nouvelle heure.`
            : "Live modifié."
          : v.tags.length
            ? `Live publié${FINE}: les élèves de ces groupes le voient déjà.`
            : `Live publié${FINE}: les élèves qui ont l’accès aux lives le voient déjà.`,
      );
      router.refresh();
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  const invalide = (nom: keyof EvenementInput) => (errors[nom] ? true : undefined);
  const erreur = (nom: keyof EvenementInput) => <FieldError match>{errors[nom]?.message}</FieldError>;

  return (
    <form onSubmit={form.handleSubmit(envoyer, allerALaSalleInvalide)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier le live" : "Nouveau live"}</DialogTitle>
        <DialogDescription>{id ? "Les élèves voient le changement aussitôt" : "Il apparaît tout de suite chez les élèves"}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={invalide("titre")} className="gap-1.5">
          <FieldLabel>Titre</FieldLabel>
          <Input autoComplete="off" {...form.register("titre")} />
          {/* L'exemple ne vaut que pour un champ vide */}
          {titre.trim() ? null : (
            <FieldExemple>
              {fonctionLab ? "Live du Lab" : "Live"}
              {FINE}: un agent qui trie vos {EMAIL}s
            </FieldExemple>
          )}
          {erreur("titre")}
        </Field>

        {/* La légende, cachée, nomme le groupe ; l'aide sur l'heure de Paris le décrit. */}
        <FieldSet className="gap-1.5">
          <FieldLegend className="sr-only">Date et heures du live</FieldLegend>
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5 max-[420px]:grid-cols-2">
            <Field invalid={invalide("jour")} className="gap-1.5 max-[420px]:col-span-2">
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
              {erreur("jour")}
            </Field>
            <Field invalid={invalide("debut")} className="gap-1.5">
              <FieldLabel>Début</FieldLabel>
              <Controller
                control={form.control}
                name="debut"
                render={({ field }) => <TimeInput value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />}
              />
              {erreur("debut")}
            </Field>
            <Field invalid={invalide("fin")} className="gap-1.5">
              <FieldLabel>Fin</FieldLabel>
              <Controller
                control={form.control}
                name="fin"
                render={({ field }) => <TimeInput value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} onBlur={field.onBlur} />}
              />
              {erreur("fin")}
            </Field>
          </div>
          <FieldDescription>{finLendemain ? "Heure de Paris, fin le lendemain" : "Heure de Paris"}</FieldDescription>
          {avertirRappels ? (
            <Alert variant="attention" className="mt-1">
              <BellRing strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>{phraseRappelsDeplaces(rappels)}</AlertDescription>
            </Alert>
          ) : null}
        </FieldSet>

        <Field invalid={invalide("lienMeet")} className="gap-1.5">
          <FieldLabel>Lien de la visio</FieldLabel>
          <Input
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="Collez le lien Meet, Zoom ou Teams"
            ref={(el) => {
              refLien(el);
              if (lienRef) lienRef.current = el;
            }}
            {...champLien}
          />
          <FieldDescription>Montré aux élèves 15{INSECABLE}min avant le début</FieldDescription>
          {erreur("lienMeet")}
        </Field>

        <Controller
          control={form.control}
          name="salles"
          render={({ field }) => (
            <EditeurSalles
              salles={field.value}
              onChange={field.onChange}
              nouvelle={(n) => ({ libelle: `Salle ${n + 1}`, url: "" })}
              erreurs={errors.salles}
              aide="Pour des groupes en parallèle"
            />
          )}
        />

        <Field invalid={invalide("description")} className="gap-1.5">
          <FieldLabel>Description</FieldLabel>
          <Textarea rows={3} className="min-h-20" {...form.register("description")} />
          {erreur("description")}
        </Field>

        {/* Public : les groupes d'accès, même sélecteur que « Donner un accès » */}
        <Field invalid={invalide("tags")} className="gap-1.5">
          <FieldLabel>Groupes d’accès qui voient ce live</FieldLabel>
          <Controller
            control={form.control}
            name="tags"
            render={({ field }) => <SelecteurTags tags={tags} valeur={field.value} onChange={field.onChange} placeholder="Groupe ou formation" />}
          />
          {/* Public par défaut dit en clair : sans groupe choisi, les élèves d'un groupe « Accès aux lives »
              (lib/public-lives.ts ; avant le 2026-12-05, tous les élèves). */}
          <FieldDescription>
            {publics.length ? "Seuls les élèves de ces groupes le voient" : `Sans groupe${FINE}: les élèves qui ont l’accès aux lives`}
          </FieldDescription>
          {erreur("tags")}
        </Field>

        {/* La rediffusion n'existe qu'après le live : elle se règle en modifiant le live, pas à sa création. */}
        {id ? (
          <Field className="gap-1.5">
            <FieldLabel>Rediffusion</FieldLabel>
            <div ref={rediffusionRef}>
              <Controller
                control={form.control}
                name="rediffusionLeconId"
                render={({ field }) => <ChampRediffusion lecons={lecons} valeur={field.value} onChange={field.onChange} />}
              />
            </div>
            <FieldDescription>Après le live, les élèves y sont envoyés</FieldDescription>
          </Field>
        ) : null}
        {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {id ? "Enregistrer" : "Publier le live"}
        </Button>
      </DialogFooter>
    </form>
  );
}
