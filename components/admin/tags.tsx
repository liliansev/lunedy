"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, ArrowRight, CircleAlert, ListPlus, MoreHorizontal, Pencil, Plus, ShoppingBag, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { archiverTag, creerTag, modifierTag, supprimerTag, usageGroupe } from "@/app/(admin)/admin/groupes/actions";
import { Tag } from "@/components/tag";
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
import { Button, Input } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { CLE_TAG_LAB } from "@/lib/validations/acces";
import { adresseEleves } from "@/lib/validations/eleves";
import { COULEURS_TAG, type CouleurTagChoisie, LIBELLE_COULEUR, tagSchema, type TagInput } from "@/lib/validations/tags";

type AutoLiee = { id: string; nom: string | null; libelle: string };
type UsageGroupe = { supprimees: AutoLiee[]; desactivees: AutoLiee[]; modifiees: AutoLiee[] };
// Une automatisation sans nom se dit par son déclencheur et sa source (libellé, qui contient déjà ses guillemets).
const nomAuto = (a: AutoLiee) => (a.nom ? guillemets(a.nom) : a.libelle);

export type FormationRattachable = { id: string; titre: string; statut: "BROUILLON" | "PUBLIEE" };
// Ce que la fenêtre connaît d'un groupe d'accès existant (modèle `Tag`, nom historique) ; `autres` : les autres groupes, pour dire qui porte déjà une couleur.
// `offres` : les offres qui le donnent (la vente vit sur elles, lib/offres.ts).
export type TagModifiable = {
  id: string;
  cle: string;
  nom: string;
  couleur: CouleurTagChoisie;
  formations: string[];
  offres: { id: string; nom: string; archiveeLe: Date | null }[];
};
type AutreTag = { id: string; nom: string; couleur: CouleurTagChoisie };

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

// Page des groupes d'accès : le groupe qu'on vient de créer s'éclaire en voile jaune, le temps de le repérer. `produitLab` : le produit
// Stripe du Lab, nommé dans sa fenêtre (son abonnement d'origine, qu'aucune offre ne remplace).
type Contexte = { nouveau: string | null; signaler: (cle: string) => void; produitLab: string | null };
const ContexteTags = createContext<Contexte | null>(null);

export function FournisseurTags({ produitLab, children }: { produitLab: string | null; children: ReactNode }) {
  const [nouveau, setNouveau] = useState<string | null>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  const signaler = (cle: string) => {
    clearTimeout(minuterie.current);
    setNouveau(cle);
    minuterie.current = setTimeout(() => setNouveau(null), 4_000);
  };
  return <ContexteTags.Provider value={{ nouveau, signaler, produitLab }}>{children}</ContexteTags.Provider>;
}

export function LigneTag({ cle, className, children }: { cle: string; className?: string; children: ReactNode }) {
  const nouveau = useContext(ContexteTags)?.nouveau === cle;
  return <li className={cn(className, nouveau && "animate-eclairer motion-reduce:animate-none motion-reduce:bg-accent-soft")}>{children}</li>;
}

