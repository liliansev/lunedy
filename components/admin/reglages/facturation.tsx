"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, Info, Unlink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { choisirCompte, delierOutil, relierOutil } from "@/app/(admin)/admin/reglages/facturation/actions";
import { Button, Input } from "@/components/admin/controles";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { type CompteBancaire, FICHES, type Outil, OUTILS_PROPOSES } from "@/lib/facturation/outils";
import { FINE } from "@/lib/typographie";
import { type RelierEntree, relierSchema } from "@/lib/validations/facturation";

const CHOIX = OUTILS_PROPOSES.map((value) => ({ value, label: FICHES[value].nom }));

function SansSessions() {
  return (
    <Alert variant="info">
      <Info strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>
        Les brouillons se créent depuis une session de formation, et les sessions sont coupées sur votre espace. Allumez Qualiopi dans l’onglet Fonctions.
      </AlertDescription>
    </Alert>
  );
}

function LienExterne({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm">
      {children}
      <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only">(nouvel onglet)</span>
    </a>
  );
}

// Aucun outil relié : choisir l'outil, coller sa clé. Elle n'est gardée (chiffrée) que si l'outil l'accepte.
export function RelierFacturation({ sessions }: { sessions: boolean }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<RelierEntree>({ resolver: zodResolver(relierSchema), defaultValues: { outil: OUTILS_PROPOSES[0], identifiant: "", cle: "" } });
  const { errors, isSubmitting } = form.formState;
  const fiche = FICHES[useWatch({ control: form.control, name: "outil" })];

  async function envoyer(v: RelierEntree) {
    setErreurServeur(null);
    try {
      const r = await relierOutil(v);
      if (!r.ok) return setErreurServeur(r.erreur);
      toast.success(`${FICHES[v.outil].nom} est relié${FINE}: ${r.donnees.compteNom}.`);
      router.refresh();
    } catch (e) {
      setErreurServeur(echecAction("réglages, outil de facturation", e));
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-5 px-4 py-4">
      <p className="max-w-texte text-sm text-pretty text-ink-2">
        {`Lunedy prépare vos factures en brouillon dans ${CHOIX.length > 1 ? "votre outil" : fiche.nom}. Vous les vérifiez, les validez et les envoyez là-bas.`}
      </p>
      {sessions ? null : <SansSessions />}
      {CHOIX.length > 1 ? (
        <Field className="gap-1.5">
          <FieldLabel>Outil</FieldLabel>
          <Controller
            control={form.control}
            name="outil"
            render={({ field }) => (
              <Select
                items={CHOIX}
                value={field.value}
                onValueChange={(v) => {
                  if (!v) return;
                  field.onChange(v);
                  form.resetField("identifiant");
                  form.resetField("cle");
                  setErreurServeur(null);
                }}
              >
                <SelectTrigger className="max-w-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHOIX.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
      ) : null}
      <div className="grid max-w-md gap-2">
        <p className="text-sm text-pretty text-ink-2">{fiche.chemin}</p>
        <p className="text-sm text-pretty text-ink-2">{fiche.portee}</p>
        <LienExterne href={fiche.aide}>Voir la marche à suivre</LienExterne>
      </div>
      {fiche.identifiant ? (
        <Field invalid={errors.identifiant ? true : undefined} className="gap-1.5">
          <FieldLabel>{fiche.identifiant}</FieldLabel>
          <Input autoComplete="off" spellCheck={false} className="max-w-md" {...form.register("identifiant")} />
          <FieldError match>{errors.identifiant?.message}</FieldError>
        </Field>
      ) : null}
      <Field invalid={errors.cle ? true : undefined} className="gap-1.5">
        <FieldLabel>{fiche.cle}</FieldLabel>
        <Input type="password" autoComplete="off" spellCheck={false} className="max-w-md" {...form.register("cle")} />
        <FieldError match>{errors.cle?.message}</FieldError>
      </Field>
      {erreurServeur ? (
        <Alert variant="erreur" className="max-w-md">
          {erreurServeur}
        </Alert>
      ) : null}
      <div>
        <Button type="submit" chargement={isSubmitting}>
          Relier mon compte
        </Button>
      </div>
    </form>
  );
}

const ibanCourt = (iban: string) => `${iban.slice(0, 4)} … ${iban.slice(-4)}`;

// Outil relié : le compte, le compte bancaire écrit sur les factures (Qonto), délier
export function CompteFacturation({
  outil,
  nom,
  comptes,
  iban,
  sessions,
}: {
  outil: Outil;
  nom: string;
  comptes: CompteBancaire[];
  iban: string | null;
  sessions: boolean;
}) {
  const router = useRouter();
  const fiche = FICHES[outil];
  const [delier, setDelier] = useState(false);
  const [enCours, demarrer] = useTransition();
  const choix = comptes.map((c) => ({ value: c.iban, label: `${c.nom} (${ibanCourt(c.iban)})` }));

  function changerCompte(valeur: string) {
    demarrer(async () => {
      try {
        const r = await choisirCompte({ iban: valeur });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success("Compte enregistré.");
        router.refresh();
      } catch (e) {
        toast.error(echecAction("réglages, compte bancaire des factures", e));
      }
    });
  }

  // La promesse garde la fenêtre ouverte, un échec aussi
  async function confirmer() {
    const r = await delierOutil().catch((e: unknown) => ({ ok: false as const, erreur: echecAction("réglages, outil de facturation", e) }));
    if (!r.ok) {
      toast.error(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success(`${fiche.nom} n’est plus relié.`);
    router.refresh();
  }

  return (
    <div className="grid gap-5 px-4 py-4">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">{nom}</p>
          <Badge variant="valide">{`Relié à ${fiche.nom}`}</Badge>
        </div>
        <p className="max-w-texte text-sm text-pretty text-ink-2">
          {`Vos brouillons partent chez ${fiche.nom} depuis l’onglet Facturation de chaque session.`}
        </p>
        <LienExterne href={fiche.accueil}>{`Ouvrir ${fiche.nom}`}</LienExterne>
      </div>
      {sessions ? null : <SansSessions />}
      {choix.length > 1 ? (
        <Field className="gap-1.5">
          <FieldLabel>Compte qui reçoit les virements</FieldLabel>
          <Select items={choix} value={iban ?? ""} onValueChange={(v) => v && changerCompte(v)} disabled={enCours}>
            <SelectTrigger className="max-w-md">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choix.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>Son IBAN est écrit sur les factures.</FieldDescription>
        </Field>
      ) : null}
      <div>
        <Button variant="outline" onClick={() => setDelier(true)} disabled={enCours}>
          <Unlink strokeWidth={1.75} aria-hidden="true" />
          Délier
        </Button>
      </div>
      <AlertDialog open={delier} onOpenChange={setDelier}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Unlink strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>{`Délier ${fiche.nom}${FINE}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {`Lunedy efface votre clé et ne crée plus de brouillon. Vos factures restent chez ${fiche.nom}, où vous pouvez aussi supprimer la clé.`}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={confirmer} render={<Button variant="destructive" />}>
              Délier
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
