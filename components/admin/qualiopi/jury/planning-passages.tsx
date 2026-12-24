"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, CircleAlert, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { modifierPassageAction, supprimerPassageAction } from "@/app/(admin)/admin/jury/actions";
import { type FormulaireHoraire, formulaireHoraireSchema } from "@/app/(admin)/admin/jury/schemas";
import { Button } from "@/components/admin/controles";
import type { CibleJures } from "@/components/admin/qualiopi/jury/affecter-jures";
import { type FenetrePassage, LigneCompacte, LignePassage } from "@/components/admin/qualiopi/jury/ligne-passage";
import { ERREUR_RESEAU, type EpreuveVue, type PassageVue, pluriel } from "@/components/admin/qualiopi/jury/onglet-jury";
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
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TimeInput } from "@/components/ui/time-input";
import { deNom, FINE, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Planning d'une épreuve, jour par jour (heure de Paris), comme la feuille de logistique : un seul tableau dès 1 060 px
// de conteneur, une rangée par journée ; plus étroit, une ligne par passage qui s'ouvre au toucher. Les passages sans horaire viennent en dernier. Les fenêtres d'un passage
// (horaire, retrait) sont montées une seule fois ici.

type Journee = { cle: string; libelle: string; jour: string | null; passages: PassageVue[] };

function journees(passages: PassageVue[]): Journee[] {
  const parJour = new Map<string, Journee>();
  for (const p of passages) {
    const cle = p.jour ?? "sans-horaire";
    const j = parJour.get(cle) ?? { cle, libelle: p.jourLibelle ?? "Sans horaire", jour: p.jour, passages: [] };
    j.passages.push(p);
    parJour.set(cle, j);
  }
  return [...parJour.values()].sort((a, b) => (a.jour && b.jour ? a.jour.localeCompare(b.jour) : a.jour ? -1 : b.jour ? 1 : 0));
}

// Jurés d'une journée : ceux de tous ses passages, puis les autres avec leur part (« Marc Leroy (3/8) »)
function juresDuJour(passages: PassageVue[]) {
  const n = new Map<string, { nom: string; n: number }>();
  for (const p of passages) for (const j of p.jures) n.set(j.userId, { nom: j.nom, n: (n.get(j.userId)?.n ?? 0) + 1 });
  return [...n.values()].map((j) => (j.n === passages.length ? j.nom : `${j.nom} (${j.n}/${passages.length})`));
}

const jugee = (j: Journee) => j.passages.every((p) => p.fige || p.statut === "ABSENT");

// Jurés d'un passage qui ne sont pas ceux de sa journée : à redire sur sa ligne
function juresAPart(p: PassageVue, passages: PassageVue[]) {
  const cle = (x: PassageVue) =>
    x.jures
      .map((j) => j.userId)
      .sort()
      .join();
  return passages.some((x) => cle(x) !== cle(p));
}

// « jeu. 5 nov.  8 candidats  Jurés : Marc Leroy, Sofia Haddad »
function ResumeJournee({ journee: j }: { journee: Journee }) {
  const jures = juresDuJour(j.passages);
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span className="text-sm font-semibold text-ink">{j.libelle}</span>
      <span className="texte-meta text-ink-3">{pluriel(j.passages.length, "candidat", "candidats")}</span>
      {j.jour ? <span className="texte-meta min-w-0 text-ink-3">{jures.length ? `Jurés${FINE}: ${jures.join(", ")}` : "Aucun juré"}</span> : null}
    </span>
  );
}

function JourneeCompacte({ journee: j, repliee, children }: { journee: Journee; repliee: boolean; children: ReactNode }) {
  const [ouverte, setOuverte] = useState(!repliee);
  const id = useId();
  return (
    <section aria-label={j.libelle} className="grid min-w-0 border-t border-line first:border-t-0">
      <button
        type="button"
        aria-expanded={ouverte}
        aria-controls={id}
        onClick={() => setOuverte((o) => !o)}
        className="anneau-dedans flex min-h-11 items-center justify-between gap-3 bg-surface-2 px-4 py-2 text-left transition-colors hover:bg-hover"
      >
        <ResumeJournee journee={j} />
        <ChevronDown className={cn("size-4 flex-none text-ink-3 transition-transform", ouverte && "rotate-180")} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <ul id={id} hidden={!ouverte} aria-label={`Passages, ${j.libelle}`}>
        {children}
      </ul>
    </section>
  );
}

