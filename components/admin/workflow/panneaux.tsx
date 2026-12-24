"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, CalendarDays, ChevronDown, CircleAlert, CircleCheck, Eye, Flag, KeyRound, Layers, Send, ShoppingBag, Trash2, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import {
  type Control,
  Controller,
  type DefaultValues,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type UseFormReturn,
  useForm,
  useWatch,
} from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { z } from "zod";
import {
  apercuEmailAction,
  enregistrerObjectifAction,
  essayerWebhookAction,
  modifierDeclencheurAction,
  modifierEtapeAction,
  regenererSecretAction,
  supprimerEtapeAction,
} from "@/app/(admin)/admin/automatisations/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { SelecteurEtiquettes, useEtiquettes } from "@/components/admin/selecteur-etiquettes";
import {
  ACTION_CHOIX,
  AvertissementQuota,
  type ChoixQuand,
  choixDe,
  CONDITION_CHOIX,
  DECLENCHEUR_CHOIX,
  DerniereReponse,
  ERREUR_RESEAU,
  FAMILLES_ACTION,
  FAMILLES_CONDITION,
  FAMILLES_QUAND,
  type Famille,
  PastilleEtape,
  type Reponse,
} from "@/components/admin/workflow/commun";
import { nombre } from "@/components/admin/workflow/format";
import { SelecteurTags } from "@/components/selecteur-tags";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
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
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { type ListData, Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ChoixAutomatisations, EtapeEditeur, WorkflowEditeur } from "@/lib/automatisations-admin";
import { FINE, guillemets, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import {
  ALERTE_MAX,
  aSeuil,
  BORNES_ATTENTE,
  BORNES_DELAI,
  BORNES_DELAI_HEURES,
  BORNES_JOURS,
  BORNES_SEUIL,
  BORNES_SEUIL_CONDITION,
  CIBLE_DE_LA_CONDITION,
  CIBLES_DE_L_ACTION,
  CONDITIONS_CIBLE_FACULTATIVE,
  type ActionAuto,
  type ConditionAuto,
  type Declencheur,
  declencheurSchema,
  delaiEnHeures,
  delaiEnJours,
  DUREE_MAX_JOURS,
  GENRES_SOURCE,
  type GenreSource,
  LIBELLE_CONDITION,
  LIBELLE_TYPE_ETAPE,
  MESSAGE_MAX,
  modifierEtapeSchema,
  NOTE_MAX,
  OBJET_MAX,
  sourceFacultative,
} from "@/lib/validations/automatisations";
import { useMarque } from "@/components/marque";

// Panneau d'un bloc de la toile (/admin/automatisations/<id>) : le formulaire du déclencheur (déclencheur, source, délai,
// audience) ou d'une étape (action, attente, condition), enregistré par « Enregistrer » ; « Supprimer l'étape ». Les
// résumés et l'état (complet ou à compléter) des blocs viennent du serveur, relus après chaque enregistrement.

const [schemaAction, schemaAttente, schemaCondition] = modifierEtapeSchema.options;
type EntreeDeclencheur = z.input<typeof declencheurSchema>;
type SortieDeclencheur = z.output<typeof declencheurSchema>;
type EntreeAction = z.input<typeof schemaAction>;
type SortieAction = z.output<typeof schemaAction>;
type EntreeAttente = z.input<typeof schemaAttente>;
type SortieAttente = z.output<typeof schemaAttente>;
type EntreeCondition = z.input<typeof schemaCondition>;
type SortieCondition = z.output<typeof schemaCondition>;

export type Selection = { genre: "declencheur" } | { genre: "objectif" } | { genre: "etape"; id: string };

// `ouvrirObjectif` : le panneau du déclencheur mène à celui de l'objectif
type Commun = { workflow: WorkflowEditeur; choix: ChoixAutomatisations; fermer: () => void; onSecret: (secret: string) => void; ouvrirObjectif: () => void };

// Ce que montre le panneau : le formulaire du bloc choisi, ou l'attente de l'étape tout juste ajoutée (avant la relecture)
export function ContenuPanneau({ selection, ...commun }: Commun & { selection: Selection }) {
  if (selection.genre === "declencheur") {
    const d = commun.workflow.declencheur;
    // Le formulaire repart des valeurs enregistrées après chaque enregistrement (clé : ce qui est enregistré)
    const cle = JSON.stringify([
      d.declencheur,
      d.source?.id,
      d.delaiJours,
      d.delaiHeures,
      d.seuil,
      d.audienceRestreinte,
      d.audienceEtiquettes,
      d.audienceGroupes,
      d.exclusionEtiquettes,
    ]);
    return <FormulaireDeclencheur key={cle} {...commun} />;
  }
  if (selection.genre === "objectif") {
    const o = commun.workflow.objectif;
    const cle = JSON.stringify(o ? [o.id, o.condition, o.config, o.groupes, o.etiquettes, o.formation, o.offre, o.lecon, o.live] : null);
    return <FormulaireObjectif key={cle} {...commun} />;
  }
  const etape = commun.workflow.etapes.find((e) => e.id === selection.id);
  if (!etape) {
    return (
      <div className="grid gap-2 p-4" aria-busy="true">
        <p className="texte-meta text-ink-3" role="status">
          Chargement de l’étape…
        </p>
      </div>
    );
  }
  const cle = JSON.stringify([
    etape.id,
    etape.action,
    etape.condition,
    etape.config,
    etape.groupes,
    etape.etiquettes,
    etape.formation,
    etape.offre,
    etape.lecon,
    etape.module,
    etape.live,
    etape.automatisations,
    etape.webhookSecretDefini,
  ]);
  if (etape.type === "ACTION") return <FormulaireAction key={cle} etape={etape} {...commun} />;
  if (etape.type === "ATTENTE") return <FormulaireAttente key={cle} etape={etape} {...commun} />;
  return <FormulaireCondition key={cle} etape={etape} {...commun} />;
}

// ---------- Cadre commun d'un panneau ----------

// Ce qui manque, sur une ligne sous le titre : combien de points s'il y en a plusieurs, puis le premier (la liste
// entière au survol)
function aCompleter(problemes: string[]) {
  const premier = problemes[0] ?? "";
  return `À compléter${problemes.length > 1 ? ` (${problemes.length})` : ""}${FINE}: ${premier.charAt(0).toLowerCase()}${premier.slice(1)}`;
}

function CadrePanneau({
  type,
  action,
  titre,
  problemes,
  fermer,
  onSubmit,
  enCours,
  modifie,
  erreur,
  supprimer,
  children,
}: {
  type: "DECLENCHEUR" | "ACTION" | "ATTENTE" | "CONDITION" | "OBJECTIF";
  action?: ActionAuto | null;
  titre: string;
  problemes: string[];
  fermer: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  enCours: boolean;
  modifie: boolean;
  erreur: string | null;
  supprimer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
        <PastilleEtape type={type} action={action} />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h2 className="titre-carte text-ink">{titre}</h2>
          {problemes.length ? (
            <p className="texte-meta flex min-w-0 items-center gap-1.5 text-warn-text" title={problemes.join(" ")}>
              <CircleAlert className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 truncate">{aCompleter(problemes)}</span>
            </p>
          ) : (
            <p className="texte-meta flex items-center gap-1.5 text-success-text">
              <CircleCheck className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
              Complet
            </p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={fermer} aria-label="Fermer le panneau">
          <X strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
      {/* relative : les champs cachés des interrupteurs, cases et radios (UI SDK) restent dans la zone qui défile */}
      <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto px-4 py-4 [scrollbar-gutter:stable]">
        {children}
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">{supprimer}</div>
        <div className="flex min-w-0 items-center gap-3">
          {modifie ? <span className="texte-meta text-ink-3">Non enregistré</span> : null}
          <Button type="submit" chargement={enCours}>
            Enregistrer
          </Button>
        </div>
      </div>
    </form>
  );
}

// Rend l'erreur du serveur sous son champ quand il le désigne ET qu'il est affiché (`visibles`), sinon dans le panneau :
// une erreur posée sur un champ masqué (audience « tous », autre action) resterait invisible.
function rendreErreur<T extends FieldValues>(
  form: UseFormReturn<T, unknown, unknown>,
  visibles: string[],
  r: { erreur: string; champ?: string | null },
  setErreur: (e: string) => void,
) {
  if (r.champ && visibles.includes(r.champ)) form.setError(r.champ as FieldPath<T>, { message: r.erreur });
  else setErreur(r.erreur);
}

// Validation refusée sur un champ que le panneau n'affiche pas : sans ce message, « Enregistrer » ne ferait rien de visible.
function signalerMasquees(errors: FieldErrors, visibles: string[], setErreur: (e: string | null) => void) {
  const masquee = Object.entries(errors).find(([champ]) => !visibles.includes(champ));
  if (!masquee) return setErreur(null);
  const v = masquee[1] as { message?: unknown } | undefined;
  const message = typeof v?.message === "string" && v.message ? v.message : "un réglage masqué est invalide.";
  setErreur(`Enregistrement impossible${FINE}: ${message.charAt(0).toLowerCase()}${message.slice(1)}`);
}

// Un choix déjà fait se replie en une ligne (le choix et « Changer ») : le reste du formulaire reste en vue. Son aide
// ne se répète pas ici (elle tiendrait sur deux lignes à côté du bouton) : « Changer » la rouvre dans la liste.
function ChoixReplie({
  legende,
  choisi,
  ouvert,
  ouvrir,
  children,
}: {
  legende: string;
  choisi: string | null;
  ouvert: boolean;
  ouvrir: () => void;
  children: ReactNode;
}) {
  if (ouvert || !choisi) return children;
  return (
    <div className="grid min-w-0 gap-1.5">
      <span className="texte-meta font-semibold">{legende}</span>
      <div className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-ink bg-accent-soft px-3 py-2.5 text-sm">
        <span className="min-w-0 font-medium">{choisi}</span>
        <Button type="button" variant="outline" size="sm" onClick={ouvrir}>
          Changer
        </Button>
      </div>
    </div>
  );
}

// Choix en une liste à filets (déclencheur, action, audience, condition) : des familles titrées, une ligne par choix
// (44 px au moins), l'aide sous le seul choix coché. Un seul groupe de boutons radio : les flèches passent d'une famille à
// l'autre. Plusieurs familles : chacune se replie (seule celle du choix fait est ouverte), pour ne jamais montrer un mur
// d'options ; son en-tête dit combien elle en compte.
function ListeChoix<T extends string>({
  legende,
  etiquette,
  familles,
  valeur,
  onChange,
  textes,
  erreur,
  separee = false,
}: {
  legende: string;
  etiquette: string;
  familles: Famille<T>[];
  valeur: T | "";
  onChange: (v: T) => void;
  textes: Record<T, { titre: string; aide: string }>;
  erreur?: string;
  separee?: boolean;
}) {
  const repliable = familles.length > 1;
  const [ouvertes, setOuvertes] = useState<string[]>(() => familles.filter((f) => valeur && f.choix.includes(valeur as T)).map((f) => f.titre));
  const lignes = (f: Famille<T>) => (
    <div className="grid divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
      {f.choix.map((c) => (
        <Label
          key={c}
          className="flex min-h-11 min-w-0 cursor-pointer items-start gap-2.5 px-3 py-2.5 text-sm font-normal transition-colors duration-150 ease-fil hover:bg-hover has-data-[checked]:bg-accent-soft"
        >
          <Radio value={c} className="mt-0.5" />
          <span className="grid min-w-0 gap-0.5">
            <span className="font-medium">{textes[c].titre}</span>
            {c === valeur ? <span className="texte-meta text-ink-3">{textes[c].aide}</span> : null}
          </span>
        </Label>
      ))}
    </div>
  );
  return (
    <fieldset className={cn("grid min-w-0 gap-2", separee && "border-t border-line pt-4")}>
      <legend className={cn("texte-meta mb-1 font-semibold", separee && "float-left")}>{legende}</legend>
      <RadioGroup<T>
        value={valeur || null}
        onValueChange={(v) => v && onChange(v)}
        aria-label={etiquette}
        className={cn("grid", repliable ? "gap-1.5" : "gap-3", separee && "clear-left")}
      >
        {repliable ? (
          // Familles repliables : plusieurs ouvertes à la fois ; une famille fermée retire ses choix de la page (et des flèches)
          <Accordion multiple value={ouvertes} onValueChange={(v) => setOuvertes(v)} className="gap-1.5">
            {familles.map((f) => (
              <AccordionItem key={f.titre} value={f.titre} className="grid border-b-0">
                <AccordionHeader render={<div />}>
                  <AccordionTrigger className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-1 text-left hover:bg-hover">
                    <span className="surtitre">{f.titre}</span>
                    <span className="flex items-center gap-2">
                      {valeur && f.choix.includes(valeur as T) && !ouvertes.includes(f.titre) ? (
                        <span className="texte-meta truncate text-ink-2">{textes[valeur as T].titre}</span>
                      ) : (
                        <span className="texte-meta text-ink-3">{nombre(f.choix.length, "choix", "choix")}</span>
                      )}
                      <ChevronDown data-chevron className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  </AccordionTrigger>
                </AccordionHeader>
                <AccordionPanel>
                  <div className="pt-1 pb-1.5">{lignes(f)}</div>
                </AccordionPanel>
              </AccordionItem>
            ))}
          </Accordion>
        ) : (
          familles.map((f) => (
            <div key={f.titre || "choix"} className="grid gap-1.5">
              {f.titre ? <p className="surtitre px-0.5">{f.titre}</p> : null}
              {lignes(f)}
            </div>
          ))
        )}
      </RadioGroup>
      {erreur ? <p className="texte-meta text-error">{erreur}</p> : null}
    </fieldset>
  );
}

const AUDIENCE: Record<"tous" | "certains", { titre: string; aide: string }> = {
  tous: { titre: "Tous les membres", aide: "Pour tous ceux que le déclencheur concerne." },
  certains: { titre: "Seulement certains membres", aide: "Ceux qui ont l’un des tags ou groupes choisis." },
};
const FAMILLE_AUDIENCE: Famille<"tous" | "certains">[] = [{ titre: "", choix: ["tous", "certains"] }];

// ---------- Déclencheur ----------

const LIBELLE_SOURCE: Record<GenreSource, string> = {
  etiquette: "Tag",
  offre: "Offre",
  groupe: "Groupe d’accès",
  formation: "Formation ou module",
  module: "Formation ou module",
  lecon: "Leçon",
  live: "Live",
};
// Libellé du champ de la source des déclencheurs à plusieurs genres ou à source facultative
const LIBELLE_SOURCE_DU: Partial<Record<Declencheur, string>> = {
  ACCES_EXPIRE_BIENTOT: "Groupe d’accès",
  LIVRABLE_DEPOSE: "Formation ou leçon atelier",
  LIVRABLE_CORRIGE: "Formation ou leçon atelier",
  PROGRESSION_ATTEINTE: "Formation",
  PAIEMENT_ECHOUE: "Groupe d’accès ou offre",
  LIVE_PRESENT: "Groupe d’accès ou live",
  LIVE_ABSENT: "Groupe d’accès ou live",
  QUESTION_POSEE: "Formation",
  QUESTION_SANS_REPONSE: "Formation",
  QUIZ_ECHOUE: "Formation ou leçon quiz",
};
// Source facultative laissée vide : ce qu'elle vaut
const TOUTES_SOURCES: Partial<Record<Declencheur, string>> = {
  ACCES_EXPIRE_BIENTOT: "Tous les groupes",
  LIVRABLE_DEPOSE: "Toutes les leçons atelier",
  LIVRABLE_CORRIGE: "Toutes les leçons atelier",
  PAIEMENT_ECHOUE: "Tous les paiements",
  LIVE_PRESENT: "Tous les lives",
  LIVE_ABSENT: "Tous les lives",
  QUESTION_POSEE: "Toutes les formations",
  QUESTION_SANS_REPONSE: "Toutes les formations",
  QUIZ_ECHOUE: "Tous les quiz",
};
const DELAI_PAR_DEFAUT = { DELAI_APRES_ACCES: 7, INACTIF: 30, ACCES_EXPIRE_BIENTOT: 7 } as const;
const SEUIL_PAR_DEFAUT = { PROGRESSION_ATTEINTE: 50, QUIZ_ECHOUE: 3 } as const;
// Les choix doubles : la variante choisie ensuite (déposé ou corrigé, présent ou absent, posée ou sans réponse)
const VARIANTES: Partial<Record<Declencheur, { legende: string; options: { valeur: Declencheur; libelle: string }[] }>> = {
  LIVRABLE_DEPOSE: {
    legende: "Quand le livrable est",
    options: [
      { valeur: "LIVRABLE_DEPOSE", libelle: "déposé par le membre" },
      { valeur: "LIVRABLE_CORRIGE", libelle: "corrigé par l’équipe" },
    ],
  },
  LIVE_PRESENT: {
    legende: "Quand le membre est noté",
    options: [
      { valeur: "LIVE_PRESENT", libelle: "présent" },
      { valeur: "LIVE_ABSENT", libelle: "absent" },
    ],
  },
  QUESTION_POSEE: {
    legende: "Quand la question",
    options: [
      { valeur: "QUESTION_POSEE", libelle: "est publiée" },
      { valeur: "QUESTION_SANS_REPONSE", libelle: "reste sans réponse de l’équipe" },
    ],
  },
};
const varianteDe = (d: Declencheur) => VARIANTES[choixDe(d) as Declencheur] ?? null;

function FormulaireDeclencheur({ workflow, choix, fermer, ouvrirObjectif }: Commun) {
  const router = useRouter();
  const contexte = useEtiquettes();
  const etiquettes = contexte?.etiquettes ?? choix.etiquettes.map((e) => ({ ...e, emailAuAjout: false, agitAuRetrait: false }));
  const d = workflow.declencheur;
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeDeclencheur, unknown, SortieDeclencheur>({
    resolver: zodResolver(declencheurSchema),
    defaultValues: {
      id: workflow.id,
      declencheur: d.declencheur ?? undefined,
      sourceId: d.source?.id ?? "",
      sourceGenre: d.source?.genre ?? null,
      delaiJours: d.delaiJours,
      delaiHeures: d.delaiHeures,
      seuil: d.seuil,
      audienceRestreinte: d.audienceRestreinte,
      audienceEtiquettes: d.audienceEtiquettes.map((e) => e.id),
      audienceGroupes: d.audienceGroupes.map((g) => g.id),
      exclusionEtiquettes: d.exclusionEtiquettes.map((e) => e.id),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [declencheur, delaiJours, restreinte, seuil] = useWatch({ control: form.control, name: ["declencheur", "delaiJours", "audienceRestreinte", "seuil"] });
  const genres = declencheur ? GENRES_SOURCE[declencheur] : [];
  const genreSource = (genres[0] as GenreSource | undefined) ?? "aucune";
  const facultative = declencheur ? sourceFacultative(declencheur) : false;
  // Déclencheurs d'avant l'extension : leurs sélecteurs propres ; les autres : un menu de sources par sections
  const ancien = declencheur ? !facultative && genres.length === 1 && declencheur !== "PROGRESSION_ATTEINTE" : false;
  const enJours = declencheur ? delaiEnJours(declencheur) : false;
  const enHeures = declencheur ? delaiEnHeures(declencheur) : false;
  const bornes = declencheur && delaiEnJours(declencheur) ? BORNES_DELAI[declencheur] : null;
  const bornesSeuil = declencheur && aSeuil(declencheur) ? BORNES_SEUIL[declencheur] : null;
  const variante = declencheur ? varianteDe(declencheur) : null;
  const [choixOuvert, setChoixOuvert] = useState(!d.declencheur);
  const memesGenres = (a: Declencheur, b: Declencheur) => GENRES_SOURCE[a].join() === GENRES_SOURCE[b].join();

  // Changer de déclencheur change la nature de la source : on repart de zéro (sauf formation et module, choisis ensemble,
  // et les variantes d'un même choix).
  function choisirDeclencheur(c: ChoixQuand) {
    const garde = declencheur && choixDe(declencheur) === c;
    const nouveau: Declencheur = garde ? declencheur : c;
    const formationOuModule = (x: Declencheur | undefined) => x === "FORMATION_TERMINEE" || x === "MODULE_TERMINE";
    if (!declencheur || (!memesGenres(declencheur, nouveau) && !(formationOuModule(declencheur) && formationOuModule(nouveau)))) {
      form.setValue("sourceId", "", { shouldDirty: true });
      form.setValue("sourceGenre", null, { shouldDirty: true });
    }
    form.setValue("delaiJours", delaiEnJours(nouveau) ? (declencheur && delaiEnJours(declencheur) ? delaiJours : DELAI_PAR_DEFAUT[nouveau]) : null, {
      shouldDirty: true,
    });
    form.setValue("delaiHeures", delaiEnHeures(nouveau) ? (form.getValues("delaiHeures") ?? 24) : null, { shouldDirty: true });
    form.setValue("seuil", aSeuil(nouveau) ? (declencheur === nouveau ? seuil : SEUIL_PAR_DEFAUT[nouveau]) : null, { shouldDirty: true });
    form.setValue("declencheur", nouveau, { shouldDirty: true });
    form.clearErrors();
  }
  function choisirVariante(v: Declencheur) {
    form.setValue("declencheur", v, { shouldDirty: true });
    form.setValue("delaiHeures", delaiEnHeures(v) ? (form.getValues("delaiHeures") ?? 24) : null, { shouldDirty: true });
    form.clearErrors();
  }

  // Champs affichés : la source, le délai et le seuil selon le déclencheur, l'audience visée seulement si elle est restreinte
  const visibles = [
    "declencheur",
    "exclusionEtiquettes",
    ...(genreSource !== "aucune" ? ["sourceId", "sourceGenre"] : []),
    ...(enJours ? ["delaiJours"] : []),
    ...(enHeures ? ["delaiHeures"] : []),
    ...(bornesSeuil ? ["seuil"] : []),
    ...(restreinte ? ["audienceEtiquettes", "audienceGroupes"] : []),
  ];

  async function envoyer(v: SortieDeclencheur) {
    setErreur(null);
    try {
      const r = await modifierDeclencheurAction(v);
      if (!r.ok) return rendreErreur(form, visibles, r, setErreur);
      toast.success(workflow.active ? `Déclencheur enregistré${FINE}: il vaut pour ce qui arrive à partir de maintenant.` : "Déclencheur enregistré.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }

  const objectif = workflow.objectif;
  return (
    <CadrePanneau
      type="DECLENCHEUR"
      titre="Déclencheur"
      problemes={d.problemes}
      fermer={fermer}
      onSubmit={form.handleSubmit(envoyer, (e) => signalerMasquees(e, visibles, setErreur))}
      enCours={isSubmitting}
      modifie={isDirty}
      erreur={erreur}
    >
      <ChoixReplie
        legende="Quand"
        choisi={declencheur ? DECLENCHEUR_CHOIX[choixDe(declencheur)].titre : null}
        ouvert={choixOuvert}
        ouvrir={() => setChoixOuvert(true)}
      >
        <ListeChoix
          legende="Quand"
          etiquette="Déclencheur"
          familles={FAMILLES_QUAND}
          valeur={declencheur ? choixDe(declencheur) : ""}
          onChange={choisirDeclencheur}
          textes={DECLENCHEUR_CHOIX}
          erreur={errors.declencheur?.message}
        />
      </ChoixReplie>

      {declencheur && variante ? (
        <fieldset className="grid gap-1">
          <legend className="texte-meta mb-1 font-semibold">{variante.legende}</legend>
          <RadioGroup<Declencheur>
            value={declencheur}
            onValueChange={(v) => v && choisirVariante(v)}
            aria-label={variante.legende}
            className="flex flex-wrap gap-x-5"
          >
            {variante.options.map((o) => (
              <Label key={o.valeur} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                <Radio value={o.valeur} />
                {o.libelle}
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
      ) : null}

      {declencheur && genreSource !== "aucune" ? (
        <Field invalid={errors.sourceId ? true : undefined} className="gap-1.5">
          <FieldLabel>
            {LIBELLE_SOURCE_DU[declencheur] ?? LIBELLE_SOURCE[genreSource]}
            {facultative ? <span className="font-normal text-ink-3"> (facultatif)</span> : null}
          </FieldLabel>
          <Controller
            control={form.control}
            name="sourceId"
            render={({ field }) =>
              !ancien ? (
                <ChoixSource
                  declencheur={declencheur}
                  choix={choix}
                  valeur={field.value ? { id: field.value, genre: form.getValues("sourceGenre") ?? genreSource } : null}
                  onChange={(v) => {
                    form.setValue("sourceGenre", v?.genre ?? null, { shouldDirty: true });
                    field.onChange(v?.id ?? "");
                  }}
                  tous={facultative ? (TOUTES_SOURCES[declencheur] ?? "Toutes") : null}
                  invalide={Boolean(errors.sourceId)}
                />
              ) : genreSource === "etiquette" ? (
                <SelecteurEtiquettes
                  seul
                  etiquettes={etiquettes}
                  valeur={field.value ? [field.value] : []}
                  onChange={(ids) => field.onChange(ids.at(-1) ?? "")}
                  creer={contexte?.creer}
                  invalide={Boolean(errors.sourceId)}
                  placeholder={field.value ? "" : "Choisissez ou créez un tag"}
                />
              ) : genreSource === "groupe" ? (
                <SelecteurTags
                  seul
                  tags={choix.groupes.map((g) => ({ cle: g.id, nom: g.nom, couleur: g.couleur, ouvre: g.ouvre, archive: g.archive }))}
                  valeur={field.value ? [field.value] : []}
                  onChange={(ids) => field.onChange(ids.at(-1) ?? "")}
                  invalide={Boolean(errors.sourceId)}
                  placeholder={field.value ? "" : "Choisissez un groupe d’accès"}
                />
              ) : genreSource === "offre" ? (
                <ChoixOffre offres={choix.offres} valeur={field.value ?? ""} onChange={field.onChange} invalide={Boolean(errors.sourceId)} />
              ) : (
                <ChoixFormation
                  formations={choix.formations}
                  modules
                  declencheur={declencheur}
                  valeur={field.value ?? ""}
                  onChange={(dec, id) => {
                    form.setValue("declencheur", dec, { shouldDirty: true });
                    field.onChange(id);
                  }}
                  invalide={Boolean(errors.sourceId)}
                />
              )
            }
          />
          <FieldDescription>
            {AIDE_SOURCE[declencheur] ??
              (genreSource === "formation"
                ? "Quand la dernière leçon comptée est terminée (jalons et modules bonus exclus), une seule fois par membre."
                : genreSource === "module"
                  ? "Quand la dernière leçon comptée est terminée (jalons exclus), une seule fois par membre."
                  : null)}
          </FieldDescription>
          <FieldError match>{errors.sourceId?.message}</FieldError>
        </Field>
      ) : null}

      {declencheur && enJours && bornes ? (
        <ChampNombre
          control={form.control}
          name="delaiJours"
          libelle={
            declencheur === "INACTIF"
              ? "Sans connexion depuis"
              : declencheur === "ACCES_EXPIRE_BIENTOT"
                ? "Avant la fin de l’accès"
                : "Après l’arrivée dans le groupe"
          }
          unite="jours"
          bornes={bornes}
          erreur={errors.delaiJours?.message}
          aide={
            declencheur === "INACTIF"
              ? `De ${bornes.min} à ${bornes.max} jours. Dernière connexion${FINE}: dernière leçon ouverte, sinon la création du compte${FINE}; une fois par absence.`
              : declencheur === "ACCES_EXPIRE_BIENTOT"
                ? `De ${bornes.min} à ${bornes.max} jours. Une fois par accès et par date de fin${FINE}: une fin repoussée relance l’échéance. Un abonnement Stripe en cours et un accès à vie n’ont pas de fin.`
                : `De ${bornes.min} à ${bornes.max} jours. Seulement si le membre est encore dans le groupe à l’échéance.`
          }
        />
      ) : null}

      {declencheur && enHeures ? (
        <ChampNombre
          control={form.control}
          name="delaiHeures"
          libelle="Sans réponse depuis"
          unite="heures"
          bornes={BORNES_DELAI_HEURES}
          erreur={errors.delaiHeures?.message}
          aide={`De ${BORNES_DELAI_HEURES.min} à ${BORNES_DELAI_HEURES.max} heures. Une réponse marquée « équipe » arrête l’attente${FINE}; une fois par question.`}
        />
      ) : null}

      {declencheur === "PROGRESSION_ATTEINTE" && bornesSeuil ? (
        <Controller
          control={form.control}
          name="seuil"
          render={({ field }) => (
            <fieldset className="grid gap-1" aria-describedby={errors.seuil ? "wf-seuil-aide wf-seuil-erreur" : "wf-seuil-aide"}>
              <legend className="texte-meta mb-1 font-semibold">Seuil atteint</legend>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <RadioGroup
                  value={field.value === 25 || field.value === 50 || field.value === 75 ? String(field.value) : "autre"}
                  onValueChange={(v) =>
                    field.onChange(v === "autre" ? (field.value === 25 || field.value === 50 || field.value === 75 ? 90 : field.value) : Number(v))
                  }
                  aria-label="Seuil atteint"
                  className="flex w-auto flex-wrap items-center gap-x-5 gap-y-1"
                >
                  {[25, 50, 75].map((n) => (
                    <Label key={n} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                      <Radio value={String(n)} />
                      {n}
                      {FINE}%
                    </Label>
                  ))}
                  <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                    <Radio value="autre" />
                    Autre
                  </Label>
                </RadioGroup>
                {/* Hors du groupe radio : ses flèches restent celles du nombre */}
                <span className="flex items-center gap-2">
                  <ChampUnite
                    aria-label="Pourcentage"
                    valeur={field.value ?? null}
                    onChange={field.onChange}
                    champ={field.ref}
                    min={bornesSeuil.min}
                    max={bornesSeuil.max}
                    disabled={field.value === 25 || field.value === 50 || field.value === 75}
                    invalide={Boolean(errors.seuil)}
                    className="w-20"
                  />
                  <span className="text-sm">%</span>
                </span>
              </div>
              <FieldDescription id="wf-seuil-aide">
                Pourcentage des leçons comptées terminées, comme le voit le membre. Une fois par membre et par seuil, au moment où il le franchit.
              </FieldDescription>
              {errors.seuil ? (
                <p id="wf-seuil-erreur" className="texte-meta text-error">
                  {errors.seuil.message}
                </p>
              ) : null}
            </fieldset>
          )}
        />
      ) : null}

      {declencheur === "QUIZ_ECHOUE" && bornesSeuil ? (
        <ChampNombre
          control={form.control}
          name="seuil"
          libelle="Après"
          unite="essais ratés"
          bornes={bornesSeuil}
          erreur={errors.seuil?.message}
          aide={`De ${bornesSeuil.min} à ${bornesSeuil.max}. À la tentative ratée qui atteint ce nombre, une fois par membre et par quiz.`}
        />
      ) : null}

      <Controller
        control={form.control}
        name="audienceRestreinte"
        render={({ field }) => (
          <ListeChoix
            legende="Pour qui"
            etiquette="Audience"
            familles={FAMILLE_AUDIENCE}
            valeur={field.value ? "certains" : "tous"}
            onChange={(v) => field.onChange(v === "certains")}
            textes={AUDIENCE}
            separee
          />
        )}
      />

      {restreinte ? (
        <>
          <Field invalid={errors.audienceEtiquettes ? true : undefined} className="gap-1.5">
            <FieldLabel>Qui ont l’un de ces tags</FieldLabel>
            <Controller
              control={form.control}
              name="audienceEtiquettes"
              render={({ field }) => (
                <SelecteurEtiquettes
                  etiquettes={etiquettes}
                  valeur={field.value ?? []}
                  onChange={field.onChange}
                  creer={contexte?.creer}
                  invalide={Boolean(errors.audienceEtiquettes)}
                />
              )}
            />
            <FieldError match>{errors.audienceEtiquettes?.message}</FieldError>
          </Field>
          <Field invalid={errors.audienceGroupes ? true : undefined} className="gap-1.5">
            <FieldLabel>Ou un accès actif à l’un de ces groupes</FieldLabel>
            <Controller
              control={form.control}
              name="audienceGroupes"
              render={({ field }) => (
                <SelecteurTags
                  tags={choix.groupes.map((g) => ({ cle: g.id, nom: g.nom, couleur: g.couleur, ouvre: g.ouvre, archive: g.archive }))}
                  valeur={field.value ?? []}
                  onChange={field.onChange}
                  invalide={Boolean(errors.audienceGroupes)}
                />
              )}
            />
            <FieldError match>{errors.audienceGroupes?.message}</FieldError>
          </Field>
        </>
      ) : null}

      <Field invalid={errors.exclusionEtiquettes ? true : undefined} className="gap-1.5">
        <FieldLabel>
          Sauf ceux qui ont ces tags <span className="font-normal text-ink-3">(facultatif)</span>
        </FieldLabel>
        <Controller
          control={form.control}
          name="exclusionEtiquettes"
          render={({ field }) => (
            <SelecteurEtiquettes
              etiquettes={etiquettes}
              valeur={field.value ?? []}
              onChange={field.onChange}
              invalide={Boolean(errors.exclusionEtiquettes)}
              placeholder="Rechercher un tag"
            />
          )}
        />
        <FieldDescription>Un membre qui porte l’un de ces tags au déclenchement ne passe jamais, quelle que soit l’audience.</FieldDescription>
        <FieldError match>{errors.exclusionEtiquettes?.message}</FieldError>
      </Field>

      {/* Objectif de l'automatisation : son propre panneau (son propre enregistrement), ouvert d'ici ou de sa pastille */}
      <div className="grid gap-2 border-t border-line pt-4">
        <p className="texte-meta font-semibold">
          Objectif <span className="font-normal text-ink-3">(facultatif)</span>
        </p>
        <div className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 py-2.5 text-sm">
          <span className="flex min-w-0 items-start gap-2">
            <Flag className="mt-[0.2em] size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            <span className="grid min-w-0 gap-0.5">
              <span className="font-medium">{objectif ? objectif.resume : "Aucun objectif"}</span>
              <span className={cn("texte-meta truncate", objectif?.problemes.length ? "text-warn-text" : "text-ink-3")}>
                {objectif ? (objectif.problemes.length ? "À compléter." : "Atteint, le parcours se termine.") : "Une condition qui finit le parcours."}
              </span>
            </span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={ouvrirObjectif}>
            {objectif ? "Modifier" : "Ajouter"}
          </Button>
        </div>
      </div>
    </CadrePanneau>
  );
}

// Aide sous la source des nouveaux déclencheurs
const AIDE_SOURCE: Partial<Record<Declencheur, string>> = {
  ACCES_EXPIRE_BIENTOT: "Vide : tout accès daté qui arrive à sa fin.",
  LIVRABLE_DEPOSE: "Une leçon atelier, ou toutes celles d’une formation ; vide : toutes. Une fois par dépôt.",
  LIVRABLE_CORRIGE: "Une leçon atelier, ou toutes celles d’une formation ; vide : toutes. À la première correction, pas à une retouche.",
  PROGRESSION_ATTEINTE: "Une fois par membre et par seuil.",
  PAIEMENT_ECHOUE: "Un groupe des accès payés, ou l’offre achetée ; vide : tous. Une fois par facture.",
  LIVE_PRESENT: "Un live précis, ou tous les lives d’un groupe ; vide : tous. Une fois par live.",
  LIVE_ABSENT: "Un live précis, ou tous les lives d’un groupe ; vide : tous. Absence notée en décochant la présence.",
  QUESTION_POSEE: "Le premier message d’un fil, pas une réponse ; vide : toutes les formations.",
  QUESTION_SANS_REPONSE: "Vide : toutes les formations.",
  QUIZ_ECHOUE: "Une leçon quiz, ou tous les quiz d’une formation ; vide : tous.",
};

// Un nombre de jours, d'heures ou d'essais, avec son unité et son aide
function ChampNombre<T extends FieldValues>({
  control,
  name,
  libelle,
  unite,
  bornes,
  erreur,
  aide,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  libelle: string;
  unite: string;
  bornes: { min: number; max: number };
  erreur?: string;
  aide: string;
}) {
  return (
    <Field invalid={erreur ? true : undefined} className="gap-1.5">
      <FieldLabel>{libelle}</FieldLabel>
      <div className="flex items-center gap-2.5">
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <ChampUnite
              valeur={typeof field.value === "number" ? field.value : null}
              onChange={field.onChange}
              champ={field.ref}
              min={bornes.min}
              max={bornes.max}
              invalide={Boolean(erreur)}
              className="w-24"
            />
          )}
        />
        <span className="text-sm">{unite}</span>
      </div>
      <FieldDescription>{aide}</FieldDescription>
      <FieldError match>{erreur}</FieldError>
    </Field>
  );
}

// Le nombre seul (jours, heures, pourcentage), sans boutons : `vide` est la valeur d'un champ vidé (null, ou une valeur
// que le schéma refuse, pour que l'erreur s'affiche).
function ChampUnite({
  valeur,
  onChange,
  champ,
  min,
  max,
  vide = null,
  disabled,
  invalide,
  className,
  "aria-label": nom,
}: {
  valeur: number | null;
  onChange: (valeur: number | null) => void;
  champ: React.Ref<HTMLInputElement>;
  min: number;
  max: number;
  vide?: number | null;
  disabled?: boolean;
  invalide?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <NumberInput
      value={valeur !== null && Number.isFinite(valeur) ? valeur : null}
      onValueChange={(v) => onChange(v ?? vide)}
      min={min}
      max={max}
      disabled={disabled}
    >
      <NumberInputGroup className={cn(className)}>
        <NumberInputControl ref={champ} aria-label={nom} aria-invalid={invalide || undefined} className="donnee" />
      </NumberInputGroup>
    </NumberInput>
  );
}

// ---------- Suppression d'une étape ----------

function SupprimerEtape({ workflow, etape, fermer }: { workflow: WorkflowEditeur; etape: EtapeEditeur; fermer: () => void }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Une condition emporte ses deux branches : les étapes qui descendent d'elle
  const descendants = new Set<string>();
  for (let ajoute = true; ajoute;) {
    ajoute = false;
    for (const e of workflow.etapes) {
      if (e.parentId && (e.parentId === etape.id || descendants.has(e.parentId)) && !descendants.has(e.id)) {
        descendants.add(e.id);
        ajoute = true;
      }
    }
  }
  const n = descendants.size;
  function supprimer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await supprimerEtapeAction({ id: etape.id, automatisationId: workflow.id });
        if (!r.ok) return void setErreur(r.erreur);
        setOuvert(false);
        fermer();
        const fait = r.donnees.supprimees > 1 ? `${r.donnees.supprimees} étapes supprimées` : "Étape supprimée";
        // Plus aucune action : le serveur a désactivé le workflow (il consommerait ses déclenchements sans rien faire)
        if (r.donnees.desactive)
          toast.warning(`${fait}${FINE}: l’automatisation n’a plus d’action, elle est désactivée. Ajoutez une action pour la réactiver.`);
        else toast.success(`${fait}.`);
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }
  return (
    <>
      <Button type="button" variant="ghost" className="text-error hover:text-error" onClick={() => setOuvert(true)}>
        <Trash2 strokeWidth={1.75} aria-hidden="true" />
        Supprimer l’étape
      </Button>
      <AlertDialog
        open={ouvert}
        onOpenChange={(o, details) => {
          if (enCours) return details.cancel();
          setOuvert(o);
          setErreur(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {etape.type === "CONDITION" ? "Supprimer la condition et ses branches" : "Supprimer cette étape"}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {etape.type === "CONDITION"
                ? n
                  ? `Ses branches ${guillemets("Oui")} et ${guillemets("Non")} partent avec elle${FINE}: ${nombre(n, "étape", "étapes")} en plus.`
                  : "Ses branches sont vides."
                : `${guillemets(etape.resume)} disparaît de l’automatisation.`}{" "}
              Un membre qui attendait à cette étape s’arrête là. Ce qui a déjà été fait reste en place.
            </AlertDialogDescription>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={supprimer}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ---------- Action ----------

// Champs propres à chaque action (les autres sont masqués), et leur valeur vide
type ChampPropre = "dureeJours" | "envoyerEmail" | "emailObjet" | "emailMessage" | "alerteMessage" | "webhookUrl" | "sortie" | "jours" | "note";
const CHAMPS_DE_L_ACTION: Record<ActionAuto, ChampPropre[]> = {
  DONNER_GROUPES: ["dureeJours", "envoyerEmail"],
  RETIRER_GROUPES: [],
  AJOUTER_TAGS: [],
  RETIRER_TAGS: [],
  ENVOYER_EMAIL: ["emailObjet", "emailMessage"],
  ALERTER: ["alerteMessage"],
  APPELER_URL: ["webhookUrl"],
  SORTIR_AUTOMATISATIONS: ["sortie"],
  PROLONGER_ACCES: ["jours"],
  NOTE_FICHE: ["note"],
  INSCRIRE_RAPPEL_LIVE: [],
  OUVRIR_MODULE: [],
};
const VALEURS_VIDES = {
  dureeJours: null,
  envoyerEmail: true,
  emailObjet: "",
  emailMessage: "",
  alerteMessage: "",
  webhookUrl: "",
  sortie: null,
  jours: null,
  note: "",
} as const;
// Valeur de départ d'un champ propre quand on choisit l'action
const VALEURS_DE_DEPART: Partial<Record<ActionAuto, Partial<Record<ChampPropre, unknown>>>> = {
  SORTIR_AUTOMATISATIONS: { sortie: "TOUTES" },
  PROLONGER_ACCES: { jours: 30 },
};

function FormulaireAction({ workflow, etape, choix, fermer, onSecret }: Commun & { etape: EtapeEditeur }) {
  const { lab: fonctionLab } = useMarque();
  const router = useRouter();
  const contexte = useEtiquettes();
  const etiquettes = contexte?.etiquettes ?? choix.etiquettes.map((e) => ({ ...e, emailAuAjout: false, agitAuRetrait: false }));
  const genreAvant = etape.action ? CIBLES_DE_L_ACTION[etape.action] : "aucune";
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeAction, unknown, SortieAction>({
    resolver: zodResolver(schemaAction),
    defaultValues: {
      id: etape.id,
      type: "ACTION",
      action: etape.action ?? undefined,
      cibles:
        genreAvant === "groupe"
          ? etape.groupes.map((g) => g.id)
          : genreAvant === "etiquette"
            ? etape.etiquettes.map((e) => e.id)
            : genreAvant === "automatisation"
              ? etape.automatisations.map((a) => a.id)
              : genreAvant === "module" && etape.module
                ? [etape.module.id]
                : [],
      dureeJours: etape.config.dureeJours ?? null,
      envoyerEmail: etape.config.envoyerEmail ?? true,
      emailObjet: etape.config.emailObjet ?? "",
      emailMessage: etape.config.emailMessage ?? "",
      alerteMessage: etape.config.alerteMessage ?? "",
      webhookUrl: etape.config.webhookUrl ?? "",
      sortie: etape.config.sortie ?? null,
      jours: etape.config.jours ?? null,
      note: etape.config.note ?? "",
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [action, envoyerEmail, emailObjet, emailMessage, webhookUrl, sortie] = useWatch({
    control: form.control,
    name: ["action", "envoyerEmail", "emailObjet", "emailMessage", "webhookUrl", "sortie"],
  });
  const genreCibles = action ? CIBLES_DE_L_ACTION[action] : "aucune";
  const declencheur = workflow.declencheur.declencheur;
  // Le Lab n'est ni donné, ni retiré, ni prolongé ; ses lives peuvent avoir un rappel
  const groupesCibles = action === "INSCRIRE_RAPPEL_LIVE" ? choix.groupes : choix.groupes.filter((g) => !g.lab);
  const [choixOuvert, setChoixOuvert] = useState(!etape.action);

  // Changer d'action remet à zéro les champs des autres actions : une valeur invalide restée dans un champ masqué (adresse en
  // http, durée vidée) bloquerait l'enregistrement sans rien montrer.
  function choisirAction(a: ActionAuto) {
    if (CIBLES_DE_L_ACTION[a] !== genreCibles) form.setValue("cibles", [], { shouldDirty: true });
    for (const [champ, vide] of Object.entries(VALEURS_VIDES) as [ChampPropre, (typeof VALEURS_VIDES)[ChampPropre]][]) {
      if (!CHAMPS_DE_L_ACTION[a].includes(champ)) form.setValue(champ, vide as never, { shouldDirty: true });
    }
    for (const [champ, depart] of Object.entries(VALEURS_DE_DEPART[a] ?? {}) as [ChampPropre, unknown][]) {
      if (form.getValues(champ) === null || form.getValues(champ) === undefined) form.setValue(champ, depart as never, { shouldDirty: true });
    }
    form.setValue("action", a, { shouldDirty: true });
    form.clearErrors();
    setErreur(null);
  }
  const visibles = ["action", ...(genreCibles !== "aucune" ? ["cibles"] : []), ...(action ? CHAMPS_DE_L_ACTION[action] : [])];
  const autres = choix.automatisations.filter((a) => a.id !== workflow.id);

  async function envoyer(v: SortieAction) {
    setErreur(null);
    try {
      const r = await modifierEtapeAction({ automatisationId: workflow.id, ...v });
      if (!r.ok) return rendreErreur(form, visibles, r, setErreur);
      toast.success("Étape enregistrée.");
      if (r.donnees.secret) onSecret(r.donnees.secret);
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }

  return (
    <CadrePanneau
      type="ACTION"
      action={etape.action}
      titre={action ? ACTION_CHOIX[action].titre : "Action"}
      problemes={etape.problemes}
      fermer={fermer}
      onSubmit={form.handleSubmit(envoyer, (e) => signalerMasquees(e, visibles, setErreur))}
      enCours={isSubmitting}
      modifie={isDirty}
      erreur={erreur}
      supprimer={<SupprimerEtape workflow={workflow} etape={etape} fermer={fermer} />}
    >
      <ChoixReplie legende="Faire" choisi={action ? ACTION_CHOIX[action].titre : null} ouvert={choixOuvert} ouvrir={() => setChoixOuvert(true)}>
        <ListeChoix
          legende="Faire"
          etiquette="Action"
          familles={FAMILLES_ACTION}
          valeur={action ?? ""}
          onChange={choisirAction}
          textes={ACTION_CHOIX}
          erreur={errors.action?.message}
        />
      </ChoixReplie>

      {action === "SORTIR_AUTOMATISATIONS" ? (
        <Controller
          control={form.control}
          name="sortie"
          render={({ field }) => (
            <fieldset className="grid gap-1 border-t border-line pt-4">
              <legend className="texte-meta mb-1 font-semibold float-left">Sortir le membre de</legend>
              <RadioGroup
                value={field.value ?? null}
                onValueChange={(v) => v && field.onChange(v)}
                aria-label="Sortir le membre de"
                className="clear-left gap-0.5"
              >
                <Label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
                  <Radio value="TOUTES" />
                  Toutes les autres automatisations
                </Label>
                <Label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
                  <Radio value="CHOISIES" />
                  Les automatisations choisies
                </Label>
              </RadioGroup>
            </fieldset>
          )}
        />
      ) : null}

      {action === "SORTIR_AUTOMATISATIONS" && sortie === "CHOISIES" ? (
        <Field invalid={errors.cibles ? true : undefined} className="gap-1.5">
          <FieldLabel id="wf-sorties-titre">Automatisations</FieldLabel>
          <Controller
            control={form.control}
            name="cibles"
            render={({ field }) => (
              <ChoixAutomatisations titre="wf-sorties-titre" automatisations={autres} valeur={field.value ?? []} onChange={field.onChange} />
            )}
          />
          <FieldDescription>
            Celles où le membre est en cours ou en attente s’arrêtent là, en pause comprises (statut « Arrêtée »). Ce qu’elles ont déjà fait reste en place.
          </FieldDescription>
          <FieldError match>{errors.cibles?.message}</FieldError>
        </Field>
      ) : null}

      {genreCibles === "module" ? (
        <Field invalid={errors.cibles ? true : undefined} className="gap-1.5 border-t border-line pt-4">
          <FieldLabel>Module</FieldLabel>
          <Controller
            control={form.control}
            name="cibles"
            render={({ field }) => (
              <ChoixModule
                formations={choix.formations}
                valeur={field.value?.[0] ?? ""}
                onChange={(id) => field.onChange(id ? [id] : [])}
                invalide={Boolean(errors.cibles)}
              />
            )}
          />
          <FieldDescription>
            Seuls les modules à ouverture différée sont proposés. Pour ce membre seulement, le module s’ouvre tout de suite et ne se referme plus{FINE}; le
            programme ne dit plus {guillemets("S’ouvre le …")} pour lui.
          </FieldDescription>
          <FieldError match>{errors.cibles?.message}</FieldError>
        </Field>
      ) : null}

      {genreCibles === "groupe" || genreCibles === "etiquette" ? (
        <Field invalid={errors.cibles ? true : undefined} className="gap-1.5 border-t border-line pt-4">
          <FieldLabel>
            {genreCibles === "groupe" ? "Groupes d’accès" : "Tags"}
            {action === "INSCRIRE_RAPPEL_LIVE" ? <span className="font-normal text-ink-3"> (facultatif)</span> : null}
          </FieldLabel>
          <Controller
            control={form.control}
            name="cibles"
            render={({ field }) =>
              genreCibles === "groupe" ? (
                <SelecteurTags
                  tags={groupesCibles.map((g) => ({ cle: g.id, nom: g.nom, couleur: g.couleur, ouvre: g.ouvre, archive: g.archive }))}
                  valeur={field.value ?? []}
                  onChange={field.onChange}
                  invalide={Boolean(errors.cibles)}
                />
              ) : (
                <SelecteurEtiquettes
                  etiquettes={etiquettes}
                  valeur={field.value ?? []}
                  onChange={field.onChange}
                  creer={contexte?.creer}
                  invalide={Boolean(errors.cibles)}
                />
              )
            }
          />
          <FieldDescription>
            {action === "RETIRER_GROUPES"
              ? declencheur === "TAG_RETIRE"
                ? "Seuls les accès que le tag du déclencheur a donnés sont retirés, la progression est gardée."
                : "Seuls les accès donnés par une automatisation sont retirés (jamais un achat, un import ou un don à la main), la progression est gardée."
              : action === "INSCRIRE_RAPPEL_LIVE"
                ? "Le prochain live de ces groupes auquel le membre a accès ; vide : de tous ses groupes. Pas de live à venir : rien, et la fiche le dit."
                : action === "PROLONGER_ACCES"
                  ? `L’accès actif du membre à chaque groupe. Un accès à vie ou payé par un abonnement Stripe reste tel quel (Stripe fixe sa fin)${FINE}; sans accès actif, rien.${fonctionLab ? " Le Lab n’y figure pas." : ""}`
                  : genreCibles === "groupe"
                    ? fonctionLab
                      ? `Le Lab n’y figure pas${FINE}: son abonnement Stripe décide seul de son accès.`
                      : "Les accès donnés ici suivent les règles de leur groupe."
                    : "Un tag posé ou retiré ici lance à son tour ses propres automatisations (3 niveaux au plus)."}
          </FieldDescription>
          <FieldError match>{errors.cibles?.message}</FieldError>
        </Field>
      ) : null}

      {action === "DONNER_GROUPES" ? (
        <>
          <fieldset className="grid gap-1" aria-describedby={errors.dureeJours ? "wf-duree-erreur" : undefined}>
            <legend className="texte-meta mb-1 font-semibold">Durée des accès</legend>
            <Controller
              control={form.control}
              name="dureeJours"
              render={({ field }) => (
                // Le nombre de jours est hors du groupe radio (ses flèches restent celles du nombre) : le groupe s'efface
                // (`contents`) pour que la grille pose le nombre à côté de « Pendant ».
                <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-0.5">
                  <RadioGroup
                    value={field.value === null || field.value === undefined ? "vie" : "jours"}
                    onValueChange={(v) => field.onChange(v === "vie" ? null : (field.value ?? 30))}
                    className="contents"
                  >
                    <Label className="col-span-3 flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
                      <Radio value="vie" />
                      {declencheur === "TAG_AJOUTE" ? "À vie, tant que le tag reste posé" : "À vie"}
                    </Label>
                    <Label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
                      <Radio value="jours" />
                      Pendant
                    </Label>
                  </RadioGroup>
                  <ChampUnite
                    aria-label="Nombre de jours"
                    valeur={field.value ?? null}
                    onChange={field.onChange}
                    champ={field.ref}
                    min={1}
                    max={DUREE_MAX_JOURS}
                    vide={0}
                    disabled={field.value === null || field.value === undefined}
                    invalide={Boolean(errors.dureeJours)}
                    className="w-24"
                  />
                  <span className="text-sm">jours</span>
                </div>
              )}
            />
            {errors.dureeJours ? (
              <p id="wf-duree-erreur" className="texte-meta text-error">
                {errors.dureeJours.message}
              </p>
            ) : null}
          </fieldset>
          <Controller
            control={form.control}
            name="envoyerEmail"
            render={({ field }) => (
              <div className="flex min-h-12 items-center justify-between gap-4 border-y border-line py-2.5 text-sm">
                <span id="wf-email">Envoyer l’e‑mail d’accès (un seul, même pour plusieurs groupes)</span>
                <Switch checked={field.value ?? true} onCheckedChange={field.onChange} aria-labelledby="wf-email" />
              </div>
            )}
          />
          {envoyerEmail ? <AvertissementQuota /> : null}
        </>
      ) : null}

      {action === "ENVOYER_EMAIL" ? <ChampsEmail form={form} objet={emailObjet ?? ""} message={emailMessage ?? ""} /> : null}

      {action === "ALERTER" ? (
        <Field invalid={errors.alerteMessage ? true : undefined} className="gap-1.5 border-t border-line pt-4">
          <FieldLabel>
            Message <span className="font-normal text-ink-3">(facultatif)</span>
          </FieldLabel>
          <Textarea rows={3} maxLength={ALERTE_MAX} placeholder="Appeler ce membre pour lui proposer le bootcamp." {...form.register("alerteMessage")} />
          <FieldDescription>
            Un e‑mail à l’adresse de contact des réglages, avec le membre (nom, adresse, lien vers sa fiche). Regroupé{FINE}: au plus un par minute pour cette
            étape, compté dans les e‑mails du jour.
          </FieldDescription>
          <FieldError match>{errors.alerteMessage?.message}</FieldError>
        </Field>
      ) : null}

      {action === "APPELER_URL" ? <ChampsWebhook form={form} workflowId={workflow.id} etape={etape} url={webhookUrl ?? ""} onSecret={onSecret} /> : null}

      {action === "PROLONGER_ACCES" ? (
        <ChampNombre
          control={form.control}
          name="jours"
          libelle="Ajouter"
          unite="jours à la fin de l’accès"
          bornes={BORNES_JOURS}
          erreur={errors.jours?.message}
          aide={`De ${BORNES_JOURS.min} à ${BORNES_JOURS.max} jours, ajoutés à la date de fin actuelle. Une échéance ${guillemets("Un accès expire bientôt")} repart pour la nouvelle date.`}
        />
      ) : null}

      {action === "NOTE_FICHE" ? (
        <Field invalid={errors.note ? true : undefined} className="gap-1.5 border-t border-line pt-4">
          <FieldLabel>Note</FieldLabel>
          <Textarea rows={4} maxLength={NOTE_MAX} {...form.register("note")} />
          <FieldDescription>
            Note interne écrite sur la fiche du membre (section {guillemets("Notes")}), visible de l’équipe seulement. {"{{prenom}}"} devient son prénom.
          </FieldDescription>
          <FieldExemple>{"{{prenom}}"} a raté le quiz trois fois, à appeler.</FieldExemple>
          <FieldError match>{errors.note?.message}</FieldError>
        </Field>
      ) : null}
    </CadrePanneau>
  );
}

type FormulaireAction = UseFormReturn<EntreeAction, unknown, SortieAction>;

// « Envoyer un e-mail au membre » : objet, message en Markdown, aperçu rendu par le serveur (gabarit réel des e-mails).
function ChampsEmail({ form, objet, message }: { form: FormulaireAction; objet: string; message: string }) {
  const { errors } = form.formState;
  const [apercu, setApercu] = useState<{ sujet: string; html: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  function montrer() {
    demarrer(async () => {
      try {
        const r = await apercuEmailAction({ objet, message });
        if (!r.ok) return void toast.error(r.erreur);
        setApercu(r.donnees);
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }
  return (
    <>
      <Field invalid={errors.emailObjet ? true : undefined} className="gap-1.5 border-t border-line pt-4">
        <FieldLabel>Objet</FieldLabel>
        <Input autoComplete="off" maxLength={OBJET_MAX} placeholder="Bienvenue dans le bootcamp, {{prenom}}" {...form.register("emailObjet")} />
        <FieldError match>{errors.emailObjet?.message}</FieldError>
      </Field>
      <Field invalid={errors.emailMessage ? true : undefined} className="gap-1.5">
        <FieldLabel>Message</FieldLabel>
        <Textarea
          rows={8}
          maxLength={MESSAGE_MAX}
          placeholder={"Bonjour {{prenom}},\n\nVotre accès au bootcamp est ouvert. **Premier live jeudi à 18 h.**"}
          {...form.register("emailMessage")}
        />
        <FieldDescription>
          Markdown{FINE}: **gras**, *italique*, [lien](https://…), listes à puces. {"{{prenom}}"} devient le prénom du membre. Le lien pour ne plus recevoir ces
          e‑mails est ajouté.
        </FieldDescription>
        <FieldError match>{errors.emailMessage?.message}</FieldError>
      </Field>
      <div className="grid gap-2">
        <Button type="button" variant="outline" className="justify-self-start" chargement={enCours} onClick={montrer}>
          <Eye strokeWidth={1.75} aria-hidden="true" />
          {apercu ? "Mettre l’aperçu à jour" : "Aperçu de l’e‑mail"}
        </Button>
        {apercu ? (
          <div className="grid gap-1.5 overflow-hidden rounded-lg border border-line">
            <p className="texte-meta border-b border-line bg-surface-2 px-3 py-2 dark:bg-hover">
              <span className="text-ink-3">Objet{FINE}: </span>
              <span className="font-medium text-ink">{apercu.sujet}</span>
            </p>
            {/* Rendu réel de l'e-mail (prénom d'exemple « Camille »), isolé de la page */}
            <iframe title="Aperçu de l’e‑mail" sandbox="" srcDoc={apercu.html} className="h-[420px] w-full bg-white" />
          </div>
        ) : null}
      </div>
      <AvertissementQuota
        message={`Compté dans les 60 e‑mails facultatifs du jour (Resend en envoie 100, liens de connexion compris)${FINE}: au-delà, il attend minuit (heure UTC) et la fiche du membre le dit. Jamais envoyé lors d’une opération en masse de plus de 20 élèves, d’un ${guillemets("Donner un accès")} ou d’un appel de l’API sans e‑mail, ni à un membre qui a coupé ces e‑mails.`}
      />
    </>
  );
}

// « Appeler une URL » : adresse https, secret de signature (créé à l'enregistrement, montré une fois), essai et dernière
// réponse pour une étape enregistrée.
function ChampsWebhook({
  form,
  workflowId,
  etape,
  url,
  onSecret,
}: {
  form: FormulaireAction;
  workflowId: string;
  etape: EtapeEditeur;
  url: string;
  onSecret: (s: string) => void;
}) {
  const router = useRouter();
  const { prefixeEntetes } = useMarque();
  const { errors } = form.formState;
  const [enCours, demarrer] = useTransition();
  const [essaiRecu, setEssaiRecu] = useState<Reponse>(etape.webhookEssai);
  const enregistree = etape.action === "APPELER_URL" && etape.webhookSecretDefini;
  const modifiee = enregistree && url.trim() !== (etape.config.webhookUrl ?? "");

  function essayer() {
    demarrer(async () => {
      try {
        const r = await essayerWebhookAction({ id: etape.id, automatisationId: workflowId });
        if (!r.ok) return void toast.error(r.erreur);
        setEssaiRecu({ code: r.donnees.code, dureeMs: r.donnees.dureeMs, le: new Date(), erreur: r.donnees.erreur });
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }
  function nouveauSecret() {
    demarrer(async () => {
      try {
        const r = await regenererSecretAction({ id: etape.id, automatisationId: workflowId });
        if (!r.ok) return void toast.error(r.erreur);
        onSecret(r.donnees.secret);
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <Field invalid={errors.webhookUrl ? true : undefined} className="gap-1.5 border-t border-line pt-4">
        <FieldLabel>Adresse à appeler</FieldLabel>
        <Input
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Collez l’adresse du webhook"
          className="donnee"
          {...form.register("webhookUrl")}
        />
        <FieldDescription>
          POST en JSON (evenement, automatisation, etape, membre, source, donnees, date), signé dans l’en-tête {prefixeEntetes}-Signature (t=…,v1=…, HMAC-SHA256
          de {guillemets("t.corps")} avec le secret). Https seulement, jamais une adresse locale ou privée{FINE}; 5{INSECABLE}s au plus. Sans réponse, ou
          réponse 429 ou 5xx{FINE}: nouvel essai après 5{INSECABLE}min, 30{INSECABLE}min, 2{INSECABLE}h puis 12{INSECABLE}h (5 essais, 24{INSECABLE}h au plus)
          {FINE}; une autre réponse 4xx arrête l’exécution.
        </FieldDescription>
        <FieldError match>{errors.webhookUrl?.message}</FieldError>
      </Field>
      <div className="grid gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-3">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <KeyRound className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          {enregistree
            ? "Secret de signature défini (montré une seule fois)."
            : "Le secret de signature sera créé à l’enregistrement et montré une seule fois."}
        </p>
        {enregistree ? (
          <>
            <DerniereReponse derniere={etape.webhookDerniere} />
            <DerniereReponse derniere={essaiRecu} essai />
            {modifiee ? <p className="texte-meta text-ink-3">Enregistrez d’abord{FINE}: l’essai appelle l’adresse enregistrée.</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" chargement={enCours} disabled={modifiee} onClick={essayer}>
                <Send strokeWidth={1.75} aria-hidden="true" />
                Envoyer un essai
              </Button>
              <Button type="button" variant="ghost" disabled={enCours} onClick={nouveauSecret}>
                <KeyRound strokeWidth={1.75} aria-hidden="true" />
                Nouveau secret
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

// ---------- Attendre ----------

const VISIBLES_ATTENTE = ["quantite", "unite"];

function FormulaireAttente({ workflow, etape, fermer }: Commun & { etape: EtapeEditeur }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeAttente, unknown, SortieAttente>({
    resolver: zodResolver(schemaAttente),
    defaultValues: { id: etape.id, type: "ATTENTE", quantite: etape.config.quantite ?? 1, unite: etape.config.unite ?? "JOURS" },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const unite = useWatch({ control: form.control, name: "unite" });
  const bornes = BORNES_ATTENTE[unite ?? "JOURS"];

  async function envoyer(v: SortieAttente) {
    setErreur(null);
    try {
      const r = await modifierEtapeAction({ automatisationId: workflow.id, ...v });
      if (!r.ok) return rendreErreur(form, VISIBLES_ATTENTE, r, setErreur);
      toast.success("Attente enregistrée.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }

  return (
    <CadrePanneau
      type="ATTENTE"
      titre={LIBELLE_TYPE_ETAPE.ATTENTE}
      problemes={etape.problemes}
      fermer={fermer}
      onSubmit={form.handleSubmit(envoyer, (e) => signalerMasquees(e, VISIBLES_ATTENTE, setErreur))}
      enCours={isSubmitting}
      modifie={isDirty}
      erreur={erreur}
      supprimer={<SupprimerEtape workflow={workflow} etape={etape} fermer={fermer} />}
    >
      <Field invalid={errors.quantite ? true : undefined} className="gap-1.5">
        <FieldLabel>Attendre</FieldLabel>
        <div className="flex flex-wrap items-center gap-3">
          <Controller
            control={form.control}
            name="quantite"
            render={({ field }) => (
              <ChampUnite
                valeur={field.value ?? null}
                onChange={field.onChange}
                champ={field.ref}
                min={bornes.min}
                max={bornes.max}
                vide={Number.NaN}
                invalide={Boolean(errors.quantite)}
                className="w-24"
              />
            )}
          />
          <Controller
            control={form.control}
            name="unite"
            render={({ field }) => (
              <RadioGroup value={field.value ?? null} onValueChange={(v) => v && field.onChange(v)} aria-label="Unité" className="flex w-auto gap-4">
                <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                  <Radio value="HEURES" />
                  heures
                </Label>
                <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                  <Radio value="JOURS" />
                  jours
                </Label>
              </RadioGroup>
            )}
          />
        </div>
        <FieldDescription>
          De {bornes.min} à {bornes.max} {unite === "HEURES" ? "heures" : "jours"}. Le membre reprend ensuite à l’étape suivante, même après un redémarrage du
          serveur.
        </FieldDescription>
        <FieldError match>{errors.quantite?.message}</FieldError>
      </Field>
    </CadrePanneau>
  );
}

// ---------- Condition et objectif ----------

type FormulaireCondition = UseFormReturn<EntreeCondition, unknown, SortieCondition>;
const RADIO_CONNEXION = [
  { valeur: "RECENTE:oui", libelle: "s’est connecté ces derniers jours" },
  { valeur: "RECENTE:non", libelle: "ne s’est pas connecté ces derniers jours" },
  { valeur: "JAMAIS:oui", libelle: "ne s’est jamais connecté" },
  { valeur: "JAMAIS:non", libelle: "s’est déjà connecté" },
] as const;

// Les réglages d'une condition, partagés par l'étape « si / sinon » et l'objectif : la condition (familles repliées), son
// sens, sa cible (tag, groupe, formation, offre, leçon atelier, live) et ses réglages propres (pourcentage, déposé ou
// corrigé, connexion récente ou jamais).
function ChampsCondition({
  form,
  choix,
  legende,
  etape,
}: {
  form: FormulaireCondition;
  choix: ChoixAutomatisations;
  legende: string;
  etape: EtapeEditeur | null;
}) {
  const contexte = useEtiquettes();
  const etiquettes = contexte?.etiquettes ?? choix.etiquettes.map((e) => ({ ...e, emailAuAjout: false, agitAuRetrait: false }));
  const { errors } = form.formState;
  const [condition, negation, connexion, cibleGenre] = useWatch({ control: form.control, name: ["condition", "negation", "connexion", "cibleGenre"] });
  const genre = condition ? CIBLE_DE_LA_CONDITION[condition] : null;
  const [choixOuvert, setChoixOuvert] = useState(!etape?.condition);
  const libelles = condition ? LIBELLE_CONDITION[condition] : null;

  function choisirCondition(c: ConditionAuto) {
    if (CIBLE_DE_LA_CONDITION[c] !== genre) {
      form.setValue("cibleId", "", { shouldDirty: true });
      form.setValue("cibleGenre", null, { shouldDirty: true });
    }
    form.setValue("seuil", c === "PROGRESSION_MIN" ? (form.getValues("seuil") ?? 50) : null, { shouldDirty: true });
    form.setValue("livrable", c === "LIVRABLE" ? (form.getValues("livrable") ?? "DEPOSE") : null, { shouldDirty: true });
    form.setValue("connexion", c === "CONNEXION" ? (form.getValues("connexion") ?? "RECENTE") : null, { shouldDirty: true });
    form.setValue("jours", c === "CONNEXION" ? (form.getValues("jours") ?? 30) : null, { shouldDirty: true });
    form.setValue("condition", c, { shouldDirty: true });
    form.clearErrors();
  }

  return (
    <>
      <ChoixReplie legende={legende} choisi={condition ? CONDITION_CHOIX[condition].titre : null} ouvert={choixOuvert} ouvrir={() => setChoixOuvert(true)}>
        <ListeChoix
          legende={legende}
          etiquette="Condition"
          familles={FAMILLES_CONDITION}
          valeur={condition ?? ""}
          onChange={choisirCondition}
          textes={CONDITION_CHOIX}
          erreur={errors.condition?.message}
        />
      </ChoixReplie>

      {condition === "CONNEXION" ? (
        <>
          <RadioGroup
            value={`${connexion ?? "RECENTE"}:${negation ? "non" : "oui"}`}
            onValueChange={(v) => {
              if (!v) return;
              const [c, sens] = v.split(":");
              form.setValue("connexion", c === "JAMAIS" ? "JAMAIS" : "RECENTE", { shouldDirty: true });
              form.setValue("negation", sens === "non", { shouldDirty: true });
            }}
            aria-label="Le membre"
            className="grid gap-0.5 border-t border-line pt-4"
          >
            {RADIO_CONNEXION.map((o) => (
              <Label key={o.valeur} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
                <Radio value={o.valeur} />
                {o.libelle}
              </Label>
            ))}
          </RadioGroup>
          {connexion !== "JAMAIS" ? (
            <ChampNombre
              control={form.control}
              name="jours"
              libelle="Ces derniers"
              unite="jours"
              bornes={BORNES_JOURS}
              erreur={errors.jours?.message}
              aide={`De ${BORNES_JOURS.min} à ${BORNES_JOURS.max} jours. Connecté${FINE}: une leçon ouverte ou une session utilisée dans la période. Jamais connecté${FINE}: n’a jamais suivi son lien de connexion.`}
            />
          ) : null}
        </>
      ) : condition && libelles ? (
        <Controller
          control={form.control}
          name="negation"
          render={({ field }) => (
            <RadioGroup
              value={field.value ? "non" : "oui"}
              onValueChange={(v) => field.onChange(v === "non")}
              aria-label="Sens de la condition"
              className="flex flex-wrap gap-x-5 border-t border-line pt-4"
            >
              <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                <Radio value="oui" />
                {libelles.oui}
              </Label>
              <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                <Radio value="non" />
                {libelles.non}
              </Label>
            </RadioGroup>
          )}
        />
      ) : null}

      {condition === "LIVRABLE" ? (
        <Controller
          control={form.control}
          name="livrable"
          render={({ field }) => (
            <RadioGroup
              value={field.value ?? null}
              onValueChange={(v) => v && field.onChange(v)}
              aria-label="État du livrable"
              className="flex flex-wrap gap-x-5"
            >
              <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                <Radio value="DEPOSE" />
                déposé (corrigé ou non)
              </Label>
              <Label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-normal">
                <Radio value="CORRIGE" />
                déjà corrigé par l’équipe
              </Label>
            </RadioGroup>
          )}
        />
      ) : null}

      {condition && genre && genre !== "aucune" ? (
        <Field invalid={errors.cibleId ? true : undefined} className="gap-1.5">
          <FieldLabel>
            {
              { etiquette: "Tag", groupe: "Groupe d’accès", formation: "Formation", offre: "Offre", livrable: "Leçon atelier ou formation", live: "Live" }[
                genre
              ]
            }
            {CONDITIONS_CIBLE_FACULTATIVE.includes(condition) ? <span className="font-normal text-ink-3"> (facultatif)</span> : null}
          </FieldLabel>
          <Controller
            control={form.control}
            name="cibleId"
            render={({ field }) =>
              genre === "etiquette" ? (
                <SelecteurEtiquettes
                  seul
                  etiquettes={etiquettes}
                  valeur={field.value ? [field.value] : []}
                  onChange={(ids) => field.onChange(ids.at(-1) ?? "")}
                  creer={contexte?.creer}
                  invalide={Boolean(errors.cibleId)}
                  placeholder={field.value ? "" : "Choisissez un tag"}
                />
              ) : genre === "groupe" ? (
                <SelecteurTags
                  seul
                  tags={choix.groupes.map((g) => ({ cle: g.id, nom: g.nom, couleur: g.couleur, ouvre: g.ouvre, archive: g.archive }))}
                  valeur={field.value ? [field.value] : []}
                  onChange={(ids) => field.onChange(ids.at(-1) ?? "")}
                  invalide={Boolean(errors.cibleId)}
                  placeholder={field.value ? "" : condition === "ABONNEMENT_ACTIF" ? "N’importe quel groupe" : "Choisissez un groupe d’accès"}
                />
              ) : genre === "formation" ? (
                <ChoixFormation
                  formations={choix.formations}
                  modules={false}
                  declencheur="FORMATION_TERMINEE"
                  valeur={field.value ?? ""}
                  onChange={(_, id) => field.onChange(id)}
                  invalide={Boolean(errors.cibleId)}
                />
              ) : genre === "offre" ? (
                <ChoixOffre offres={choix.offres} valeur={field.value ?? ""} onChange={field.onChange} invalide={Boolean(errors.cibleId)} />
              ) : genre === "live" ? (
                <ChoixLive lives={choix.lives} valeur={field.value ?? ""} onChange={field.onChange} invalide={Boolean(errors.cibleId)} />
              ) : (
                <ChoixMenu
                  sections={sectionsLecons(choix, "ATELIER")}
                  valeur={field.value ? `${cibleGenre === "lecon" ? "lecon" : "formation"}:${field.value}` : ""}
                  onChange={(v) => {
                    const [g, id] = v.split(":");
                    form.setValue("cibleGenre", g === "lecon" ? "lecon" : "formation", { shouldDirty: true });
                    field.onChange(id ?? "");
                  }}
                  vide="Choisissez une leçon atelier ou une formation…"
                  icone="formation"
                  invalide={Boolean(errors.cibleId)}
                />
              )
            }
          />
          {condition === "ABONNEMENT_ACTIF" ? (
            <FieldDescription>Vide : n’importe quel groupe. Un paiement en plusieurs fois n’est pas un abonnement.</FieldDescription>
          ) : null}
          <FieldError match>{errors.cibleId?.message}</FieldError>
        </Field>
      ) : null}

      {condition === "PROGRESSION_MIN" ? (
        <ChampNombre
          control={form.control}
          name="seuil"
          libelle="Au moins"
          unite="% de la formation"
          bornes={BORNES_SEUIL_CONDITION}
          erreur={errors.seuil?.message}
          aide="Leçons comptées terminées (jalons et modules bonus exclus), arrondi comme le voit le membre."
        />
      ) : null}
    </>
  );
}

const VISIBLES_CONDITION = ["condition", "negation", "cibleId", "cibleGenre", "seuil", "livrable", "connexion", "jours"];
const valeursCondition = (id: string, e: EtapeEditeur | null): DefaultValues<EntreeCondition> => ({
  id,
  type: "CONDITION",
  condition: e?.condition ?? undefined,
  negation: e?.config.negation ?? false,
  cibleId:
    (e?.condition === "LIVRABLE"
      ? (e.lecon?.id ?? e.formation?.id)
      : e?.condition
        ? (
            {
              etiquette: e.etiquettes[0]?.id,
              groupe: e.groupes[0]?.id,
              formation: e.formation?.id,
              offre: e.offre?.id,
              live: e.live?.id,
              livrable: undefined,
              aucune: undefined,
            } as const
          )[CIBLE_DE_LA_CONDITION[e.condition]]
        : undefined) ?? "",
  cibleGenre: e?.condition === "LIVRABLE" ? (e.lecon ? "lecon" : "formation") : null,
  seuil: e?.config.seuil ?? null,
  livrable: e?.config.livrable ?? null,
  connexion: e?.config.connexion ?? null,
  jours: e?.config.jours ?? null,
});

function FormulaireCondition({ workflow, etape, choix, fermer }: Commun & { etape: EtapeEditeur }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeCondition, unknown, SortieCondition>({ resolver: zodResolver(schemaCondition), defaultValues: valeursCondition(etape.id, etape) });
  const { isSubmitting, isDirty } = form.formState;

  async function envoyer(v: SortieCondition) {
    setErreur(null);
    try {
      const r = await modifierEtapeAction({ automatisationId: workflow.id, ...v });
      if (!r.ok) return rendreErreur(form, VISIBLES_CONDITION, r, setErreur);
      toast.success("Condition enregistrée.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }

  return (
    <CadrePanneau
      type="CONDITION"
      titre={LIBELLE_TYPE_ETAPE.CONDITION}
      problemes={etape.problemes}
      fermer={fermer}
      onSubmit={form.handleSubmit(envoyer, (e) => signalerMasquees(e, VISIBLES_CONDITION, setErreur))}
      enCours={isSubmitting}
      modifie={isDirty}
      erreur={erreur}
      supprimer={<SupprimerEtape workflow={workflow} etape={etape} fermer={fermer} />}
    >
      <ChampsCondition form={form} choix={choix} legende="Si le membre…" etape={etape} />
      <p className="texte-meta text-ink-3">
        Remplie{FINE}: branche {guillemets("Oui")}
        {FINE}; sinon, branche {guillemets("Non")}.
      </p>
    </CadrePanneau>
  );
}

// Objectif de l'automatisation : une condition hors de l'arbre. Dès que le membre la remplit (vérifiée avant chaque étape
// et à la reprise après une attente), son parcours se termine (« objectif atteint »). Même formulaire qu'une condition,
// enregistré à part (enregistrerObjectifAction) ; « Retirer l'objectif » le supprime.
function FormulaireObjectif({ workflow, choix, fermer }: Commun) {
  const router = useRouter();
  const objectif = workflow.objectif;
  const [erreur, setErreur] = useState<string | null>(null);
  const [retrait, demarrerRetrait] = useTransition();
  const form = useForm<EntreeCondition, unknown, SortieCondition>({
    resolver: zodResolver(schemaCondition),
    defaultValues: valeursCondition(workflow.id, objectif),
  });
  const { isSubmitting, isDirty } = form.formState;

  async function envoyer(v: SortieCondition) {
    setErreur(null);
    try {
      const r = await enregistrerObjectifAction({
        automatisationId: workflow.id,
        actif: true,
        condition: v.condition,
        negation: v.negation,
        cibleId: v.cibleId,
        cibleGenre: v.cibleGenre,
        seuil: v.seuil,
        livrable: v.livrable,
        connexion: v.connexion,
        jours: v.jours,
      });
      if (!r.ok) return rendreErreur(form, VISIBLES_CONDITION, r, setErreur);
      toast.success(objectif ? "Objectif enregistré." : `Objectif ajouté${FINE}: il vaut dès la prochaine étape de chaque membre.`);
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
    }
  }
  function retirer() {
    setErreur(null);
    demarrerRetrait(async () => {
      try {
        const r = await enregistrerObjectifAction({ automatisationId: workflow.id, actif: false });
        if (!r.ok) return void setErreur(r.erreur);
        toast.success("Objectif retiré.");
        fermer();
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }

  return (
    <CadrePanneau
      type="OBJECTIF"
      titre="Objectif"
      problemes={objectif ? objectif.problemes : ["Choisissez l’objectif."]}
      fermer={fermer}
      onSubmit={form.handleSubmit(envoyer, (e) => signalerMasquees(e, VISIBLES_CONDITION, setErreur))}
      enCours={isSubmitting}
      modifie={isDirty}
      erreur={erreur}
      supprimer={
        objectif ? (
          <Button type="button" variant="ghost" className="text-error hover:text-error" chargement={retrait} onClick={retirer}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Retirer l’objectif
          </Button>
        ) : undefined
      }
    >
      <p className="texte-meta text-ink-2">Atteint, le parcours du membre se termine.</p>
      <ChampsCondition form={form} choix={choix} legende="Le membre…" etape={objectif} />
    </CadrePanneau>
  );
}

// ---------- Choix d'une offre, d'une formation ----------

// Choix d'une offre (une seule) : les offres non archivées ; une offre archivée déjà choisie reste affichée.
function ChoixOffre({
  offres,
  valeur,
  onChange,
  invalide,
}: {
  offres: ChoixAutomatisations["offres"];
  valeur: string;
  onChange: (id: string) => void;
  invalide: boolean;
}) {
  const proposees = offres.filter((o) => !o.archive || o.id === valeur);
  return (
    <ChoixMenu
      sections={[{ titre: "", options: proposees.map((o) => ({ valeur: o.id, libelle: o.nom })) }]}
      valeur={valeur}
      onChange={onChange}
      vide={proposees.length ? "Choisissez une offre…" : "Aucune offre pour l’instant"}
      icone="offre"
      invalide={invalide}
    />
  );
}

// Choix d'une formation entière, ou (`modules`) d'un de ses modules : une liste groupée par formation (« Toute la
// formation », puis ses modules). Choisir un module fait du déclencheur « module terminé ».
function ChoixFormation({
  formations,
  modules,
  declencheur,
  valeur,
  onChange,
  invalide,
}: {
  formations: ChoixAutomatisations["formations"];
  modules: boolean;
  declencheur: Declencheur;
  valeur: string;
  onChange: (d: "FORMATION_TERMINEE" | "MODULE_TERMINE", id: string) => void;
  invalide: boolean;
}) {
  const parModule = modules && declencheur === "MODULE_TERMINE";
  const cle = valeur ? `${parModule ? "M" : "F"}:${valeur}` : "";
  const brouillon = (f: { brouillon: boolean }) => (f.brouillon ? " (brouillon)" : "");
  const sections: SectionMenu[] = modules
    ? formations.map((f) => ({
        titre: `${f.titre}${brouillon(f)}`,
        options: [
          { valeur: `F:${f.id}`, libelle: `${f.titre}, toute la formation`, contenu: "Toute la formation" },
          ...f.modules.map((m) => ({ valeur: `M:${m.id}`, libelle: `${m.titre} (${f.titre})`, contenu: `Module ${guillemets(m.titre)}` })),
        ],
      }))
    : [{ titre: "", options: formations.map((f) => ({ valeur: `F:${f.id}`, libelle: f.titre, contenu: `${f.titre}${brouillon(f)}` })) }];
  return (
    <ChoixMenu
      sections={sections}
      valeur={cle}
      onChange={(v) => {
        const [genre, choisi] = v.split(":");
        onChange(genre === "M" ? "MODULE_TERMINE" : "FORMATION_TERMINEE", choisi ?? "");
      }}
      vide={formations.length ? (modules ? "Choisissez une formation ou un module…" : "Choisissez une formation…") : "Aucune formation pour l’instant"}
      icone="formation"
      invalide={invalide}
    />
  );
}

// ---------- Listes de choix : sources, leçons, lives, modules, automatisations ----------

// `libelle` : ce que dit le champ une fois l'option choisie ; `contenu` : la ligne dans la liste, si elle diffère
type OptionMenu = { valeur: string; libelle: string; contenu?: string; detail?: string };
// Une section sans titre : des options sans groupe
type SectionMenu = { titre: string; options: OptionMenu[] };
const ICONES_MENU = { formation: BookOpen, live: CalendarDays, module: Layers, offre: ShoppingBag, groupe: Users } as const;
// Valeur de l'option « Tous… » d'une source facultative (la valeur enregistrée est vide)
const TOUS = "__tous";

// Une liste déroulante à sections (une valeur « genre:id »), avec une première option facultative (« Tous les lives »).
// Nommée par le FieldLabel de son Field.
function ChoixMenu({
  sections,
  valeur,
  onChange,
  vide,
  tous,
  icone,
  invalide,
}: {
  sections: SectionMenu[];
  valeur: string;
  onChange: (v: string) => void;
  vide: string;
  tous?: string | null;
  icone: keyof typeof ICONES_MENU;
  invalide: boolean;
}) {
  const remplies = sections.filter((x) => x.options.length);
  const choisie = remplies.flatMap((x) => x.options).some((o) => o.valeur === valeur);
  const Icone = ICONES_MENU[icone];
  const option = (o: OptionMenu) => ({ value: o.valeur, label: o.libelle });
  const items: ListData = tous ? [{ value: TOUS, label: tous }] : [];
  for (const x of remplies) {
    if (x.titre) items.push({ type: "group", label: x.titre, items: x.options.map(option) });
    else items.push(...x.options.map(option));
  }
  return (
    <Select
      items={items}
      value={valeur || (tous ? TOUS : null)}
      onValueChange={(v) => onChange(v === null || v === TOUS ? "" : v)}
      placeholder={remplies.length ? vide : "Rien à choisir pour l’instant"}
    >
      <SelectTrigger aria-invalid={invalide || undefined}>
        {choisie ? <Icone className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" /> : null}
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {tous ? <SelectItem value={TOUS}>{tous}</SelectItem> : null}
        {remplies.map((x) => {
          const lignes = x.options.map((o) => (
            <SelectItem key={o.valeur} value={o.valeur}>
              <span className="grid min-w-0">
                <span className="truncate">{o.contenu ?? o.libelle}</span>
                {o.detail ? <span className="texte-meta truncate text-ink-3">{o.detail}</span> : null}
              </span>
            </SelectItem>
          ));
          return x.titre ? (
            <SelectGroup key={x.titre}>
              <SelectGroupLabel>{x.titre}</SelectGroupLabel>
              {lignes}
            </SelectGroup>
          ) : (
            lignes
          );
        })}
      </SelectContent>
    </Select>
  );
}

const JOUR_LIVE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dateLive = (d: Date | string) => JOUR_LIVE.format(new Date(d)).replace(" ", INSECABLE);

// Par formation : « Toute la formation », puis ses leçons atelier (livrable) ou quiz (quiz échoué)
function sectionsLecons(choix: ChoixAutomatisations, type: "ATELIER" | "QUIZ"): SectionMenu[] {
  return choix.formations.map((f) => ({
    titre: `${f.titre}${f.brouillon ? " (brouillon)" : ""}`,
    options: [
      { valeur: `formation:${f.id}`, libelle: `${f.titre}, toute la formation` },
      ...f.modules.flatMap((m) => m.lecons.filter((l) => l.type === type).map((l) => ({ valeur: `lecon:${l.id}`, libelle: l.titre, detail: m.titre }))),
    ],
  }));
}

// Source des déclencheurs de l'extension (2026-11-02) : selon ses genres possibles, des groupes, des offres, des lives,
// des formations ou leurs leçons ; « Tous… » quand la source est facultative.
function ChoixSource({
  declencheur,
  choix,
  valeur,
  onChange,
  tous,
  invalide,
}: {
  declencheur: Declencheur;
  choix: ChoixAutomatisations;
  valeur: { id: string; genre: GenreSource } | null;
  onChange: (v: { id: string; genre: GenreSource } | null) => void;
  tous: string | null;
  invalide: boolean;
}) {
  const genres = GENRES_SOURCE[declencheur];
  const valeurMenu = valeur ? `${valeur.genre}:${valeur.id}` : "";
  // Archivés : plus proposés, sauf celui déjà choisi
  const proposes = <T extends { id: string; archive: boolean }>(l: T[]) => l.filter((x) => !x.archive || valeur?.id === x.id);
  const sections: SectionMenu[] = genres.includes("lecon")
    ? sectionsLecons(choix, declencheur === "QUIZ_ECHOUE" ? "QUIZ" : "ATELIER")
    : [
        ...(genres.includes("groupe")
          ? [{ titre: "Groupes d’accès", options: proposes(choix.groupes).map((g) => ({ valeur: `groupe:${g.id}`, libelle: g.nom })) }]
          : []),
        ...(genres.includes("offre") ? [{ titre: "Offres", options: proposes(choix.offres).map((o) => ({ valeur: `offre:${o.id}`, libelle: o.nom })) }] : []),
        ...(genres.includes("live")
          ? [{ titre: "Lives", options: choix.lives.map((l) => ({ valeur: `live:${l.id}`, libelle: l.titre, detail: dateLive(l.debut) })) }]
          : []),
        ...(genres.includes("formation")
          ? [
              {
                titre: "Formations",
                options: choix.formations.map((f) => ({ valeur: `formation:${f.id}`, libelle: `${f.titre}${f.brouillon ? " (brouillon)" : ""}` })),
              },
            ]
          : []),
      ];
  return (
    <ChoixMenu
      sections={sections}
      valeur={valeurMenu}
      onChange={(v) => {
        if (!v) return onChange(null);
        const [genre, choisi] = v.split(":");
        onChange({ id: choisi ?? "", genre: genre as GenreSource });
      }}
      vide={genres.includes("lecon") ? "Choisissez une formation ou une leçon…" : genres.includes("live") ? "Choisissez un groupe ou un live…" : "Choisissez…"}
      tous={tous}
      icone={
        valeur?.genre === "live"
          ? "live"
          : valeur?.genre === "offre"
            ? "offre"
            : valeur?.genre === "groupe"
              ? "groupe"
              : genres.includes("lecon") || genres.includes("formation")
                ? "formation"
                : "groupe"
      }
      invalide={invalide}
    />
  );
}

// Un live (condition « a assisté au live ») : les plus récents d'abord, avec leur date
function ChoixLive({
  lives,
  valeur,
  onChange,
  invalide,
}: {
  lives: ChoixAutomatisations["lives"];
  valeur: string;
  onChange: (id: string) => void;
  invalide: boolean;
}) {
  return (
    <ChoixMenu
      sections={[{ titre: "Lives", options: lives.map((l) => ({ valeur: l.id, libelle: l.titre, detail: dateLive(l.debut) })) }]}
      valeur={valeur}
      onChange={onChange}
      vide="Choisissez un live…"
      icone="live"
      invalide={invalide}
    />
  );
}

// Un module à ouverture différée (« ouvrir le module »), par formation ; un module déjà choisi reste proposé
function ChoixModule({
  formations,
  valeur,
  onChange,
  invalide,
}: {
  formations: ChoixAutomatisations["formations"];
  valeur: string;
  onChange: (id: string) => void;
  invalide: boolean;
}) {
  const sections = formations.map((f) => ({
    titre: `${f.titre}${f.brouillon ? " (brouillon)" : ""}`,
    options: f.modules
      .filter((m) => m.differe || m.id === valeur)
      .map((m) => ({ valeur: m.id, libelle: m.titre, detail: m.differe ? undefined : "s’ouvre dès l’accès" })),
  }));
  return (
    <ChoixMenu sections={sections} valeur={valeur} onChange={onChange} vide="Choisissez un module à ouverture différée…" icone="module" invalide={invalide} />
  );
}

// Les automatisations dont sortir (cases à cocher), sans celle-ci
function ChoixAutomatisations({
  titre,
  automatisations,
  valeur,
  onChange,
}: {
  titre: string;
  automatisations: ChoixAutomatisations["automatisations"];
  valeur: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!automatisations.length) return <p className="texte-meta text-ink-3">Aucune autre automatisation pour l’instant.</p>;
  return (
    <CheckboxGroup
      value={valeur}
      onValueChange={(v) => onChange(v)}
      aria-labelledby={titre}
      className="grid max-h-56 gap-0 divide-y divide-line overflow-y-auto rounded-md border border-line bg-surface"
    >
      {automatisations.map((a) => (
        <Label key={a.id} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 px-3 py-2 text-sm font-normal hover:bg-hover">
          <Checkbox value={a.id} />
          <span className="min-w-0 truncate">{a.nom}</span>
        </Label>
      ))}
    </CheckboxGroup>
  );
}
