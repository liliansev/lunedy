"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, CircleAlert, Copy, Plus, Trash2, TriangleAlert, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { ajouterParticipant, archiverOffreAction, creerOffreAction, dupliquerOffreAction, supprimerOffreAction } from "@/app/(admin)/admin/offres/actions";
import { Button, Input } from "@/components/admin/controles";
import { BoutonEntete, MenuEntete } from "@/components/admin/entete-page";
import { LienVersEtape, useSaisieEnCours } from "@/components/admin/offres/etapes";
import { titreVue } from "@/components/admin/offres/etapes-definition";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MenuItem, MenuItemIcon, MenuSeparator } from "@/components/ui/menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { CouleurTag } from "@/generated/prisma/enums";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre, guillemets, INSECABLE, nomCite } from "@/lib/typographie";
import { NOM_OFFRE_MAX, nomOffreSchema, participantSchema, type ParticipantInput } from "@/lib/validations/offres";
import { useMarque } from "@/components/marque";

// Fenêtres de l'administration des offres : nouvelle offre, participant ajouté, menu « … » de l'offre (copie, archivage,
// suppression), « Dupliquer » d'une offre archivée. Le formulaire vit dans le contenu de la fenêtre : il repart des valeurs initiales à chaque ouverture.
// Pendant un envoi, la fenêtre reste ouverte : sa réponse (erreur comprise) doit avoir où s'afficher. Le champ des
// groupes d'accès (ChampTags) sert à l'étape Accès de la page de l'offre (formulaire-groupes.tsx).

// Un groupe d'accès (modèle `Tag`) qu'une offre peut donner (jamais le Lab), avec les titres des formations qu'il ouvre.
// `lives` : le groupe donne l'accès aux lives (Tag.lives)
export type TagDonnable = { id: string; cle: string; nom: string; couleur: CouleurTag; ouvre: string[]; lives?: boolean };

// « Nouvelle offre » : le nom seul ; les groupes d'accès se choisissent ensuite, à la première étape de sa page.
const creationSchema = z.object({ nom: nomOffreSchema });
type Creation = z.infer<typeof creationSchema>;

// Groupes d'accès donnés, choisis par leur clé dans le sélecteur. Sous le champ, une ligne (2026-11-13, à la place de la
// carte « Ce qu'ils ouvrent », qui doublait la vue Contenu) : ce que la sélection ouvre, compté sur la saisie, et le
// lien vers Contenu, où se lisent les formations, les lives et la page de chaque groupe ; sans groupe, la règle du Lab.
// Une pastille posée : le texte indicatif se réduit à « Ajouter » (il ne tient plus au téléphone).
export function ChampTags({ tags, valeur, onChange, erreur }: { tags: TagDonnable[]; valeur: string[]; onChange: (cles: string[]) => void; erreur?: string }) {
  const { lab: fonctionLab } = useMarque();
  const choisis = tags.filter((t) => valeur.includes(t.cle));
  const formations = new Set(choisis.flatMap((t) => t.ouvre)).size;
  const lives = choisis.some((t) => t.lives);
  return (
    <Field invalid={erreur ? true : undefined} className="gap-1.5">
      <FieldLabel>Groupes d’accès donnés</FieldLabel>
      <SelecteurTags
        tags={tags.map(({ cle, nom, couleur }) => ({ cle, nom, couleur }))}
        valeur={valeur}
        onChange={onChange}
        invalide={Boolean(erreur)}
        placeholder={valeur.length ? "Ajouter" : "Ajouter un groupe"}
      />
      {valeur.length ? (
        <FieldDescription>
          {formations
            ? `Ouvre ${formaterNombre(formations)}${INSECABLE}formation${formations > 1 ? "s" : ""}${lives ? " et les lives" : ""}`
            : lives
              ? "Ouvre l’accès aux lives"
              : "N’ouvre aucune formation"}
          {" · "}
          <LienVersEtape vers="contenu" className="lien">
            Voir le contenu
          </LienVersEtape>
        </FieldDescription>
      ) : fonctionLab ? (
        <FieldDescription>Le Lab n’est pas proposé{FINE}: il garde son abonnement.</FieldDescription>
      ) : null}
      <FieldError match>{erreur}</FieldError>
    </Field>
  );
}

