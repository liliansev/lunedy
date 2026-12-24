"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, FileDown, LockOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { rouvrirPassageAction } from "@/app/(admin)/admin/jury/actions";
import { formulaireReouvertureSchema } from "@/app/(admin)/admin/jury/schemas";
import { Button, buttonVariants, Textarea } from "@/components/admin/controles";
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
import { cardVariants } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { deNom, FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Vue d'administration d'un passage d'épreuve (pack Qualiopi, jury) : la grille en lecture seule (notes, observations,
// auto-évaluation du candidat, score par compétence, décision), la synthèse, les signatures, et « Rouvrir la grille »
// (motif obligatoire) quand elle est signée. Textes écrits par le serveur (app/(admin)/admin/jury/passages/[id]/page.tsx).

export type CompetenceVue = {
  id: string;
  code: string;
  intitule: string;
  score: number;
  max: number;
  seuil: number;
  etat: { ton: TonEtat; texte: string };
  criteres: { id: string; texte: string; valeur: number | null; libelle: string | null; observation: string | null; auto: string | null; par: string | null }[];
};

export type SignatureVue = { qui: string; role: string; signeLe: string | null; empreinte: string | null };

export type PassageAdminVue = {
  id: string;
  candidat: string;
  abandon: boolean;
  quand: string | null;
  statut: { ton: TonEtat; texte: string; detail?: string };
  certification: string;
  bloc: string | null;
  grilleFigee: boolean;
  fige: boolean;
  competences: CompetenceVue[];
  total: {
    score: number;
    max: number;
    validees: number;
    total: number;
    complet: boolean;
    decision: "VALIDE" | "NON_VALIDE" | null;
    libelle: string;
    notes: number;
    criteres: number;
  };
  synthese: string | null;
  signatures: SignatureVue[];
  contenuEmpreinte: string | null;
  reouvertures: { le: string; motif: string; par: string | null }[];
  details: { libelle: string; valeur: string }[];
};

export function VuePassage({ passage: p }: { passage: PassageAdminVue }) {
  const [rouvrir, setRouvrir] = useState(false);
  const signees = p.signatures.filter((s) => s.signeLe).length;

  return (
    <>
      <section aria-label="Résultat" className={cn(cardVariants({ variant: "cadre" }), "grid gap-4 px-ligne py-4 dark:border-line-strong")}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <dl className="texte-meta grid min-w-0 flex-[1_1_18rem] gap-1 text-ink-3">
            <div className="flex flex-wrap items-center gap-x-1.5 pb-1">
              <dt className="sr-only">Statut</dt>
              <dd>
                <Etat ton={p.statut.ton} detail={p.statut.detail}>
                  {p.statut.texte}
                </Etat>
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Certification</dt>
              <dd className="text-ink-2">{typographie(p.certification)}</dd>
            </div>
            {p.bloc ? (
              <div className="flex flex-wrap gap-x-1.5">
                <dt>Bloc</dt>
                <dd className="text-ink-2">{typographie(p.bloc)}</dd>
              </div>
            ) : null}
            {p.details.map((d) => (
              <div key={d.libelle} className="flex flex-wrap gap-x-1.5">
                <dt>{d.libelle}</dt>
                <dd className="text-ink-2">{d.valeur}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/api/qualiopi/passages/${p.id}/grille`} className={buttonVariants({ variant: "outline", size: "sm" })} download>
              <FileDown strokeWidth={1.75} aria-hidden="true" />
              Grille en PDF
            </a>
            {p.fige ? (
              <Button variant="outline" size="sm" onClick={() => setRouvrir(true)}>
                <LockOpen strokeWidth={1.75} aria-hidden="true" />
                Rouvrir la grille
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid gap-3 border-t border-line pt-4 @min-[640px]:grid-cols-3">
          <div className="grid gap-1">
            <span className="texte-meta text-ink-3">Score global</span>
            <span className="chiffre-cle text-ink">
              {formaterNombre(p.total.score)}
              <span className="text-ink-3">/{formaterNombre(p.total.max)}</span>
            </span>
          </div>
          <div className="grid gap-1">
            <span className="texte-meta text-ink-3">Compétences validées</span>
            <span className="chiffre-cle text-ink">
              {formaterNombre(p.total.validees)}
              <span className="text-ink-3">/{formaterNombre(p.total.total)}</span>
            </span>
          </div>
          <div className="grid content-start gap-1.5">
            <span className="texte-meta text-ink-3">Décision</span>
            <Etat ton={p.total.decision === "VALIDE" ? "succes" : p.total.decision === "NON_VALIDE" ? "attention" : "creux"}>{p.total.libelle}</Etat>
            {!p.total.complet ? (
              <span className="texte-meta text-ink-3">
                <span className="donnee">
                  {p.total.notes}/{p.total.criteres}
                </span>{" "}
                critères notés
              </span>
            ) : null}
          </div>
        </div>
        {!p.grilleFigee ? (
          <p className="texte-meta text-ink-3">Aucune note encore{FINE}: la grille montrée est la grille actuelle, elle sera copiée à la première note.</p>
        ) : null}
      </section>

      {p.competences.map((c) => (
        <section key={c.id} aria-labelledby={`competence-${c.id}`} className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 border-b border-line px-ligne py-3">
            <h2 id={`competence-${c.id}`} className="titre-carte min-w-0 flex-[1_1_16rem] text-ink">
              <span className="donnee mr-2 text-ink-3">{c.code}</span>
              {typographie(c.intitule)}
            </h2>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="texte-meta text-ink-3">
                <span className="donnee text-ink">
                  {c.score}/{c.max}
                </span>{" "}
                · seuil{INSECABLE}
                <span className="donnee">{c.seuil}</span>
              </span>
              <Etat ton={c.etat.ton}>{c.etat.texte}</Etat>
            </span>
          </header>
          <ol className="grid">
            {c.criteres.map((cr) => (
              <li
                key={cr.id}
                className="grid gap-1.5 border-t border-line px-ligne py-3 first:border-t-0 @min-[640px]:grid-cols-[minmax(0,1fr)_15rem] @min-[640px]:gap-x-6"
              >
                <div className="grid min-w-0 gap-1">
                  <p className="text-sm text-ink">{typographie(cr.texte)}</p>
                  {cr.observation ? <p className="text-sm whitespace-pre-line text-ink-2">{typographie(cr.observation)}</p> : null}
                </div>
                <div className="grid content-start gap-1 @min-[640px]:justify-items-end @min-[640px]:text-right">
                  {cr.valeur !== null ? (
                    <span className="text-sm text-ink">
                      <span className="donnee">{cr.valeur}</span> · {cr.libelle}
                    </span>
                  ) : (
                    <Etat ton="creux">Pas noté</Etat>
                  )}
                  {cr.par ? <span className="texte-meta text-ink-3">par {cr.par}</span> : null}
                  {cr.auto !== null ? (
                    <span className="texte-meta text-ink-3">
                      Auto-évaluation{FINE}: {cr.auto}
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section aria-labelledby="synthese" className={cn(cardVariants({ variant: "cadre" }), "grid gap-2 px-ligne py-4 dark:border-line-strong")}>
        <h2 id="synthese" className="titre-carte text-ink">
          Synthèse du jury
        </h2>
        {p.synthese ? (
          <p className="text-sm whitespace-pre-line text-ink-2">{typographie(p.synthese)}</p>
        ) : (
          <p className="texte-meta text-ink-3">Pas encore écrite.</p>
        )}
      </section>

      <section aria-labelledby="signatures" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-ligne py-3">
          <h2 id="signatures" className="titre-carte text-ink">
            Signatures
          </h2>
          {p.contenuEmpreinte ? (
            <span className="texte-meta text-ink-3">
              Contenu scellé · <span className="donnee">{p.contenuEmpreinte}</span>
            </span>
          ) : null}
        </header>
        <ul className="grid">
          {p.signatures.map((s) => (
            <li
              key={`${s.role}-${s.qui}`}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-ligne py-3 first:border-t-0"
            >
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm font-medium text-ink">{s.qui}</span>
                <span className="texte-meta text-ink-3">{s.role}</span>
              </span>
              {s.signeLe ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <Etat ton="succes" detail={s.signeLe}>
                    Signé
                  </Etat>
                  {s.empreinte ? <span className="donnee text-xs text-ink-3">{s.empreinte}</span> : null}
                </span>
              ) : (
                <Etat ton="creux">Pas encore signé</Etat>
              )}
            </li>
          ))}
        </ul>
      </section>

      {p.reouvertures.length ? (
        <section aria-labelledby="reouvertures" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          <h2 id="reouvertures" className="titre-carte border-b border-line px-ligne py-3 text-ink">
            Réouvertures
          </h2>
          <ul className="grid">
            {p.reouvertures.map((r) => (
              <li key={r.le + r.motif} className="grid gap-0.5 border-t border-line px-ligne py-3 first:border-t-0">
                <span className="texte-meta text-ink-3">
                  {r.le}
                  {r.par ? ` · ${r.par}` : ""}
                </span>
                <span className="text-sm whitespace-pre-line text-ink-2">{typographie(r.motif)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <RouvrirGrille passageId={p.id} candidat={p.candidat} signees={signees} ouvert={rouvrir} setOuvert={setRouvrir} />
    </>
  );
}

function RouvrirGrille({
  passageId,
  candidat,
  signees,
  ouvert,
  setOuvert,
}: {
  passageId: string;
  candidat: string;
  signees: number;
  ouvert: boolean;
  setOuvert: (o: boolean) => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<{ motif: string }>({ resolver: zodResolver(formulaireReouvertureSchema), defaultValues: { motif: "" } });
  const { errors, isSubmitting } = form.formState;
  const motif = useWatch({ control: form.control, name: "motif" });

  async function envoyer(v: { motif: string }) {
    setErreurServeur(null);
    try {
      const r = await rouvrirPassageAction({ passageId, motif: v.motif });
      if (!r.ok) return setErreurServeur(r.erreur);
      setOuvert(false);
      form.reset();
      toast.success(
        `Grille rouverte${FINE}: ${r.donnees.signaturesEffacees > 1 ? `${r.donnees.signaturesEffacees} signatures effacées` : "signature effacée"}.`,
      );
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur("L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.");
    }
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (isSubmitting) return details.cancel();
        setOuvert(o);
      }}
    >
      <AlertDialogContent>
        <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <LockOpen strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Rouvrir la grille {deNom(candidat)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {signees > 1 ? `Les ${signees} signatures sont effacées` : "La signature est effacée"} et le résultat redevient provisoire{FINE}: jurés et
              candidat devront signer de nouveau. Les notes restent. Le motif et les anciennes empreintes sont gardés au journal du candidat.
            </AlertDialogDescription>
            <Field invalid={errors.motif ? true : undefined} className="gap-1.5">
              <FieldLabel>Motif</FieldLabel>
              <Textarea rows={3} {...form.register("motif")} />
              <FieldError match>{errors.motif?.message}</FieldError>
            </Field>
            {erreurServeur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreurServeur}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" type="button" />} disabled={isSubmitting}>
              Annuler
            </AlertDialogClose>
            <Button type="submit" variant="destructive" chargement={isSubmitting} disabled={motif.trim().length < 10}>
              <LockOpen strokeWidth={1.75} aria-hidden="true" />
              Rouvrir la grille
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Squelette de la page d'un passage, aux mesures de la page servie
export function SquelettePassage() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement du passage…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className={cn(cardVariants({ variant: "cadre" }), "grid gap-4 px-ligne py-4")}>
          <Skeleton className="h-4 w-64 max-w-full" />
          <div className="grid gap-3 @min-[640px]:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-28" />
            ))}
          </div>
        </div>
        {[0, 1].map((i) => (
          <div key={i} className={cn(cardVariants({ variant: "cadre" }), "grid")}>
            <Skeleton className="m-4 h-5 w-72 max-w-full" />
            {[0, 1, 2].map((j) => (
              <div key={j} className="grid gap-2 border-t border-line px-ligne py-3">
                <Skeleton className="h-4 w-full max-w-xl" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
