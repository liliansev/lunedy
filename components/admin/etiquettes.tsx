"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, CircleAlert, MoreHorizontal, Pencil, Plus, Trash2, Users, Workflow } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { archiverTagAction, creerTagAction, recolorerTagAction, renommerTagAction, supprimerTagAction, usageTagAction } from "@/app/(admin)/admin/tags/actions";
import { Button, Input } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Skeleton } from "@/components/ui/skeleton";
import { FINE, guillemets, nomCite } from "@/lib/typographie";
import { adresseEleves } from "@/lib/validations/eleves";
import { nomEtiquette } from "@/lib/validations/etiquettes";
import { COULEURS_TAG, type CouleurTagChoisie, LIBELLE_COULEUR } from "@/lib/validations/tags";

// Page des tags (/admin/tags) : pastille de couleur, « Nouveau tag » en tête de page, menu de chaque ligne (renommer, voir les membres,
// archiver, supprimer). Mêmes gestes que la page des groupes d'accès (components/admin/tags.tsx), sans formations.

const ERREUR_RESEAU = "L’enregistrement n’a pas abouti. Vérifiez votre connexion puis réessayez.";
const VARIABLE: Record<CouleurTagChoisie, string> = {
  SARCELLE: "var(--tag-sarcelle)",
  ORANGE: "var(--tag-orange)",
  BLEU: "var(--tag-bleu)",
  ROSE: "var(--tag-rose)",
  OLIVE: "var(--tag-olive)",
  VIOLET: "var(--tag-violet)",
};
const teinte = (c: CouleurTagChoisie) => ({ "--tag": VARIABLE[c] }) as React.CSSProperties;

type EtiquetteLigne = { id: string; nom: string; couleur: CouleurTagChoisie };

// « Nouveau tag » dans l'en-tête de la page (2026-11-13, à la place du champ de création en pied de liste, comme les
// groupes d'accès) : la fenêtre du tag, vide, avec la prochaine teinte libre.
export function BoutonNouveauTag({ couleur }: { couleur: CouleurTagChoisie }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        Nouveau tag
      </BoutonEntete>
      <FenetreTagNom couleur={couleur} ouvert={ouvert} onOuvertChange={setOuvert} />
    </>
  );
}

type AutoUsage = { id: string; nom: string | null; libelle: string };
type Usage = { nom: string; membres: number; declenche: AutoUsage[]; desactivees: AutoUsage[]; modifiees: AutoUsage[] };