// « 09:00 » + minutes, borné à 23:59
function ajouterMinutes(heure: string, minutes: number) {
  const [h, m] = heure.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return heure;
  const total = Math.min(h! * 60 + m! + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function PlanningPassages({ epreuve, affecterJures }: { epreuve: EpreuveVue; affecterJures: (cible: CibleJures) => void }) {
  const [fenetre, setFenetre] = useState<FenetrePassage | null>(null);
  const jours = journees(epreuve.passages);
  const proprietes = (p: PassageVue) => ({ passage: p, epreuveId: epreuve.id, ouvrir: setFenetre, affecterJures });

  // Une journée jugée se replie au téléphone, tant qu'une autre attend encore
  const resteAJuger = jours.some((j) => !jugee(j));

  return (
    <div className="grid">
      <div className="hidden @min-[1060px]:block">
        <Table etiquette={`Passages${FINE}: ${epreuve.titre}`} className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-[124px] px-4">
                Horaire
              </TableHead>
              <TableHead scope="col">Candidat</TableHead>
              <TableHead scope="col">Jurés</TableHead>
              <TableHead scope="col">Statut</TableHead>
              <TableHead scope="col">Convocation</TableHead>
              <TableHead scope="col" className="w-[148px]">
                Livrable
              </TableHead>
              <TableHead scope="col" className="w-[76px] text-right">
                Score
              </TableHead>
              <TableHead scope="col">Décision</TableHead>
              <TableHead scope="col" className="w-[52px] px-2">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          {jours.map((j) => (
            <TableBody key={j.cle}>
              <TableRow className="border-t bg-surface-2 hover:bg-surface-2">
                <TableCell colSpan={9} className="px-4 py-2">
                  <div className="flex min-h-8 items-center justify-between gap-4">
                    <ResumeJournee journee={j} />
                    {j.jour && j.passages.some((p) => !p.fige) ? (
                      <Button variant="ghost" size="sm" onClick={() => affecterJures({ type: "jour", jour: j.jour! })}>
                        <Users strokeWidth={1.75} aria-hidden="true" />
                        Jurés du jour
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
              {j.passages.map((p) => (
                <LignePassage key={p.id} {...proprietes(p)} />
              ))}
            </TableBody>
          ))}
        </Table>
      </div>

      <div className="grid @min-[1060px]:hidden">
        {jours.map((j) => (
          <JourneeCompacte key={j.cle} journee={j} repliee={resteAJuger && jugee(j)}>
            {j.passages.map((p) => (
              <LigneCompacte key={p.id} {...proprietes(p)} juresAPart={juresAPart(p, j.passages)} />
            ))}
          </JourneeCompacte>
        ))}
      </div>

      <Dialog open={fenetre?.type === "horaire"} onOpenChange={(o) => (o ? null : setFenetre(null))}>
        <DialogContent>
          {fenetre?.type === "horaire" ? <HoraireDialog passage={fenetre.passage} dureeMin={epreuve.dureeCreneauMin} fermer={() => setFenetre(null)} /> : null}
        </DialogContent>
      </Dialog>
      <RetirerPassage passage={fenetre?.type === "retirer" ? fenetre.passage : null} fermer={() => setFenetre(null)} />
    </div>
  );
}

function HoraireDialog({ passage: p, dureeMin, fermer }: { passage: PassageVue; dureeMin: number; fermer: () => void }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const debut = p.debut ?? "09:00";
  const form = useForm<FormulaireHoraire>({
    resolver: zodResolver(formulaireHoraireSchema),
    defaultValues: { jour: p.jour ?? "", debut, fin: p.fin ?? ajouterMinutes(debut, dureeMin) },
  });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: FormulaireHoraire) {
    setErreurServeur(null);
    try {
      const r = await modifierPassageAction({ action: "horaire", id: p.id, ...v });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(p.invitation ? `Horaire changé. Convoquez ${p.nom} de nouveau.` : "Horaire enregistré.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{p.debut ? "Changer l’horaire" : "Donner un horaire"}</DialogTitle>
        <DialogDescription>{p.nom}, heure de Paris</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {p.invitation ? (
          <Alert variant="attention">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              La convocation est partie {p.invitation}
              {FINE}: un nouvel horaire est un décalage, elle sera à renvoyer.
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
                <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(d) => field.onChange(typeof d === "string" ? d : "")}>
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
              render={({ field }) => (
                <TimeInput
                  value={field.value || null}
                  onValueChange={(h) => {
                    field.onChange(h ?? "");
                    // La fin suit le début, à la durée d'un passage (modifiable ensuite)
                    if (h) form.setValue("fin", ajouterMinutes(h, dureeMin), { shouldValidate: form.formState.isSubmitted });
                  }}
                  onBlur={field.onBlur}
                />
              )}
            />
            <FieldError match>{errors.debut?.message}</FieldError>
          </Field>
          <Field invalid={errors.fin ? true : undefined} className="gap-1.5">
            <FieldLabel>Fin</FieldLabel>
            <Controller
              control={form.control}
              name="fin"
              render={({ field }) => <TimeInput value={field.value || null} onValueChange={(h) => field.onChange(h ?? "")} onBlur={field.onBlur} />}
            />
            <FieldError match>{errors.fin?.message}</FieldError>
          </Field>
        </div>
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
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  );
}

function RetirerPassage({ passage: p, fermer }: { passage: PassageVue | null; fermer: () => void }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();

  function confirmer() {
    if (!p) return;
    demarrer(async () => {
      try {
        const r = await supprimerPassageAction({ id: p.id });
        if (!r.ok) return void toast.error(r.erreur);
        fermer();
        toast(`Passage ${deNom(p.nom)} retiré de l’épreuve.`);
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <AlertDialog
      open={p !== null}
      onOpenChange={(o, details) => {
        if (enCours) return details.cancel();
        if (!o) fermer();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Retirer {p ? nomCite(p.nom) : ""} de l’épreuve{FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            {p?.notesSaisies
              ? `${pluriel(p.notesSaisies, "note déjà posée part", "notes déjà posées partent")} avec son passage, sans retour possible. Son inscription à la session reste.`
              : "Son passage part, avec ses jurés. Son inscription à la session reste, et le passage pourra être ajouté de nouveau."}
          </AlertDialogDescription>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button variant="destructive" chargement={enCours} onClick={confirmer}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Retirer de l’épreuve
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
