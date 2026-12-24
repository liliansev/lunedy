"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Copy, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { creerBrouillonAction, dupliquerAutomatisationAction, supprimerAutomatisationAction } from "@/app/(admin)/admin/automatisations/actions";
import { Button, Input } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { ERREUR_RESEAU } from "@/components/admin/workflow/commun";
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
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Field, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { FINE } from "@/lib/typographie";
import { type CreerAutomatisationInput, creerAutomatisationSchema, NOM_MAX } from "@/lib/validations/automatisations";

// Boutons de la liste des automatisations (/admin/automatisations) et de la toile : « Nouvelle automatisation » (le nom
// dans une fenêtre, puis la toile du brouillon), « Dupliquer » et « Supprimer » (une seule fenêtre de confirmation,
// partagée par la liste et la toile).

// « Nouvelle automatisation » : rien n'est créé avant « Créer » (un clic de travers ne laisse pas de brouillon orphelin).
// `enTete` : l'action de l'en-tête de page (bouton icône de 44 px au téléphone) ; sinon le bouton de l'état vide.
export function NouvelleAutomatisation({ enTete = false }: { enTete?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const enEnvoi = useRef(false);
  return (
    <>
      {enTete ? (
        <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
          Nouvelle automatisation
        </BoutonEntete>
      ) : (
        <Button onClick={() => setOuvert(true)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Nouvelle automatisation
        </Button>
      )}
      <Dialog open={ouvert} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : setOuvert(valeur))}>
        <DialogContent>
          <FormulaireNouvelleAutomatisation
            verrouiller={(valeur) => {
              enEnvoi.current = valeur;
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireNouvelleAutomatisation({ verrouiller }: { verrouiller: (enEnvoi: boolean) => void }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<CreerAutomatisationInput>({ resolver: zodResolver(creerAutomatisationSchema), defaultValues: { nom: "" } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: CreerAutomatisationInput) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = await creerBrouillonAction(v);
      if (!r.ok) {
        if ("champ" in r && r.champ === "nom") return form.setError("nom", { message: r.erreur }, { shouldFocus: true });
        return setErreurServeur(r.erreur);
      }
      router.push(`/admin/automatisations/${r.donnees.id}`);
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouvelle automatisation</DialogTitle>
        <DialogDescription>Le reste se règle ensuite, sur la toile</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom</FieldLabel>
          <Input
            autoComplete="off"
            maxLength={NOM_MAX}
            placeholder="Nom de l’automatisation"
            {...form.register("nom", { onChange: () => setErreurServeur(null) })}
          />
          <FieldExemple>Bienvenue dans la formation</FieldExemple>
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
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
          Créer l’automatisation
        </Button>
      </DialogFooter>
    </form>
  );
}

// « Dupliquer » : une copie inactive, ouverte aussitôt sur sa toile. `cite` : le nom entre guillemets, ou le libellé.
export function useDupliquerAutomatisation(id: string, cite: string) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  function dupliquer() {
    demarrer(async () => {
      try {
        const r = await dupliquerAutomatisationAction({ id });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(`Copie de ${cite} créée, inactive.`, { description: "Vérifiez-la, puis activez-la." });
        router.push(`/admin/automatisations/${r.donnees.id}`);
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }
  return { dupliquer, enCours };
}

// Confirmation de suppression, la même dans la liste et sur la toile. `apres` : « liste » revient à la liste (depuis la
// toile, qui n'existe plus), « rafraichir » relit la liste.
export function FenetreSupprimerAutomatisation({
  id,
  cite,
  membresEnCours,
  ouvert,
  fermer,
  apres,
}: {
  id: string;
  cite: string;
  membresEnCours: number;
  ouvert: boolean;
  fermer: () => void;
  apres: "liste" | "rafraichir";
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  function supprimer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await supprimerAutomatisationAction({ id });
        if (!r.ok) {
          setErreur(r.erreur);
          return router.refresh();
        }
        toast.success(`Automatisation ${cite} supprimée.`);
        if (apres === "liste") return router.push("/admin/automatisations");
        fermer();
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }
  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (o) return;
        if (enCours) return details.cancel();
        fermer();
        setErreur(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Supprimer l’automatisation {cite}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            Ses étapes et son historique partent avec elle
            {membresEnCours ? `${FINE}; ${membresEnCours > 1 ? `les ${membresEnCours} membres en route s’arrêtent` : "le membre en route s’arrête"}` : ""}. Les
            accès et les tags déjà donnés restent. Pour seulement l’arrêter un temps, mettez-la en pause.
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
  );
}

// Menu « … » d'une automatisation (ligne de la liste, barre de la toile) : Dupliquer, Supprimer.
export function MenuAutomatisation({
  id,
  cite,
  membresEnCours,
  apres,
  className,
}: {
  id: string;
  cite: string;
  membresEnCours: number;
  apres: "liste" | "rafraichir";
  className?: string;
}) {
  const [confirmer, setConfirmer] = useState(false);
  const { dupliquer, enCours } = useDupliquerAutomatisation(id, cite);
  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <Button variant="ghost" size="icon" aria-label={`Actions pour l’automatisation ${cite}`} aria-busy={enCours || undefined} className={className} />
          }
        >
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-52">
          <MenuItem disabled={enCours} onSelect={dupliquer}>
            <MenuItemIcon>
              <Copy strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Dupliquer
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setConfirmer(true)}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer…
          </MenuItem>
        </MenuContent>
      </Menu>
      <FenetreSupprimerAutomatisation id={id} cite={cite} membresEnCours={membresEnCours} ouvert={confirmer} fermer={() => setConfirmer(false)} apres={apres} />
    </>
  );
}
