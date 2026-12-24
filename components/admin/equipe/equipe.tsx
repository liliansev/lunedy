"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, ClipboardCheck, Mail, MoreHorizontal, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { ajouterMembreAction, renvoyerInvitationAction, retirerMembreAction } from "@/app/(admin)/admin/equipe/actions";
import { Button, Input } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { type AjoutMembre, ajouterMembreSchema, type ROLES_EQUIPE } from "@/components/admin/equipe/schemas";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { EMAIL, FINE, formaterNombre, INSECABLE, nomCite } from "@/lib/typographie";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

type Role = (typeof ROLES_EQUIPE)[number];

// Textes de la fenêtre et du bouton selon le rôle donné
const TEXTES: Record<Role, { bouton: string; titre: string; description: string; nom: string; passer: string }> = {
  FORMATEUR: {
    bouton: "Ajouter un formateur",
    titre: "Ajouter un formateur",
    description: "Ses sessions, sans accès à l’administration",
    nom: "formateur",
    passer: "Passer en formateur",
  },
  JURY: {
    bouton: "Inviter un juré",
    titre: "Ajouter un juré",
    description: "Ses passages, sans accès à l’administration",
    nom: "juré",
    passer: "Passer en juré",
  },
};

// « Ajouter un formateur » et « Inviter un juré » (page Équipe, épreuves de certification pour le juré) : nom et
// adresse. Crée le compte s'il n'existe pas, ou, si un compte a déjà cette adresse (élève, ou juré qu'on fait
// formateur), demande de confirmer avant de lui donner le rôle. Un administrateur n'est jamais modifié ici. Le bouton
// du juré est en contour : l'ajout d'un formateur reste l'action principale de la page.
// En-tête de la page : un seul bouton, le rôle se choisit dans son menu
export function AjouterMembre() {
  const [role, setRole] = useState<Role | null>(null);
  return (
    <>
      <Menu>
        <MenuTrigger render={<BoutonEntete icone={<UserPlus strokeWidth={1.75} aria-hidden="true" />}>Ajouter</BoutonEntete>} />
        <MenuContent align="end" className="w-56">
          <MenuItem onSelect={() => setRole("FORMATEUR")}>
            <MenuItemIcon>
              <UserPlus strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            {TEXTES.FORMATEUR.bouton}
          </MenuItem>
          <MenuItem onSelect={() => setRole("JURY")}>
            <MenuItemIcon>
              <ClipboardCheck strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            {TEXTES.JURY.bouton}
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog open={role !== null} onOpenChange={(o) => (o ? null : setRole(null))}>
        <DialogContent>{role ? <FormulaireAjout role={role} fermer={() => setRole(null)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

export function BoutonAjouterMembre({ role }: { role: Role }) {
  const [ouvert, setOuvert] = useState(false);
  const icone = role === "JURY" ? <ClipboardCheck strokeWidth={1.75} aria-hidden="true" /> : <UserPlus strokeWidth={1.75} aria-hidden="true" />;
  const variant = role === "JURY" ? "outline" : "default";
  return (
    <>
      <Button variant={variant} onClick={() => setOuvert(true)}>
        {icone}
        {TEXTES[role].bouton}
      </Button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>{ouvert ? <FormulaireAjout role={role} fermer={() => setOuvert(false)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireAjout({ role, fermer }: { role: Role; fermer: () => void }) {
  const router = useRouter();
  const textes = TEXTES[role];
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  // Un compte a déjà l'adresse (élève, ou juré qu'on fait formateur) : son nom et son rôle, pour la confirmation
  const [existant, setExistant] = useState<{ nom: string; roleActuel: "ELEVE" | "JURY" } | null>(null);
  const form = useForm<AjoutMembre>({ resolver: zodResolver(ajouterMembreSchema), defaultValues: { nom: "", email: "", role, confirmer: false } });
  const { errors, isSubmitting } = form.formState;

  async function envoyer(v: AjoutMembre) {
    setErreurServeur(null);
    try {
      const r = await ajouterMembreAction({ ...v, role, confirmer: existant !== null });
      if (!r.ok) return setErreurServeur(r.erreur);
      const d = r.donnees;
      if (d.statut === "a_confirmer") return setExistant({ nom: d.nom, roleActuel: d.roleActuel });
      if (d.statut === "admin") return setErreurServeur(`Ce compte est celui d’un administrateur${FINE}: il ne se modifie pas ici.`);
      if (d.statut === "deja_membre")
        return setErreurServeur(
          d.roleActuel === role
            ? `${d.nom} fait déjà partie des ${role === "JURY" ? "jurés" : "formateurs"}.`
            : `${d.nom} est formateur${FINE}: ce compte peut déjà être désigné juré d’un passage.`,
        );
      fermer();
      const quoi = d.statut === "cree" ? `${d.nom} rejoint l’équipe.` : `${d.nom} passe ${textes.nom}.`;
      const adresse = v.email.trim().toLowerCase();
      if (d.invitation === "envoyee") toast.success(quoi, { description: `Lien de connexion envoyé à ${adresse}` });
      else if (d.invitation === "fictive") toast.success(quoi, { description: `Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} n’est parti` });
      else toast.warning(quoi, { description: `L’${EMAIL} d’invitation n’est pas parti${FINE}: renvoyez le lien depuis la liste.` });
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{textes.titre}</DialogTitle>
        <DialogDescription>{textes.description}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Nom</FieldLabel>
          <Input data-icone="personne" autoComplete="off" {...form.register("nom")} />
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        <Field invalid={errors.email ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse {EMAIL}</FieldLabel>
          <Input
            type="email"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            {...form.register("email", { onChange: () => (existant ? setExistant(null) : undefined) })}
          />
          <FieldDescription>Le lien de connexion y part aussitôt</FieldDescription>
          <FieldError match>{errors.email?.message}</FieldError>
        </Field>
        {existant ? (
          <Alert variant="attention">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              {existant.roleActuel === "JURY"
                ? `${existant.nom} est juré${FINE}: le compte passera ${textes.nom} et restera désigné sur ses passages.`
                : `${existant.nom} a déjà un compte élève avec cette adresse${FINE}: le compte passera ${textes.nom} et gardera ses accès aux formations.`}
            </AlertDescription>
          </Alert>
        ) : null}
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
          {existant ? textes.passer : "Ajouter et inviter"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// Ce que le retrait du rôle emporte, pour la confirmation : sessions confiées (formateur) et passages de jury pas encore
// signés (juré, ou formateur désigné juré)
function emporte(sessions: number, passages: number) {
  const parties = [
    sessions ? (sessions > 1 ? `ses ${formaterNombre(sessions)}${INSECABLE}sessions` : "sa session") : null,
    passages ? (passages > 1 ? `ses ${formaterNombre(passages)}${INSECABLE}passages de jury pas encore signés` : "son passage de jury pas encore signé") : null,
  ].filter(Boolean);
  return parties.length ? ` et quitte ${parties.join(" et ")}. Ses signatures déjà posées restent.` : ". Aucune session ni aucun passage ne lui est confié.";
}

// Menu « … » d'un formateur ou d'un juré : renvoyer le lien de connexion, retirer le rôle (confirmé : il redevient élève
// et quitte ses sessions et ses passages non signés). Jamais pour un administrateur, ni pour soi.
export function MenuMembre({ id, nom, role, sessions, passages }: { id: string; nom: string; role: Role; sessions: number; passages: number }) {
  const router = useRouter();
  const [retirer, setRetirer] = useState(false);
  const [enCours, demarrer] = useTransition();

  function renvoyer() {
    demarrer(async () => {
      try {
        const r = await renvoyerInvitationAction({ id });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success("Lien de connexion renvoyé.", { description: r.donnees.email });
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  function confirmer() {
    demarrer(async () => {
      try {
        const r = await retirerMembreAction({ id });
        if (!r.ok) return void toast.error(r.erreur);
        setRetirer(false);
        toast(`${r.donnees.nom} ne fait plus partie des ${r.donnees.role === "JURY" ? "jurés" : "formateurs"}.`);
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${nom}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-60">
          <MenuItem onSelect={renvoyer} disabled={enCours}>
            <MenuItemIcon>
              <Mail strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Renvoyer le lien de connexion
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setRetirer(true)}>
            <MenuItemIcon>
              <UserMinus strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Retirer le rôle de {TEXTES[role].nom}
          </MenuItem>
        </MenuContent>
      </Menu>

      <AlertDialog
        open={retirer}
        onOpenChange={(o, details) => {
          if (enCours) return details.cancel();
          setRetirer(o);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UserMinus strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Retirer le rôle de {nomCite(nom)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Le compte redevient élève
              {emporte(sessions, passages)}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={confirmer}>
              <UserMinus strokeWidth={1.75} aria-hidden="true" />
              Retirer le rôle
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
