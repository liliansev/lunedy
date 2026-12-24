"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert, Download, KeyRound, Search, Send, Trash2, TriangleAlert, UserPlus, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import {
  chercherComptes,
  contenuInscription,
  convoquerStagiaire,
  inscrireStagiaires,
  modifierInscription,
  retirerInscription,
} from "@/app/(admin)/admin/sessions/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { heures as ecrireHeures, etatConvention, nombreHeures } from "@/components/admin/qualiopi/sessions/format";
import { SignatureEnLigne, type SignatureLigne } from "@/components/admin/qualiopi/sessions/signature-convention";
import { centimesOuNull, type FormulaireInscription, formulaireInscriptionSchema, nombreOuNull } from "@/components/admin/qualiopi/sessions/schemas";
import { EtatVide } from "@/components/etat-vide";
import { Etat, type TonEtat } from "@/components/etat";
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
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { dateParis } from "@/lib/heure-paris";
import { deNom, EMAIL, FINE, formaterNombre, INSECABLE, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import {
  FINANCEMENTS,
  LIBELLES_FINANCEMENT,
  LIBELLES_STATUT_INSCRIPTION,
  LIBELLES_TYPE_STAGIAIRE,
  STATUTS_INSCRIPTION,
  TYPES_STAGIAIRE,
  typeStagiaireDeduit,
} from "@/lib/validations/qualiopi";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

type Statut = (typeof STATUTS_INSCRIPTION)[number];
type Financement = (typeof FINANCEMENTS)[number];
type TypeStagiaire = (typeof TYPES_STAGIAIRE)[number];

export type LigneStagiaire = {
  id: string;
  userId: string;
  nom: string;
  email: string;
  statut: Statut;
  financement: Financement;
  numeroDossier: string | null;
  entreprise: string | null;
  // Jours de Paris (AAAA-MM-JJ)
  entreeLe: string | null;
  sortieLe: string | null;
  motifSortie: string | null;
  besoinsAdaptation: string | null;
  heuresSaisies: number | null;
  heuresCalculees: number | null;
  heures: number | null;
  saisie: boolean;
  progression: { terminees: number; total: number };
  derniereActivite: string | null;
  accesActif: boolean;
  questionnaires: { cle: string; libelle: string; rempli: boolean }[];
  // Convention et bilan pédagogique et financier
  typeStagiaire: TypeStagiaire | null;
  tarifCentimes: number | null;
  entrepriseSiret: string | null;
  entrepriseAdresse: string | null;
  entrepriseContact: string | null;
  // Modèle du document à signer (enregistré) : convention, contrat d'un particulier, rien pour le CPF
  modele: "convention" | "contrat" | null;
  conventionEditeeLe: string | null;
  signature: SignatureLigne | null;
  convocationEnvoyeeLe: string | null;
};

const TON_STATUT: Record<Statut, TonEtat> = { INSCRIT: "creux", EN_COURS: "succes", TERMINEE: "neutre", ABANDON: "erreur" };

// Patch optimiste d'une ligne : le panneau ferme et la ligne change aussitôt, la page se relit ensuite
type Patch = { id: string; valeurs: Partial<LigneStagiaire> } | { id: string; retire: true };

// `ouvrir` : inscription dont le panneau s'ouvre à l'arrivée (?inscription=<id>, lien du bilan pédagogique et financier)
export function ListeStagiaires({
  sessionId,
  lignes,
  representant,
  ouvrir,
}: {
  sessionId: string;
  lignes: LigneStagiaire[];
  // Représentant de l'organisme, proposé quand l'administration signe une convention
  representant: { nom: string; qualite: string };
  ouvrir?: string | null;
}) {
  const [affichees, appliquer] = useOptimistic(lignes, (etat: LigneStagiaire[], p: Patch) =>
    "retire" in p ? etat.filter((l) => l.id !== p.id) : etat.map((l) => (l.id === p.id ? { ...l, ...p.valeurs } : l)),
  );
  const [ouverte, setOuverte] = useState<string | null>(() => (ouvrir && lignes.some((l) => l.id === ouvrir) ? ouvrir : null));
  const ligne = affichees.find((l) => l.id === ouverte) ?? null;
  const sansAcces = affichees.filter((l) => !l.accesActif).length;

  return (
    <>
      {/* Le nombre de stagiaires est sur l'onglet : seule l'exception s'écrit ici */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {sansAcces ? (
          <p className="texte-meta mr-auto inline-flex items-center gap-1.5 text-warn-text">
            <TriangleAlert className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
            <span>
              <span className="donnee">{formaterNombre(sansAcces)}</span> sans accès à la formation
            </span>
          </p>
        ) : null}
        <BoutonAjouterStagiaires sessionId={sessionId} principal={!affichees.length} />
      </div>

      <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        {affichees.length ? (
          <ul aria-label="Stagiaires de la session">
            {affichees.map((l) => (
              <li key={l.id} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  onClick={() => setOuverte(l.id)}
                  className="grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 px-ligne py-2 text-left anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover @min-[720px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(0,1fr)] @min-[720px]:items-center @min-[720px]:gap-x-5 @min-[720px]:py-3.5"
                  aria-label={`Modifier l’inscription ${deNom(l.nom)}`}
                >
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{l.nom}</span>
                      {l.accesActif ? null : (
                        <span className="inline-flex flex-none items-center gap-1 texte-meta font-medium text-warn-text">
                          <TriangleAlert className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Sans accès
                        </span>
                      )}
                      <Etat ton={TON_STATUT[l.statut]} className="ml-auto flex-none @min-[720px]:hidden">
                        {LIBELLES_STATUT_INSCRIPTION[l.statut]}
                      </Etat>
                    </span>
                    <span className="texte-meta truncate text-ink-3 @max-[719px]:hidden">{l.email}</span>
                  </span>
                  <span className="texte-meta flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ink-3">
                    <Etat ton={TON_STATUT[l.statut]} className="@max-[719px]:hidden">
                      {LIBELLES_STATUT_INSCRIPTION[l.statut]}
                    </Etat>
                    <span>{LIBELLES_FINANCEMENT[l.financement]}</span>
                    <span>
                      <span className="text-ink-2 tabular-nums">
                        {formaterNombre(l.progression.terminees)}/{formaterNombre(l.progression.total)}
                      </span>{" "}
                      leçons
                    </span>
                    {l.heures === null ? (
                      <span className="@max-[719px]:hidden">Heures non calculées</span>
                    ) : (
                      <span>
                        <span className="text-ink-2 tabular-nums">{nombreHeures(l.heures)}</span>
                        {INSECABLE}h<span className="@max-[719px]:sr-only"> {l.saisie ? "saisies" : "calculées"}</span>
                      </span>
                    )}
                  </span>
                  <span className="texte-meta flex min-w-0 flex-wrap items-center gap-x-3 text-ink-3 @max-[719px]:hidden @min-[720px]:grid @min-[720px]:justify-items-end @min-[720px]:gap-0.5 @min-[720px]:text-right">
                    {l.questionnaires.length ? <Questionnaires questionnaires={l.questionnaires} /> : null}
                    <span className="whitespace-nowrap">{l.derniereActivite ?? "Jamais connecté"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={Users} titre="Aucun stagiaire inscrit" className="py-8">
            Parmi les comptes déjà créés
          </EtatVide>
        )}
      </div>

      <Dialog open={ligne !== null} onOpenChange={(o) => !o && setOuverte(null)}>
        <DialogContent>
          {ligne ? <PanneauInscription key={ligne.id} ligne={ligne} representant={representant} appliquer={appliquer} fermer={() => setOuverte(null)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

// Questionnaires d'un stagiaire : le compte, et seulement ceux qui manquent (« 3/5 questionnaires, restent : sortie,
// à froid ») ; un questionnaire pas encore dû manque aussi, en ton neutre, puisque rien ne dit ici qu'il est en retard. Tous
// remplis : une coche.
function Questionnaires({ questionnaires }: { questionnaires: LigneStagiaire["questionnaires"] }) {
  const remplis = questionnaires.filter((q) => q.rempli).length;
  // Aucun rempli : le compte suffit (la liste des cinq ne dirait rien de plus)
  const manquants = remplis ? questionnaires.filter((q) => !q.rempli).map((q) => q.libelle) : [];
  return (
    <span className="min-w-0">
      {remplis < questionnaires.length ? null : <Check className="mr-1 inline size-3.5 align-[-0.15em] text-success-text" strokeWidth={2} aria-hidden="true" />}
      <span className="text-ink-2 tabular-nums">
        {formaterNombre(remplis)}/{formaterNombre(questionnaires.length)}
      </span>{" "}
      questionnaires
      {manquants.length ? `, ${manquants.length > 1 ? "restent" : "reste"}${INSECABLE}: ${manquants.join(", ").toLowerCase()}` : null}
    </span>
  );
}

// ---------- Ajouter des stagiaires ----------

type Compte = { id: string; name: string; email: string };

function BoutonAjouterStagiaires({ sessionId, principal }: { sessionId: string; principal: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant={principal ? "default" : "outline"} onClick={() => setOuvert(true)}>
        <UserPlus strokeWidth={1.75} aria-hidden="true" />
        Ajouter des stagiaires
      </Button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>{ouvert ? <AjouterStagiaires sessionId={sessionId} fermer={() => setOuvert(false)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

function AjouterStagiaires({ sessionId, fermer }: { sessionId: string; fermer: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<Compte[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [choisis, setChoisis] = useState<Compte[]>([]);
  const [envoi, demarrer] = useTransition();
  const lecture = useRef(0);

  // Recherche à la frappe (250 ms), la plus récente seulement ; à l'ouverture, les derniers comptes créés
  useEffect(() => {
    const n = ++lecture.current;
    const minuterie = setTimeout(
      () => {
        chercherComptes({ sessionId, q })
          .then((r) => {
            if (n !== lecture.current) return;
            if (r.ok) {
              setResultats(r.donnees);
              setErreur(null);
            } else setErreur(r.erreur);
          })
          .catch((e: unknown) => {
            console.error(e);
            if (n === lecture.current) setErreur(ERREUR_RESEAU);
          });
      },
      q ? 250 : 0,
    );
    return () => clearTimeout(minuterie);
  }, [q, sessionId]);

  const coche = (c: Compte) => choisis.some((x) => x.id === c.id);
  const basculer = (c: Compte, oui: boolean) => setChoisis((avant) => (oui ? [...avant.filter((x) => x.id !== c.id), c] : avant.filter((x) => x.id !== c.id)));

  function inscrire() {
    demarrer(async () => {
      try {
        const r = await inscrireStagiaires({ sessionId, userIds: choisis.map((c) => c.id) });
        if (!r.ok) return void toast.error(r.erreur);
        fermer();
        const { ajoutes, deja } = r.donnees;
        toast.success(
          `${ajoutes > 1 ? `${formaterNombre(ajoutes)}${INSECABLE}stagiaires inscrits` : ajoutes ? "Stagiaire inscrit" : "Aucun nouveau stagiaire"}${
            deja ? ` (${formaterNombre(deja)}${INSECABLE}déjà inscrit${deja > 1 ? "s" : ""})` : ""
          }.`,
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Ajouter des stagiaires</DialogTitle>
        <DialogDescription>Parmi les comptes déjà créés</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field className="gap-1.5">
          <FieldLabel className="sr-only">Chercher un élève</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Search className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput type="search" autoComplete="off" placeholder="Nom ou adresse" value={q} onChange={(e) => setQ(e.target.value)} />
          </InputGroup>
        </Field>

        {choisis.length ? (
          <div className="flex flex-wrap gap-1.5" aria-label="Élèves choisis">
            {choisis.map((c) => (
              <Badge key={c.id} variant="neutre" className="gap-1 pr-1">
                {c.name}
                <button
                  type="button"
                  onClick={() => basculer(c, false)}
                  className="inline-flex size-5 items-center justify-center rounded-full text-ink-3 hover:bg-hover hover:text-ink"
                  aria-label={`Retirer ${c.name} du choix`}
                >
                  <X className="size-3" strokeWidth={2} aria-hidden="true" />
                </button>
              </Badge>
            ))}
          </div>
        ) : null}

        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : resultats === null ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : resultats.length ? (
          <ul className="grid max-h-72 overflow-y-auto rounded-md border border-line" aria-label="Comptes trouvés">
            {resultats.map((c) => (
              <li key={c.id} className="border-t border-line first:border-t-0">
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-hover">
                  <Checkbox checked={coche(c)} onCheckedChange={(v) => basculer(c, v === true)} />
                  <span className="grid min-w-0">
                    <span className="truncate text-sm font-medium text-ink">{c.name}</span>
                    <span className="texte-meta truncate text-ink-3">{c.email}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="texte-meta py-4 text-center text-ink-3">{q ? "Aucun compte ne correspond" : "Aucun compte à ajouter"}</p>
        )}
        <FieldDescription>L’inscription ne donne pas l’accès aux contenus{FINE}: il passe par un groupe d’accès.</FieldDescription>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button onClick={inscrire} chargement={envoi} disabled={!choisis.length}>
          {choisis.length > 1 ? `Inscrire ${formaterNombre(choisis.length)}${INSECABLE}élèves` : "Inscrire"}
        </Button>
      </DialogFooter>
    </>
  );
}

// ---------- Panneau d'une inscription ----------

const CHOIX_STATUTS = STATUTS_INSCRIPTION.map((s) => ({ value: s, label: LIBELLES_STATUT_INSCRIPTION[s] }));
const CHOIX_FINANCEMENTS = FINANCEMENTS.map((f) => ({ value: f, label: LIBELLES_FINANCEMENT[f] }));
// Une date saisie au jour près est rangée à midi, heure de Paris : elle reste le même jour quel que soit le fuseau qui la lit
const isoDuJour = (jour: string) => (jour ? dateParis(jour, "12:00").toISOString() : null);

function ChampJour({ value, onChange, onBlur }: { value: string; onChange: (v: string) => void; onBlur: () => void }) {
  return (
    <DatePicker timeZone="Europe/Paris" value={value || null} onValueChange={(v) => onChange(typeof v === "string" ? v : "")}>
      <InputGroup className="pr-1">
        <DatePickerInput onBlur={onBlur} />
        <DatePickerTrigger />
      </InputGroup>
      <DatePickerContent />
    </DatePicker>
  );
}

function PanneauInscription({
  ligne,
  representant,
  appliquer,
  fermer,
}: {
  ligne: LigneStagiaire;
  representant: { nom: string; qualite: string };
  appliquer: (p: Patch) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [retrait, setRetrait] = useState(false);
  const form = useForm<FormulaireInscription>({
    resolver: zodResolver(formulaireInscriptionSchema),
    defaultValues: {
      statut: ligne.statut,
      financement: ligne.financement,
      numeroDossier: ligne.numeroDossier ?? "",
      entreprise: ligne.entreprise ?? "",
      entreeLe: ligne.entreeLe ?? "",
      sortieLe: ligne.sortieLe ?? "",
      motifSortie: ligne.motifSortie ?? "",
      besoinsAdaptation: ligne.besoinsAdaptation ?? "",
      heuresRealisees: ligne.heuresSaisies === null ? "" : String(ligne.heuresSaisies).replace(".", ","),
      typeStagiaire: ligne.typeStagiaire ?? "",
      tarif: ligne.tarifCentimes === null ? "" : (ligne.tarifCentimes / 100).toFixed(2).replace(".", ",").replace(/,00$/, ""),
      entrepriseSiret: ligne.entrepriseSiret ?? "",
      entrepriseAdresse: ligne.entrepriseAdresse ?? "",
      entrepriseContact: ligne.entrepriseContact ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const [statut, sortieLe, financement, entreprise] = useWatch({ control: form.control, name: ["statut", "sortieLe", "financement", "entreprise"] });
  const deduit = typeStagiaireDeduit(financement);
  const choixTypes = [
    { value: "", label: deduit ? `Selon le financement${FINE}: ${LIBELLES_TYPE_STAGIAIRE[deduit].toLowerCase()}` : "À préciser" },
    ...TYPES_STAGIAIRE.map((t) => ({ value: t, label: LIBELLES_TYPE_STAGIAIRE[t] })),
  ];
  const montrerEntreprise = financement === "ENTREPRISE" || financement === "OPCO" || financement === "AUTRE" || Boolean(entreprise);
  const montrerMotif = statut === "ABANDON" || statut === "TERMINEE" || Boolean(sortieLe);

  async function envoyer(v: FormulaireInscription) {
    setErreurServeur(null);
    const heures = nombreOuNull(v.heuresRealisees);
    const tarifCentimes = centimesOuNull(v.tarif);
    try {
      const r = await modifierInscription({
        id: ligne.id,
        statut: v.statut,
        financement: v.financement,
        numeroDossier: v.numeroDossier,
        entreprise: v.entreprise,
        entreeLe: isoDuJour(v.entreeLe),
        sortieLe: isoDuJour(v.sortieLe),
        motifSortie: v.motifSortie,
        besoinsAdaptation: v.besoinsAdaptation,
        heuresRealisees: heures,
        typeStagiaire: v.typeStagiaire || null,
        tarifCentimes,
        entrepriseSiret: v.entrepriseSiret,
        entrepriseAdresse: v.entrepriseAdresse,
        entrepriseContact: v.entrepriseContact,
      });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      startTransition(() => {
        appliquer({
          id: ligne.id,
          valeurs: {
            statut: v.statut,
            financement: v.financement,
            heuresSaisies: heures,
            heures: heures ?? ligne.heuresCalculees,
            saisie: heures !== null,
            typeStagiaire: v.typeStagiaire || null,
            tarifCentimes,
          },
        });
        router.refresh();
      });
      toast.success("Inscription modifiée.");
    } catch (erreur) {
      console.error(erreur);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  const invalide = (nom: keyof FormulaireInscription) => (errors[nom] ? true : undefined);
  const erreur = (nom: keyof FormulaireInscription) => <FieldError match>{errors[nom]?.message}</FieldError>;

  return (
    <>
      <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
        <DialogHeader>
          <DialogTitle>{ligne.nom}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-baseline gap-x-3">
            <span className="min-w-0 truncate">{ligne.email}</span>
            <Link href={`/admin/eleves/${ligne.userId}`} className="lien relative cible-tactile flex-none">
              Voir sa fiche
            </Link>
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {ligne.accesActif ? null : (
            <Alert variant="attention">
              <KeyRound strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>
                Aucun accès actif à cette formation{FINE}: l’inscription ne donne pas l’accès aux contenus.{" "}
                <Link href={`/admin/eleves/${ligne.userId}`} className="font-medium text-ink underline decoration-primary/35 underline-offset-2">
                  Ouvrir sa fiche
                </Link>{" "}
                pour lui donner un groupe d’accès.
              </AlertDescription>
            </Alert>
          )}

          <DocumentsInscription ligne={ligne} representant={representant} />

          <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
            <Field className="gap-1.5">
              <FieldLabel>Statut</FieldLabel>
              <Controller
                control={form.control}
                name="statut"
                render={({ field }) => (
                  <Select items={CHOIX_STATUTS} value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHOIX_STATUTS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel>Financement</FieldLabel>
              <Controller
                control={form.control}
                name="financement"
                render={({ field }) => (
                  <Select items={CHOIX_FINANCEMENTS} value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHOIX_FINANCEMENTS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                          {f.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
            <Field invalid={invalide("numeroDossier")} className="gap-1.5">
              <FieldLabel>N° de dossier</FieldLabel>
              <Input autoComplete="off" {...form.register("numeroDossier")} />
              {erreur("numeroDossier")}
            </Field>
            <Field invalid={invalide("tarif")} className="gap-1.5">
              <FieldLabel>Tarif TTC</FieldLabel>
              <InputGroup>
                <InputGroupInput inputMode="decimal" autoComplete="off" className="tabular-nums" {...form.register("tarif")} />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>€</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              {erreur("tarif")}
            </Field>
          </div>

          {/* minmax(0, 1fr) : un libellé de catégorie long ne doit pas élargir la fenêtre (texte tronqué dans le menu) */}
          <Field className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
            <FieldLabel>Catégorie au bilan pédagogique</FieldLabel>
            <Controller
              control={form.control}
              name="typeStagiaire"
              render={({ field }) => (
                <Select items={choixTypes} value={field.value} onValueChange={(v) => field.onChange(v ?? "")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {choixTypes.map((t) => (
                      <SelectItem key={t.value || "deduit"} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {financement === "CPF" ? <FieldDescription>Le CPF ne dit pas le statut professionnel</FieldDescription> : null}
          </Field>

          {montrerEntreprise ? (
            <FieldSet className="grid gap-2.5 border-t border-line pt-4">
              <FieldLegend className="titre-carte float-left mb-0.5 w-full">Entreprise signataire</FieldLegend>
              <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
                <Field invalid={invalide("entreprise")} className="gap-1.5">
                  <FieldLabel>Raison sociale</FieldLabel>
                  <Input data-icone="entreprise" autoComplete="organization" {...form.register("entreprise")} />
                  {erreur("entreprise")}
                </Field>
                <Field invalid={invalide("entrepriseSiret")} className="gap-1.5">
                  <FieldLabel>SIRET</FieldLabel>
                  <Input inputMode="numeric" autoComplete="off" spellCheck={false} className="tabular-nums" {...form.register("entrepriseSiret")} />
                  {erreur("entrepriseSiret")}
                </Field>
              </div>
              <Field invalid={invalide("entrepriseAdresse")} className="gap-1.5">
                <FieldLabel>Adresse</FieldLabel>
                <Input data-icone="adresse" autoComplete="street-address" {...form.register("entrepriseAdresse")} />
                {erreur("entrepriseAdresse")}
              </Field>
              <Field invalid={invalide("entrepriseContact")} className="gap-1.5">
                <FieldLabel>Signataire</FieldLabel>
                <Input autoComplete="off" {...form.register("entrepriseContact")} />
                <FieldDescription>Nom et qualité, repris dans la convention</FieldDescription>
                {erreur("entrepriseContact")}
              </Field>
            </FieldSet>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
            <Field className="gap-1.5">
              <FieldLabel>Entrée en formation</FieldLabel>
              <Controller
                control={form.control}
                name="entreeLe"
                render={({ field }) => <ChampJour value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel>Sortie</FieldLabel>
              <Controller
                control={form.control}
                name="sortieLe"
                render={({ field }) => <ChampJour value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
              />
            </Field>
          </div>

          {montrerMotif ? (
            <Field invalid={invalide("motifSortie")} className="gap-1.5">
              <FieldLabel>Motif de sortie</FieldLabel>
              <Input autoComplete="off" {...form.register("motifSortie")} />
              {erreur("motifSortie")}
            </Field>
          ) : null}

          <Field invalid={invalide("besoinsAdaptation")} className="gap-1.5">
            <FieldLabel>Besoins d’adaptation</FieldLabel>
            <Textarea rows={2} className="min-h-16" {...form.register("besoinsAdaptation")} />
            <FieldDescription>Handicap, contraintes, aménagements prévus</FieldDescription>
            {erreur("besoinsAdaptation")}
          </Field>

          <Field invalid={invalide("heuresRealisees")} className="gap-1.5">
            <FieldLabel>Heures réalisées retenues</FieldLabel>
            <Input inputMode="decimal" autoComplete="off" {...form.register("heuresRealisees")} />
            <FieldDescription>
              {ligne.heuresCalculees === null
                ? "Laissez vide pour garder le calcul"
                : `Laissez vide pour garder le calcul (${ecrireHeures(ligne.heuresCalculees)})`}
            </FieldDescription>
            {erreur("heuresRealisees")}
          </Field>

          {erreurServeur ? (
            <Alert variant="erreur">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>{erreurServeur}</AlertDescription>
            </Alert>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" type="button" className="mr-auto text-error hover:text-error" onClick={() => setRetrait(true)}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Retirer
          </Button>
          <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
          <Button type="submit" chargement={isSubmitting}>
            Enregistrer
          </Button>
        </DialogFooter>
      </form>
      <ConfirmerRetrait ligne={ligne} ouvert={retrait} setOuvert={setRetrait} apres={() => fermer()} appliquer={appliquer} />
    </>
  );
}

// ---------- Documents de l'inscription ----------

const LIEN_DOC =
  "relative inline-flex cible-tactile items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-ink underline decoration-primary/35 decoration-[1.5px] underline-offset-[3px] transition-colors hover:bg-hover hover:decoration-primary";

// Convention (ou contrat) et convocation à télécharger, et l'e-mail de convocation. Les liens suivent les données
// enregistrées : un financement changé dans le formulaire vaut après « Enregistrer ».
// « Marie Perrin, gérante » : le contact se saisit d'un seul tenant, la signature sépare le nom et la qualité
function nomEtQualite(contact: string | null) {
  const [nom = "", ...reste] = (contact ?? "").split(",");
  return { nom: nom.trim(), qualite: reste.join(",").trim() };
}

function DocumentsInscription({ ligne, representant }: { ligne: LigneStagiaire; representant: { nom: string; qualite: string } }) {
  const router = useRouter();
  const [envoi, demarrer] = useTransition();
  const fictive = /\.invalid>?\s*$/i.test(ligne.email);

  function convoquer() {
    demarrer(async () => {
      try {
        const r = await convoquerStagiaire({ inscriptionId: ligne.id });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(
          r.donnees.envoye
            ? `Convocation envoyée à ${r.donnees.email}.`
            : `Convocation écrite dans la console du serveur (aucun service d’envoi en développement).`,
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const convention = ligne.signature ? { lien: true as const } : etatConvention(ligne);
  const modele = ligne.signature?.modele ?? ligne.modele;
  const nomConvention = modele === "contrat" ? "Contrat de formation" : "Convention de formation";
  const editee = modele === "contrat" ? "édité" : "éditée";

  // Sans `download` et dans un nouvel onglet : un succès part en téléchargement, un refus du serveur s'y lit en clair
  return (
    <FieldSet className="grid gap-2 border-b border-line pb-4">
      <FieldLegend className="titre-carte float-left mb-0.5 w-full">Documents</FieldLegend>
      <ul className="grid gap-1">
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {convention.lien ? (
            <>
              <a href={`/api/qualiopi/inscriptions/${ligne.id}/convention`} target="_blank" rel="noopener noreferrer" className={cn(LIEN_DOC, "-ml-2")}>
                <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                {nomConvention}
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
              {ligne.conventionEditeeLe && !ligne.signature ? (
                <span className="texte-meta text-ink-3">
                  {editee} {ligne.conventionEditeeLe}
                </span>
              ) : null}
            </>
          ) : (
            <span className="texte-meta text-ink-3">{convention.mention}</span>
          )}
        </li>
        {convention.lien && modele ? (
          <li>
            <SignatureEnLigne
              inscriptionId={ligne.id}
              modele={modele}
              signature={ligne.signature}
              representant={representant}
              signataire={modele === "contrat" ? { nom: ligne.nom, qualite: "", email: ligne.email } : { ...nomEtQualite(ligne.entrepriseContact), email: "" }}
              abandon={ligne.statut === "ABANDON"}
            />
          </li>
        ) : null}
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <a href={`/api/qualiopi/inscriptions/${ligne.id}/convocation`} target="_blank" rel="noopener noreferrer" className={cn(LIEN_DOC, "-ml-2")}>
            <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Convocation
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
          {ligne.convocationEnvoyeeLe ? <span className="texte-meta text-ink-3">envoyée {ligne.convocationEnvoyeeLe}</span> : null}
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Button type="button" variant="outline" onClick={convoquer} chargement={envoi}>
          <Send strokeWidth={1.75} aria-hidden="true" />
          {ligne.convocationEnvoyeeLe ? "Renvoyer la convocation" : "Envoyer la convocation"}
        </Button>
        {fictive ? (
          <span className="texte-meta text-warn-text">
            Adresse fictive{FINE}: aucun {EMAIL} ne partira
          </span>
        ) : null}
      </div>
    </FieldSet>
  );
}

// Ce que le retrait emporte (émargement, réponses, grilles de jury dont signées) : contenuInscription de lib/qualiopi/sessions.ts
type ContenuRetrait = { signatures: number; reponses: number; passages: number; passagesGeles: number; conventions: number };

function ConfirmerRetrait({
  ligne,
  ouvert,
  setOuvert,
  apres,
  appliquer,
}: {
  ligne: LigneStagiaire;
  ouvert: boolean;
  setOuvert: (o: boolean) => void;
  apres: () => void;
  appliquer: (p: Patch) => void;
}) {
  const router = useRouter();
  const [contenu, setContenu] = useState<ContenuRetrait | null>(null);
  const [enCours, demarrer] = useTransition();

  useEffect(() => {
    if (!ouvert) return;
    let actuel = true;
    contenuInscription({ id: ligne.id })
      .then((r) => actuel && setContenu(r.ok ? r.donnees : { signatures: 0, reponses: 0, passages: 0, passagesGeles: 0, conventions: 0 }))
      .catch((e: unknown) => console.error(e));
    return () => {
      actuel = false;
    };
  }, [ouvert, ligne.id]);

  function confirmer() {
    demarrer(async () => {
      try {
        const r = await retirerInscription({ id: ligne.id });
        if (!r.ok) return void toast.error(r.erreur);
        setOuvert(false);
        apres();
        startTransition(() => {
          appliquer({ id: ligne.id, retire: true });
          router.refresh();
        });
        toast(`${ligne.nom} retiré de la session.`);
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const pertes = contenu
    ? [
        contenu.signatures ? `${formaterNombre(contenu.signatures)}${INSECABLE}signature${contenu.signatures > 1 ? "s" : ""}` : null,
        contenu.reponses ? `${formaterNombre(contenu.reponses)}${INSECABLE}réponse${contenu.reponses > 1 ? "s" : ""} aux questionnaires` : null,
        contenu.passages
          ? `${formaterNombre(contenu.passages)}${INSECABLE}grille${contenu.passages > 1 ? "s" : ""} de jury${contenu.passagesGeles ? ` (dont ${formaterNombre(contenu.passagesGeles)} signée${contenu.passagesGeles > 1 ? "s" : ""})` : ""}`
          : null,
        contenu.conventions ? `${formaterNombre(contenu.conventions)}${INSECABLE}document${contenu.conventions > 1 ? "s signés" : " signé"} en ligne` : null,
      ].filter(Boolean)
    : [];

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (enCours) return details.cancel();
        setOuvert(o);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Retirer {nomCite(ligne.nom)}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            {pertes.length
              ? `Ses preuves partent avec l’inscription${FINE}: ${pertes.length > 1 ? `${pertes.slice(0, -1).join(", ")} et ${pertes.at(-1)}` : pertes[0]}. Son compte et ses accès ne changent pas.`
              : `Son compte et ses accès ne changent pas. Le retrait est noté sur sa fiche.`}
          </AlertDialogDescription>
          {contenu?.passagesGeles ? (
            <Alert variant="attention">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>
                {contenu.passagesGeles > 1
                  ? `Ses ${formaterNombre(contenu.passagesGeles)} grilles de jury signées seront supprimées`
                  : "Sa grille de jury signée sera supprimée"}
                {FINE}: c’est une pièce de certification. Téléchargez-la avant de retirer ce stagiaire.
              </AlertDescription>
            </Alert>
          ) : null}
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button variant="destructive" chargement={enCours || !contenu} onClick={() => (contenu ? confirmer() : undefined)}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Retirer de la session
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