// Dans les fenêtres d'archivage et de suppression : ce qui n'est pas enregistré dans les étapes sera perdu, et une action
// qui tourne encore doit d'abord répondre.
function SaisiePerdue() {
  const { modifiees, occupe } = useSaisieEnCours();
  if (!modifiees.length && !occupe) return null;
  const titres = modifiees.map((v) => guillemets(titreVue(v)));
  return (
    <Alert variant="attention">
      <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>
        {occupe
          ? `Une action est en cours dans les étapes${FINE}: attendez sa réponse.`
          : `${titres.length > 1 ? `Les modifications des étapes ${titres.join(", ")} ne sont pas enregistrées` : `Les modifications de l’étape ${titres[0]} ne sont pas enregistrées`}${FINE}: elles seront perdues. Annulez pour les enregistrer d’abord.`}
      </AlertDescription>
    </Alert>
  );
}

function ErreurServeur({ message }: { message: string | null }) {
  return message ? (
    <Alert variant="erreur">
      <CircleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  ) : null;
}

// « Nouvelle offre » (liste des offres) : un nom, la fenêtre la plus courte possible ; l'offre naît en brouillon, sans
// groupe ni formule, et sa page s'ouvre sur la première étape à faire (Accès), puis Formules, Inscriptions, Vitrine…
// `variante` : « entete » (bouton icône de 44 px au téléphone, EntetePage) ou « vide » (état vide de la liste).
export function NouvelleOffre({ variante = "entete" }: { variante?: "entete" | "vide" }) {
  const [ouvert, setOuvert] = useState(false);
  const enEnvoi = useRef(false);
  // Touche N (« Nouveau » de la page) : un seul raccourci si l'en-tête et l'état vide portent chacun le bouton.
  useShortcut("n", () => setOuvert(true), { description: "Nouvelle offre" });
  return (
    <>
      <AvecRaccourci libelle="Nouvelle offre" touches="n">
        {variante === "entete" ? (
          <BoutonEntete icone={<Plus strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
            Nouvelle offre
          </BoutonEntete>
        ) : (
          <Button onClick={() => setOuvert(true)}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Nouvelle offre
          </Button>
        )}
      </AvecRaccourci>
      <Dialog open={ouvert} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : setOuvert(valeur))}>
        <DialogContent>
          <FormulaireNouvelleOffre
            verrouiller={(valeur) => {
              enEnvoi.current = valeur;
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireNouvelleOffre({ verrouiller }: { verrouiller: (enEnvoi: boolean) => void }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<Creation>({ resolver: zodResolver(creationSchema), defaultValues: { nom: "" } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: Creation) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = await creerOffreAction({ nom: v.nom });
      if (!r.ok) {
        if (r.champ === "nom") return form.setError("nom", { message: r.erreur }, { shouldFocus: true });
        return setErreurServeur(r.erreur);
      }
      toast.success(`Offre ${guillemets(v.nom.trim())} créée, en brouillon.`, { description: "Réglez-la étape par étape, à votre rythme." });
      router.push(`/admin/offres/${r.donnees.id}`);
    } catch (erreur) {
      setErreurServeur(echecAction("offres, nouvelle offre", erreur));
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouvelle offre</DialogTitle>
        <DialogDescription>Le reste se règle ensuite, en six étapes.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom</FieldLabel>
          <Input
            autoComplete="off"
            maxLength={NOM_OFFRE_MAX}
            placeholder="Nom de l’offre"
            {...form.register("nom", { onChange: () => setErreurServeur(null) })}
          />
          <FieldDescription>Public{FINE}: titre de la vitrine, page de paiement et facture Stripe. Modifiable ensuite.</FieldDescription>
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <ErreurServeur message={erreurServeur} />
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          Créer l’offre
        </Button>
      </DialogFooter>
    </form>
  );
}

// « Ajouter un élève » (section Élèves, « Participants » avant le 2026-11-13) : une adresse, le nom d'un nouvel élève, l'e-mail d'accès. Il reçoit
// tous les tags de l'offre, reliés à elle (origine « Donné ») ; un élève déjà inscrit ne reçoit rien de plus.
export function AjouterParticipant({ offre }: { offre: { id: string; nom: string } }) {
  const [ouvert, setOuvert] = useState(false);
  const enEnvoi = useRef(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>
        <UserPlus strokeWidth={1.75} aria-hidden="true" />
        Ajouter un élève
      </Button>
      <Dialog open={ouvert} onOpenChange={(valeur, details) => (!valeur && enEnvoi.current ? details.cancel() : setOuvert(valeur))}>
        <DialogContent>
          <FormulaireParticipant
            offre={offre}
            verrouiller={(valeur) => {
              enEnvoi.current = valeur;
            }}
            fermer={() => setOuvert(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireParticipant({
  offre,
  verrouiller,
  fermer,
}: {
  offre: { id: string; nom: string };
  verrouiller: (enEnvoi: boolean) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<ParticipantInput>({ resolver: zodResolver(participantSchema), defaultValues: { email: "", nom: "", inviter: true } });
  const { errors, isSubmitting } = form.formState;
  const inviter = useWatch({ control: form.control, name: "inviter" });

  async function envoyer(v: ParticipantInput) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = await ajouterParticipant({ offreId: offre.id, participant: v });
      if (!r.ok) return setErreurServeur(r.erreur);
      const { statut, email, emailEnvoye, avertissement } = r.donnees;
      if (statut === "deja") toast.info(`${email} est déjà inscrit à cette offre${FINE}: rien n’a changé.`);
      else {
        const suite = emailEnvoye ? " L’e-mail d’accès est parti." : v.inviter ? ` L’e-mail d’accès n’est pas parti${FINE}: renvoyez-le depuis sa fiche.` : "";
        toast.success(`${email} ajouté à l’offre.${suite}`);
      }
      if (avertissement) toast.warning(avertissement);
      fermer();
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction("offres, participant", erreur));
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Ajouter un élève</DialogTitle>
        <DialogDescription>
          Il reçoit tous les groupes d’accès de {guillemets(offre.nom)}, à vie, et occupe une place.{" "}
          {inviter ? "Un seul e-mail part, avec un lien de connexion." : `Aucun e-mail${FINE}: connexion avec l’adresse, sans mot de passe.`}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.email ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse e-mail</FieldLabel>
          <Input
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            {...form.register("email", { onChange: () => setErreurServeur(null) })}
          />
          <FieldError match>{errors.email?.message}</FieldError>
        </Field>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>
            Nom <span className="font-normal text-ink-3">(facultatif)</span>
          </FieldLabel>
          <Input data-icone="personne" autoComplete="off" placeholder="Prénom et nom" {...form.register("nom")} />
          <FieldDescription>Pour un nouvel élève. Sans nom, il est tiré de l’adresse{FINE}; un élève déjà inscrit garde le sien.</FieldDescription>
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <Controller
          control={form.control}
          name="inviter"
          render={({ field }) => (
            <Label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-normal">
              <Checkbox checked={field.value} onCheckedChange={(coche) => field.onChange(coche === true)} />
              Envoyer l’e-mail d’accès
            </Label>
          )}
        />
        <ErreurServeur message={erreurServeur} />
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          Ajouter
        </Button>
      </DialogFooter>
    </form>
  );
}

// Menu « … » de l'en-tête de l'offre (MenuEntete, prop `menu` d'EntetePage) : « Dupliquer l'offre… » (une copie en
// brouillon, sans formule), « Archiver l'offre… » (confirmé : ses liens se désactivent chez Stripe, ses formules sont
// retirées de la vente et sa vitrine du catalogue ; les accès en cours ne changent pas) et, pour une offre qui n'a jamais
// eu de formule ou une offre de test, « Supprimer l'offre… ». Archivée, l'offre a « Dupliquer » en bouton direct
// (BoutonDupliquerOffre) et « Désarchiver » dans son bandeau ; si elle se supprime, ce menu sans « Archiver » à la place.
export function MenuOffre({
  offre,
  nomCopie,
  formulesEnVente,
  supprimable,
  participants,
  test = false,
  archivee = false,
}: {
  offre: { id: string; nom: string };
  nomCopie: string;
  formulesEnVente: number;
  supprimable: boolean;
  participants: number;
  // Offre de test (Offre.creemTest) : ses formules partent avec elle, la fenêtre de suppression le dit
  test?: boolean;
  archivee?: boolean;
}) {
  const [fenetre, setFenetre] = useState<"dupliquer" | "archiver" | "supprimer" | null>(null);
  return (
    <>
      <MenuEntete libelle={`Actions sur l’offre ${guillemets(offre.nom)}`}>
        <MenuItem onSelect={() => setFenetre("dupliquer")}>
          <MenuItemIcon>
            <Copy strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Dupliquer l’offre…
        </MenuItem>
        {archivee ? null : (
          <MenuItem onSelect={() => setFenetre("archiver")}>
            <MenuItemIcon>
              <Archive strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Archiver l’offre…
          </MenuItem>
        )}
        {supprimable ? (
          <>
            <MenuSeparator />
            <MenuItem destructive onSelect={() => setFenetre("supprimer")}>
              <MenuItemIcon>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Supprimer l’offre…
            </MenuItem>
          </>
        ) : null}
      </MenuEntete>
      <FenetreDupliquer offre={offre} nomCopie={nomCopie} ouvert={fenetre === "dupliquer"} fermer={() => setFenetre(null)} />
      {archivee ? null : <FenetreArchiver offre={offre} formulesEnVente={formulesEnVente} ouvert={fenetre === "archiver"} fermer={() => setFenetre(null)} />}
      {supprimable ? (
        <FenetreSupprimer offre={offre} participants={participants} test={test} ouvert={fenetre === "supprimer"} fermer={() => setFenetre(null)} />
      ) : null}
    </>
  );
}

// « Dupliquer » d'une offre archivée : la seule action de son en-tête, en bouton direct (pas de menu à un seul choix).
export function BoutonDupliquerOffre({ offre, nomCopie }: { offre: { id: string; nom: string }; nomCopie: string }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <BoutonEntete variant="outline" icone={<Copy strokeWidth={1.75} aria-hidden="true" />} onClick={() => setOuvert(true)}>
        Dupliquer
      </BoutonEntete>
      <FenetreDupliquer offre={offre} nomCopie={nomCopie} ouvert={ouvert} fermer={() => setOuvert(false)} />
    </>
  );
}

// « Dupliquer l'offre » : le nom de la copie (proposé : « … (copie) »), puis une nouvelle offre en brouillon avec les
// groupes, les inscriptions, la vitrine et l'après-l'achat de celle-ci (lib/vitrines.ts, dupliquerOffre). Ses formules
// ne sont pas recréées dans Stripe (choix le plus sûr : chacune créerait un lien qui encaisse aussitôt) : la copie
// s'ouvre sur son étape Formules, et le toast nomme celles à ajouter.
const copieSchema = z.object({ nom: nomOffreSchema });
type Copie = z.infer<typeof copieSchema>;

function FenetreDupliquer({ offre, nomCopie, ouvert, fermer }: { offre: { id: string; nom: string }; nomCopie: string; ouvert: boolean; fermer: () => void }) {
  const enEnvoi = useRef(false);
  return (
    <Dialog open={ouvert} onOpenChange={(valeur, details) => (valeur ? undefined : enEnvoi.current ? details.cancel() : fermer())}>
      <DialogContent>
        <FormulaireDupliquer
          offre={offre}
          nomCopie={nomCopie}
          verrouiller={(valeur) => {
            enEnvoi.current = valeur;
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireDupliquer({
  offre,
  nomCopie,
  verrouiller,
}: {
  offre: { id: string; nom: string };
  nomCopie: string;
  verrouiller: (enEnvoi: boolean) => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<Copie>({ resolver: zodResolver(copieSchema), defaultValues: { nom: nomCopie } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: Copie) {
    setErreurServeur(null);
    verrouiller(true);
    try {
      const r = await dupliquerOffreAction({ offreId: offre.id, nom: v.nom });
      if (!r.ok) {
        if (r.champ === "nom") return form.setError("nom", { message: r.erreur }, { shouldFocus: true });
        return setErreurServeur(r.erreur);
      }
      const { formules, groupesArchives, datesNonReprises } = r.donnees;
      toast.success(`Offre ${guillemets(v.nom.trim())} créée, en brouillon.`, {
        description: formules.length
          ? `Ajoutez ses formules à l’étape Formules${FINE}: ${formules.join(`${FINE}; `)}.`
          : "Ajoutez ses formules à l’étape Formules.",
        duration: 10_000,
      });
      if (groupesArchives.length) {
        toast.warning(
          `${groupesArchives.length > 1 ? `Les groupes d’accès ${groupesArchives.map(guillemets).join(", ")}, archivés, ne sont pas repris` : `Le groupe d’accès ${guillemets(groupesArchives[0] ?? "")}, archivé, n’est pas repris`}.`,
          { duration: 10_000 },
        );
      }
      if (datesNonReprises)
        toast.info(`Dates passées non reprises${FINE}: réglez celles de la copie aux étapes Inscriptions et Vitrine.`, { duration: 10_000 });
      router.push(`/admin/offres/${r.donnees.id}`);
    } catch (erreur) {
      setErreurServeur(echecAction("offres, copie", erreur));
    } finally {
      verrouiller(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Dupliquer l’offre {nomCite(offre.nom)}</DialogTitle>
        <DialogDescription>
          La copie naît en brouillon, avec les groupes d’accès, les inscriptions, la vitrine et le message après l’achat de celle-ci. Ses formules ne sont pas
          recréées{FINE}: ajoutez-les à l’étape Formules, chacune avec un nouveau lien de paiement.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom de la copie</FieldLabel>
          <Input autoComplete="off" maxLength={NOM_OFFRE_MAX} {...form.register("nom", { onChange: () => setErreurServeur(null) })} />
          <FieldDescription>Public{FINE}: titre de la vitrine, page de paiement et facture Stripe. Unique.</FieldDescription>
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <SaisiePerdue />
        <ErreurServeur message={erreurServeur} />
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Copy strokeWidth={1.75} aria-hidden="true" />
          Créer la copie
        </Button>
      </DialogFooter>
    </form>
  );
}

// « Supprimer l'offre » : seulement une offre qui n'a jamais eu de formule (sinon elle se retire de la vente), ou une
// offre de test, dont les formules partent avec elle. Les accès qu'elle a donnés restent, sans offre.
function FenetreSupprimer({
  offre,
  participants,
  test,
  ouvert,
  fermer,
}: {
  offre: { id: string; nom: string };
  participants: number;
  test: boolean;
  ouvert: boolean;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const occupeAilleurs = useSaisieEnCours().occupe;

  function supprimer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await supprimerOffreAction({ offreId: offre.id });
        if (!r.ok) return setErreur(r.erreur);
        toast.success(`Offre ${guillemets(r.donnees.nom)} supprimée.`);
        router.push("/admin/offres");
      } catch (e) {
        setErreur(echecAction("offres, suppression", e));
      }
    });
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(valeur, details) => {
        if (valeur) return;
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
            Supprimer l’offre {nomCite(offre.nom)}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          {test ? (
            <AlertDialogDescription>
              C’est une offre de test, aucun argent n’a pu y passer{FINE}: ses formules partent avec elle et leurs produits sont archivés chez Creem. Ses
              groupes d’accès restent, avec ce qu’ils ouvrent{FINE}; les accès ouverts par ses achats de test restent aussi, sans offre.
            </AlertDialogDescription>
          ) : (
            <AlertDialogDescription>
              Elle n’a jamais été mise en vente. Ses groupes d’accès restent, avec ce qu’ils ouvrent
              {participants ? `${FINE}; les accès donnés à ses ${participants > 1 ? `${participants} élèves` : "élève"} restent aussi, sans offre.` : "."}
            </AlertDialogDescription>
          )}
          <SaisiePerdue />
          <ErreurServeur message={erreur} />
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button variant="destructive" chargement={enCours} disabled={occupeAilleurs} onClick={supprimer}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Supprimer l’offre
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FenetreArchiver({
  offre,
  formulesEnVente,
  ouvert,
  fermer,
}: {
  offre: { id: string; nom: string };
  formulesEnVente: number;
  ouvert: boolean;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const occupeAilleurs = useSaisieEnCours().occupe;

  function archiver() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await archiverOffreAction({ offreId: offre.id, archive: true });
        if (!r.ok) return setErreur(r.erreur);
        fermer();
        toast.success(`Offre ${guillemets(offre.nom)} archivée.`);
        // Archivée, mais un lien n'a pas pu être éteint chez Stripe : la page de l'offre montre lequel (Réaligner).
        if (r.donnees.avertissement) toast.warning(r.donnees.avertissement, { duration: 12_000 });
        router.refresh();
      } catch (e) {
        setErreur(echecAction("offres, archivage", e));
      }
    });
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(valeur, details) => {
        if (valeur) return;
        if (enCours) return details.cancel();
        fermer();
        setErreur(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia ton="neutre">
            <Archive strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Archiver l’offre {nomCite(offre.nom)}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            {formulesEnVente
              ? `${formulesEnVente > 1 ? `Ses ${formulesEnVente} liens de paiement seront désactivés` : "Son lien de paiement sera désactivé"} et sa vitrine retirée du catalogue. `
              : "Sa vitrine sera retirée du catalogue. "}
            Les participants gardent leurs accès, les abonnements continuent. Désarchivée, elle ne revient pas en vente toute seule.
          </AlertDialogDescription>
          <SaisiePerdue />
          <ErreurServeur message={erreur} />
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button chargement={enCours} disabled={occupeAilleurs} onClick={archiver}>
            <Archive strokeWidth={1.75} aria-hidden="true" />
            Archiver l’offre
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// « Désarchiver » (bandeau d'une offre archivée) : elle redevient modifiable, rien ne revient en vente tout seul.
export function DesarchiverOffre({ offre }: { offre: { id: string; nom: string } }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();

  function desarchiver() {
    demarrer(async () => {
      try {
        const r = await archiverOffreAction({ offreId: offre.id, archive: false });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(`Offre ${guillemets(offre.nom)} désarchivée${FINE}: remettez ses formules en vente et republiez sa vitrine quand vous voulez.`);
        router.refresh();
      } catch (e) {
        toast.error(echecAction("offres, désarchivage", e));
      }
    });
  }

  return (
    <Button variant="outline" size="sm" chargement={enCours} onClick={desarchiver}>
      <ArchiveRestore strokeWidth={1.75} aria-hidden="true" />
      Désarchiver l’offre
    </Button>
  );
}