// Menu « … » d'une ligne : modifier (nom et couleur), voir ses membres et ses automatisations, archiver ou désarchiver, supprimer (confirmation qui dit ce qui
// se passe, lue à l'ouverture : aucun accès retiré, automatisations supprimées ou désactivées).
export function ActionsEtiquette({ etiquette, archive }: { etiquette: EtiquetteLigne; archive: boolean }) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function basculerArchive() {
    demarrer(async () => {
      try {
        const r = await archiverTagAction({ id: etiquette.id, archive: !archive });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(
          archive
            ? `Tag ${guillemets(etiquette.nom)} désarchivé.`
            : `Tag ${guillemets(etiquette.nom)} archivé${FINE}: il n’est plus proposé, ceux qui l’ont le gardent et ses automatisations continuent.`,
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  function ouvrirSuppression() {
    setErreur(null);
    setUsage(null);
    setConfirmer(true);
    demarrer(async () => {
      try {
        const r = await usageTagAction({ id: etiquette.id });
        if (!r.ok) return setErreur(r.erreur);
        setUsage(r.donnees);
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }

  // Action du bouton de l'alerte : la promesse la garde ouverte, un échec la laisse ouverte avec son message.
  async function supprimer() {
    setErreur(null);
    let r: Awaited<ReturnType<typeof supprimerTagAction>>;
    try {
      r = await supprimerTagAction({ id: etiquette.id });
    } catch (e) {
      console.error(e);
      setErreur(ERREUR_RESEAU);
      throw e;
    }
    if (!r.ok) {
      setErreur(r.erreur);
      router.refresh();
      throw new Error(r.erreur);
    }
    toast.success(r.donnees.resume);
    router.refresh();
  }

  // Une automatisation sans nom se dit par son déclencheur et sa source (libellé, qui contient déjà ses guillemets).
  const nomAuto = (a: AutoUsage) => (a.nom ? guillemets(a.nom) : a.libelle);

  return (
    <>
      <Menu>
        <MenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour le tag ${guillemets(etiquette.nom)}`} aria-busy={enCours || undefined} />}
        >
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-56">
          <MenuItem onSelect={() => setModifier(true)}>
            <MenuItemIcon>
              <Pencil strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier
          </MenuItem>
          <MenuItem render={<Link href={adresseEleves({ etiquette: etiquette.id })} />}>
            <MenuItemIcon>
              <Users strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Voir ses membres
          </MenuItem>
          <MenuItem render={<Link href={adresseAutomatisations(etiquette.id)} />}>
            <MenuItemIcon>
              <Workflow strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Ses automatisations
          </MenuItem>
          <MenuItem onSelect={basculerArchive}>
            <MenuItemIcon>
              {archive ? <ArchiveRestore strokeWidth={1.75} aria-hidden="true" /> : <Archive strokeWidth={1.75} aria-hidden="true" />}
            </MenuItemIcon>
            {archive ? "Désarchiver" : "Archiver"}
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={ouvrirSuppression}>
            <MenuItemIcon>
              <MenuItemIcon>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
            </MenuItemIcon>
            Supprimer
          </MenuItem>
        </MenuContent>
      </Menu>

      <FenetreTagNom etiquette={etiquette} couleur={etiquette.couleur} ouvert={modifier} onOuvertChange={setModifier} />

      <AlertDialog open={confirmer} onOpenChange={(ouvert) => setConfirmer(ouvert)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer le tag {guillemets(etiquette.nom)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            {usage ? (
              <AlertDialogDescription render={<div />} className="grid gap-2">
                <p>
                  {usage.membres
                    ? `Il disparaît de ${usage.membres} membre${usage.membres > 1 ? "s" : ""}, sans rien déclencher.`
                    : "Aucun membre ne le porte."}{" "}
                  <b className="font-semibold text-ink">Aucun accès n’est retiré</b>
                  {FINE}: les groupes d’accès qu’il avait donnés restent ouverts jusqu’à leur fin, ou jusqu’à un retrait à la main.
                </p>
                {usage.declenche.length ? (
                  <p>
                    {usage.declenche.length > 1
                      ? `Les ${usage.declenche.length} automatisations qu’il déclenche sont supprimées`
                      : "L’automatisation qu’il déclenche est supprimée"}{" "}
                    avec lui{FINE}: {usage.declenche.map(nomAuto).join(`${FINE}; `)}.
                  </p>
                ) : null}
                {usage.desactivees.length ? (
                  <p>
                    {usage.desactivees.length > 1
                      ? `${usage.desactivees.length} automatisations deviennent incomplètes et sont désactivées`
                      : "Une automatisation devient incomplète et est désactivée"}
                    , à revoir
                    {FINE}: {usage.desactivees.map(nomAuto).join(`${FINE}; `)}.
                  </p>
                ) : null}
                {usage.modifiees.length ? (
                  <p>
                    Il sort {usage.modifiees.length > 1 ? `de ${usage.modifiees.length} autres automatisations` : "d’une autre automatisation"} (audience,
                    étapes), qui continuent sans lui.
                  </p>
                ) : null}
              </AlertDialogDescription>
            ) : erreur ? null : (
              <div className="grid gap-2" aria-busy="true">
                <p className="sr-only" role="status">
                  Lecture de ce que la suppression emporte…
                </p>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            )}
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={supprimer} disabled={!usage} render={<Button variant="destructive" />}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer le tag
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Les automatisations qui se servent d'un tag : la liste des automatisations filtrée par `?etiquette=<id>` (même nom de
// paramètre que la liste des élèves ; le filtre est à poser côté automatisations).
const adresseAutomatisations = (etiquetteId: string) => `/admin/automatisations?etiquette=${encodeURIComponent(etiquetteId)}`;

const modifierSchema = z.object({ nom: nomEtiquette, couleur: z.enum(COULEURS_TAG) });
type Modification = z.input<typeof modifierSchema>;

// Fenêtre d'un tag : création (sans `etiquette`) ou modification de son nom et de sa couleur.
function FenetreTagNom({
  etiquette,
  couleur,
  ouvert,
  onOuvertChange,
}: {
  etiquette?: EtiquetteLigne;
  couleur: CouleurTagChoisie;
  ouvert: boolean;
  onOuvertChange: (o: boolean) => void;
}) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(v, details) => (!v && enEnvoi.current ? details.cancel() : onOuvertChange(v))}>
      <DialogContent>
        <FormulaireTagNom
          etiquette={etiquette}
          couleur={couleur}
          verrouiller={(v) => {
            enEnvoi.current = v;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

// Nom et couleur d'un tag, comme la fenêtre d'un groupe d'accès. En modification, seul ce qui a changé s'enregistre.
function FormulaireTagNom({
  etiquette,
  couleur,
  verrouiller,
  fermer,
}: {
  etiquette?: EtiquetteLigne;
  couleur: CouleurTagChoisie;
  verrouiller: (v: boolean) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<Modification>({ resolver: zodResolver(modifierSchema), defaultValues: { nom: etiquette?.nom ?? "", couleur } });
  const { errors, isSubmitting, isDirty } = form.formState;

  async function envoyer({ nom, couleur: choisie }: Modification) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      if (!etiquette) {
        const r = await creerTagAction({ nom, couleur: choisie });
        if (!r.ok) return setErreurServeur(r.erreur);
        fermer();
        toast.success(`Tag ${guillemets(r.donnees.nom)} créé. Posez-le depuis la fiche d’un élève ou la liste des élèves.`);
        router.refresh();
        return;
      }
      if (nom.trim() !== etiquette.nom) {
        const r = await renommerTagAction({ id: etiquette.id, nom });
        if (!r.ok) return setErreurServeur(r.erreur);
      }
      if (choisie !== etiquette.couleur) {
        const r = await recolorerTagAction({ id: etiquette.id, couleur: choisie });
        if (!r.ok) return setErreurServeur(r.erreur);
      }
      fermer();
      toast.success(`Tag ${guillemets(nom.trim())} enregistré.`);
      router.refresh();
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
        <DialogTitle>{etiquette ? <>Modifier {nomCite(etiquette.nom)}</> : "Nouveau tag"}</DialogTitle>
        {etiquette ? <DialogDescription>Le nom change partout, fiches comprises</DialogDescription> : null}
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom</FieldLabel>
          <Input
            autoComplete="off"
            placeholder={etiquette ? undefined : "Promotion, intérêt ou statut"}
            {...form.register("nom", { onChange: () => setErreurServeur(null) })}
          />
          {/* L'API d'accès retrouve un tag par son nom : un appel avec l'ancien nom en créerait un nouveau. */}
          {etiquette ? <FieldDescription>Changez-le aussi dans l’automatisation de vente</FieldDescription> : null}
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <fieldset className="grid min-w-0 gap-2">
          <legend className="texte-meta mb-1 font-semibold">Couleur</legend>
          <Controller
            control={form.control}
            name="couleur"
            render={({ field }) => (
              <RadioGroup<CouleurTagChoisie>
                value={field.value}
                onValueChange={(v) => v && field.onChange(v)}
                aria-label="Couleur du tag"
                className="flex w-auto gap-3.5 px-1.5"
              >
                {COULEURS_TAG.map((c) => (
                  <Radio
                    key={c}
                    value={c}
                    aria-label={LIBELLE_COULEUR[c]}
                    title={LIBELLE_COULEUR[c]}
                    style={teinte(c)}
                    className="border-0 bg-(--tag) [--anneau-decalage:5px] data-[checked]:border-0 data-[checked]:shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--tag)]"
                  />
                ))}
              </RadioGroup>
            )}
          />
        </fieldset>
        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting} disabled={Boolean(etiquette) && !isDirty}>
          {etiquette ? "Enregistrer" : "Créer le tag"}
        </Button>
      </DialogFooter>
    </form>
  );
}