// « Nouveau groupe » dans l'en-tête de la page (2026-11-13, à la place du champ de création en pied de liste, sous l'écran
// sur ordinateur) : la fenêtre du groupe, vide, avec la prochaine teinte (la première libre, sinon la moins portée) ;
// nom, couleur et formations ouvertes se choisissent d'un coup.
export function BoutonNouveauGroupe({ couleur, formations, autres }: { couleur: CouleurTagChoisie; formations: FormationRattachable[]; autres: AutreTag[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        Nouveau groupe
      </BoutonEntete>
      <FenetreTag ouvert={ouvert} onOuvertChange={setOuvert} formations={formations} autres={autres} initial={{ nom: "", couleur, formations: [] }} />
    </>
  );
}

// Groupe qui n'ouvre encore rien : un lien vers la fenêtre, à l'endroit où l'on lit « Aucune formation ».
export function BoutonFormationsTag({ tag, formations, autres }: { tag: TagModifiable; formations: FormationRattachable[]; autres: AutreTag[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="-my-1.5 -ml-1.5" onClick={() => setOuvert(true)}>
        <ListPlus strokeWidth={1.75} aria-hidden="true" />
        Choisir les formations
      </Button>
      <FenetreTag ouvert={ouvert} onOuvertChange={setOuvert} formations={formations} autres={autres} existant={tag} initial={tag} />
    </>
  );
}

// « Modifier » dans l'en-tête de la page d'un groupe : la même fenêtre que le menu de la liste (nom, couleur, formations
// ouvertes), sans revenir à la liste.
export function BoutonModifierGroupe({ tag, formations, autres }: { tag: TagModifiable; formations: FormationRattachable[]; autres: AutreTag[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      {/* Libellé gardé au téléphone (2026-11-13) : seule action en bouton, le reste dans le menu « … » de l'en-tête */}
      <Button variant="outline" className="@max-[560px]:h-11" onClick={() => setOuvert(true)}>
        <Pencil strokeWidth={1.75} aria-hidden="true" />
        Modifier
      </Button>
      <FenetreTag ouvert={ouvert} onOuvertChange={setOuvert} formations={formations} autres={autres} existant={tag} initial={tag} />
    </>
  );
}

// Menu « … » d'une ligne : modifier, ouvrir sa page, voir ses élèves, archiver ou désarchiver (jamais le Lab), supprimer
// (seulement un tag jamais donné, sans événement ni offre). `ouvrir` : fenêtre ouverte dès l'arrivée sur la page
// (/admin/groupes?tag=<clé>).
export function ActionsTag({
  tag,
  formations,
  autres,
  supprimable,
  archive,
  ouvrir,
}: {
  tag: TagModifiable;
  formations: FormationRattachable[];
  autres: AutreTag[];
  supprimable: boolean;
  archive: boolean;
  ouvrir?: boolean;
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(ouvrir ?? false);
  const [confirmer, setConfirmer] = useState(false);
  const [erreurSuppression, setErreurSuppression] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageGroupe | null>(null);
  const [enCours, demarrer] = useTransition();

  // Ce que la suppression emporterait côté automatisations, lu à l'ouverture de la confirmation.
  function ouvrirSuppression() {
    setErreurSuppression(null);
    setUsage(null);
    setConfirmer(true);
    usageGroupe({ id: tag.id })
      .then((r) => (r.ok ? setUsage(r.donnees) : setErreurSuppression(r.erreur)))
      .catch((e: unknown) => {
        console.error(e);
        setErreurSuppression("Les automatisations de ce groupe n’ont pas pu être lues. Réessayez.");
      });
  }

  // Archiver : le groupe sort des choix de l'admin. Les offres actives qui le donnent continuent de le donner : le toast le dit.
  function basculerArchive() {
    demarrer(async () => {
      try {
        const r = await archiverTag({ id: tag.id, archive: !archive });
        if (!r.ok) return void toast.error(r.erreur);
        const { nom, offres } = r.donnees;
        if (archive) toast.success(`Groupe d’accès ${guillemets(nom)} désarchivé.`);
        else
          toast.success(`Groupe d’accès ${guillemets(nom)} archivé${FINE}: il n’est plus proposé dans les choix de l’admin.`, {
            description: offres.length
              ? `${offres.length > 1 ? "Les offres" : "L’offre"} ${offres.map((o) => guillemets(o)).join(", ")} le ${offres.length > 1 ? "donnent" : "donne"} toujours à chaque achat.`
              : "Ceux qui l’ont gardent leur accès.",
          });
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error("Le changement n’a pas abouti. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  // Action du bouton de l'alerte : la promesse la garde ouverte, un échec la laisse ouverte avec son message.
  async function supprimer() {
    setErreurSuppression(null);
    let r: Awaited<ReturnType<typeof supprimerTag>>;
    try {
      r = await supprimerTag({ id: tag.id });
    } catch (erreur) {
      console.error(erreur);
      setErreurSuppression("La suppression n’a pas abouti. Vérifiez votre connexion puis réessayez.");
      throw erreur;
    }
    if (!r.ok) {
      // Le refus vient souvent d'un changement fait ailleurs (groupe donné, supprimé) : la liste se remet à jour.
      setErreurSuppression(r.erreur);
      router.refresh();
      throw new Error(r.erreur);
    }
    const { nom, automatisationsSupprimees: s, automatisationsDesactivees: d } = r.donnees;
    toast.success(`Groupe d’accès ${guillemets(nom)} supprimé.`, {
      description:
        [s ? `${s} automatisation${s > 1 ? "s supprimées" : " supprimée"}` : "", d ? `${d} désactivée${d > 1 ? "s" : ""}, sans autre cible` : ""]
          .filter(Boolean)
          .join(", ") || undefined,
    });
    router.refresh();
  }

  return (
    <>
      <Menu>
        <MenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour le groupe ${guillemets(tag.nom)}`} aria-busy={enCours || undefined} />}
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
          <MenuItem render={<Link href={adresseEleves({ tag: tag.cle })} />}>
            <MenuItemIcon>
              <Users strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Voir ses élèves
          </MenuItem>
          {tag.cle === CLE_TAG_LAB ? null : (
            <MenuItem onSelect={basculerArchive}>
              <MenuItemIcon>
                {archive ? <ArchiveRestore strokeWidth={1.75} aria-hidden="true" /> : <Archive strokeWidth={1.75} aria-hidden="true" />}
              </MenuItemIcon>
              {archive ? "Désarchiver" : "Archiver"}
            </MenuItem>
          )}
          {supprimable ? (
            <>
              <MenuSeparator />
              <MenuItem destructive onSelect={ouvrirSuppression}>
                <MenuItemIcon>
                  <MenuItemIcon>
                    <Trash2 strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                </MenuItemIcon>
                Supprimer
              </MenuItem>
            </>
          ) : null}
        </MenuContent>
      </Menu>

      <FenetreTag
        ouvert={modifier}
        onOuvertChange={(ouvert) => {
          setModifier(ouvert);
          // Fermée, la fenêtre ouverte par l'adresse ne se rouvre pas au rafraîchissement (sans aller-retour serveur).
          if (!ouvert && ouvrir) window.history.replaceState(null, "", window.location.pathname);
        }}
        formations={formations}
        autres={autres}
        existant={tag}
        initial={tag}
      />

      <AlertDialog
        open={confirmer}
        onOpenChange={(ouvert) => {
          setConfirmer(ouvert);
          setErreurSuppression(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer le groupe d’accès {guillemets(tag.nom)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Aucun élève ne l’a jamais reçu. Les formations qu’il ouvrait restent en place, avec leurs autres groupes d’accès.
            </AlertDialogDescription>
            {usage && (usage.supprimees.length || usage.desactivees.length || usage.modifiees.length) ? (
              <div className="grid gap-1.5 text-[0.9375rem] text-ink-2">
                {usage.supprimees.length ? (
                  <p>
                    {usage.supprimees.length > 1
                      ? `Les ${usage.supprimees.length} automatisations qui partent de lui sont supprimées`
                      : "L’automatisation qui part de lui est supprimée"}
                    {FINE}: {usage.supprimees.map(nomAuto).join(`${FINE}; `)}.
                  </p>
                ) : null}
                {usage.desactivees.length ? (
                  <p>
                    {usage.desactivees.length > 1 ? "Désactivées, devenues incomplètes" : "Désactivée, devenue incomplète"}
                    {FINE}: {usage.desactivees.map(nomAuto).join(`${FINE}; `)}.
                  </p>
                ) : null}
                {usage.modifiees.length ? (
                  <p>
                    Il sort {usage.modifiees.length > 1 ? `de ${usage.modifiees.length} autres automatisations` : "d’une autre automatisation"} (audience,
                    étapes)
                    {FINE}: {usage.modifiees.map(nomAuto).join(`${FINE}; `)}.
                  </p>
                ) : null}
              </div>
            ) : null}
            {erreurSuppression ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreurSuppression}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={supprimer} render={<Button variant="destructive" />}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer le groupe
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Fenêtre de modification : nom, couleur, formations ouvertes, puis les offres qui donnent le groupe.
// Le formulaire vit dans le contenu de la fenêtre : il repart des valeurs initiales à chaque ouverture.
function FenetreTag({
  ouvert,
  onOuvertChange,
  formations,
  autres,
  existant,
  initial,
}: {
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
  formations: FormationRattachable[];
  autres: AutreTag[];
  existant?: TagModifiable;
  initial: TagInput;
}) {
  // Pendant l'envoi, la fenêtre reste ouverte : sa réponse (erreur comprise) doit avoir où s'afficher.
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : onOuvertChange(valeur))}>
      <DialogContent>
        <FormulaireTag
          formations={formations}
          autres={autres}
          existant={existant}
          initial={initial}
          verrouiller={(valeur) => {
            enEnvoi.current = valeur;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireTag({
  formations,
  autres,
  existant,
  initial,
  verrouiller,
  fermer,
}: {
  formations: FormationRattachable[];
  autres: AutreTag[];
  existant?: TagModifiable;
  initial: TagInput;
  verrouiller: (enEnvoi: boolean) => void;
  fermer: () => void;
}) {
  const idFormulaire = `tag-${existant?.id ?? "nouveau"}`;
  const router = useRouter();
  const signaler = useContext(ContexteTags)?.signaler;
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<TagInput>({ resolver: zodResolver(tagSchema), defaultValues: initial });
  const { errors, isSubmitting } = form.formState;
  const [nom, couleur] = useWatch({ control: form.control, name: ["nom", "couleur"] });
  const memeCouleur = autres.filter((t) => t.id !== existant?.id && t.couleur === couleur);

  async function envoyer(valeurs: TagInput) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = existant
        ? await modifierTag({
            id: existant.id,
            nom: valeurs.nom,
            couleur: valeurs.couleur,
            ajouts: valeurs.formations.filter((f) => !initial.formations.includes(f)),
            retraits: initial.formations.filter((f) => !valeurs.formations.includes(f)),
          })
        : await creerTag(valeurs);
      verrouiller(false);
      if (!r.ok) return setErreurServeur(r.erreur);
      // Un groupe créé s'éclaire dans la liste, le temps de le repérer.
      if (!existant && r.donnees && "cle" in r.donnees) signaler?.(r.donnees.cle);
      fermer();
      toast.success(
        existant
          ? `Groupe d’accès ${guillemets(valeurs.nom)} enregistré.`
          : `Groupe d’accès ${guillemets(valeurs.nom)} créé. Donnez-le à un élève depuis la liste des élèves.`,
      );
      router.refresh();
    } catch (erreur) {
      verrouiller(false);
      console.error(erreur);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  // Le formulaire du groupe (nom, couleur, formations) et la section « Donné par » sont voisins dans le corps de la fenêtre :
  // « Enregistrer », dans le pied, vise le formulaire (attribut form).
  return (
    <>
      <DialogHeader>
        <DialogTitle>{existant ? `Modifier ${guillemets(existant.nom)}` : "Nouveau groupe d’accès"}</DialogTitle>
        <DialogDescription>Il ouvre les formations cochées</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form id={idFormulaire} onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
          <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
            <FieldLabel>Nom</FieldLabel>
            <Input autoComplete="off" placeholder="Nom du groupe" {...form.register("nom", { onChange: () => setErreurServeur(null) })} />
            {/* E-63 : le nom part aussi chez l'élève, dans l'e-mail de bienvenue. La clé pour l'automatisation se lit (et se
                copie) en tête de la page du groupe. */}
            <FieldDescription>Visible des élèves (e-mail de bienvenue, lives)</FieldDescription>
            <FieldError match>{errors.nom?.message}</FieldError>
          </Field>

          <fieldset className="grid min-w-0 gap-2">
            <legend className="texte-meta mb-1 font-semibold">Couleur</legend>
            <div className="flex flex-wrap items-center gap-4">
              <Controller
                control={form.control}
                name="couleur"
                render={({ field }) => (
                  <RadioGroup<CouleurTagChoisie>
                    value={field.value}
                    onValueChange={(valeur) => valeur && field.onChange(valeur)}
                    aria-label="Couleur du groupe"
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
              <Tag nom={nom.trim() || "Aperçu"} couleur={couleur} />
            </div>
            {memeCouleur.length ? (
              <p className="texte-meta text-ink-3">
                Déjà portée par {memeCouleur.map((t) => t.nom).join(", ")}
                {FINE}: les groupes se distinguent aussi par leur nom
              </p>
            ) : null}
          </fieldset>

          <fieldset className="grid min-w-0 gap-1">
            <legend className="texte-meta mb-1 font-semibold">Formations ouvertes</legend>
            {formations.length ? (
              <Controller
                control={form.control}
                name="formations"
                render={({ field }) => (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    {formations.map((f) => (
                      <label key={f.id} className="flex min-h-10 min-w-0 cursor-pointer items-center gap-2.5 text-sm">
                        <Checkbox
                          checked={field.value.includes(f.id)}
                          onCheckedChange={(coche) => field.onChange(coche === true ? [...field.value, f.id] : field.value.filter((id) => id !== f.id))}
                        />
                        <span className="min-w-0 truncate">{f.titre}</span>
                        {f.statut === "BROUILLON" ? <span className="shrink-0 text-[0.75rem] text-ink-3">brouillon</span> : null}
                      </label>
                    ))}
                  </div>
                )}
              />
            ) : (
              <p className="texte-meta text-ink-3">
                Aucune formation pour l’instant. Créez-la dans{" "}
                <Link href="/admin/formations" className="lien">
                  Formations
                </Link>
                , puis revenez la rattacher à ce groupe.
              </p>
            )}
          </fieldset>

          {erreurServeur ? (
            <Alert variant="erreur">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>{erreurServeur}</AlertDescription>
            </Alert>
          ) : null}
        </form>
        {existant ? <DonnePar tag={existant} /> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" form={idFormulaire} chargement={isSubmitting}>
          {existant ? "Enregistrer" : "Créer le groupe"}
        </Button>
      </DialogFooter>
    </>
  );
}

// « Donné par » (fenêtre du groupe) : les offres qui donnent ce groupe, avec un lien vers leur page ; la vente vit sur elles
// (formules, inscriptions, vitrine). Le Lab, vendu par son abonnement d'origine, le dit : aucune offre ne le donne.
function DonnePar({ tag }: { tag: TagModifiable }) {
  const contexte = useContext(ContexteTags);
  return (
    <section aria-labelledby={`donne-par-${tag.id}`} className="grid min-w-0 gap-2.5 border-t border-line pt-[18px]">
      <h3 id={`donne-par-${tag.id}`} className="texte-meta font-semibold">
        Donné par
      </h3>
      {tag.cle === CLE_TAG_LAB ? (
        // Une ligne : le produit Stripe se lit au survol
        <p className="texte-meta text-ink-2" title={contexte?.produitLab ? `Produit Stripe ${contexte.produitLab}` : undefined}>
          Par son abonnement Stripe d’origine
        </p>
      ) : tag.offres.length ? (
        <ul className="grid gap-1.5">
          {tag.offres.map((o) => (
            <li key={o.id}>
              <Link
                href={`/admin/offres/${o.id}`}
                className="flex min-h-10 min-w-0 items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium transition-colors hover:border-control hover:text-accent-text"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ShoppingBag className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{o.nom}</span>
                  {o.archiveeLe ? <span className="flex-none text-[0.75rem] font-normal text-ink-3">archivée</span> : null}
                </span>
                <ArrowRight className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="texte-meta text-ink-3">
          Aucune offre{FINE}: créez-en une dans{" "}
          <Link href="/admin/offres" className="lien">
            Offres
          </Link>
        </p>
      )}
    </section>
  );
}
