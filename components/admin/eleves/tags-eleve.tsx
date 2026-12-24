"use client";

import { CircleAlert, Plus, Tags, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { poserTagsEleveAction, retirerTagEleveAction } from "@/app/(admin)/admin/tags/actions";
import { Button } from "@/components/admin/controles";
import { CarteFiche, RETRAIT_CARTE_FICHE } from "@/components/admin/eleves/carte-fiche";
import { SelecteurEtiquettes, useEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { Etiquette } from "@/components/etiquette";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { CouleurTag } from "@/generated/prisma/enums";
import { type BilanAutomatisations, bilanInquietant, phraseBilan } from "@/lib/validations/automatisations";
import { deNom } from "@/lib/initiales";
import { EMAIL, FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

type Pose = { id: string; nom: string; couleur: CouleurTag };
const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// Toast d'un geste sur les tags : avertissement dès qu'une automatisation échoue, s'arrête ou retient un e-mail.
function annoncer(message: string, b: BilanAutomatisations) {
  const options = { description: phraseBilan(b) };
  if (bilanInquietant(b)) toast.warning(message, options);
  else toast.success(message, options);
}

// Tags d'un élève sur sa fiche : pastilles cernées (components/etiquette.tsx) avec une croix, « Ajouter un tag » qui ouvre
// un popover avec le sélecteur (création à la volée). Le retrait se voit tout de suite ; un tag dont une automatisation
// réagit au retrait (groupes d'accès repris) demande d'abord confirmation.
export function TagsEleve({ eleve, poses, className }: { eleve: { id: string; nom: string }; poses: Pose[]; className?: string }) {
  const router = useRouter();
  const contexte = useEtiquettes();
  const [affiches, retirerOptimiste] = useOptimistic(poses, (liste: Pose[], id: string) => liste.filter((p) => p.id !== id));
  const [, demarrer] = useTransition();
  const [ajouter, setAjouter] = useState(false);
  const [aConfirmer, setAConfirmer] = useState<Pose | null>(null);

  // Retrait optimiste (dans une transition) ; la promesse rendue suit l'issue, pour l'alerte de confirmation qui reste
  // ouverte en cas d'échec. L'échec est déjà dit dans un toast.
  function retirer(p: Pose) {
    return new Promise<void>((fini, echec) => {
      demarrer(async () => {
        retirerOptimiste(p.id);
        try {
          const r = await retirerTagEleveAction({ userId: eleve.id, etiquetteId: p.id });
          if (!r.ok) {
            toast.error(r.erreur);
            return echec(new Error(r.erreur));
          }
          annoncer(`Tag ${guillemets(p.nom)} retiré.`, r.donnees.automatisations);
          router.refresh();
          fini();
        } catch (erreur) {
          console.error(erreur);
          toast.error(ERREUR_RESEAU);
          echec(erreur);
        }
      });
    });
  }

  function demanderRetrait(p: Pose) {
    if (contexte?.etiquettes.find((e) => e.id === p.id)?.agitAuRetrait) setAConfirmer(p);
    else retirer(p).catch(() => undefined);
  }

  return (
    // L'élève ne voit jamais ses tags : dit en toutes lettres une fois, sur la page Tags ; ici un cadenas (2026-11-13).
    <CarteFiche
      id="titre-tags"
      titre="Tags"
      reserve="réservés à l’équipe"
      className={className}
      action={contexte ? <AjouterTag eleve={eleve} poses={poses} ouvert={ajouter} onOuvertChange={setAjouter} /> : null}
    >
      {affiches.length ? (
        <ul className={cn(RETRAIT_CARTE_FICHE, "flex flex-wrap gap-1.5 border-t border-line py-3.5")} aria-label={`Tags ${deNom(eleve.nom)}`}>
          {affiches.map((p) => (
            <li key={p.id} className="max-w-full">
              <Etiquette
                nom={p.nom}
                couleur={p.couleur}
                className="max-w-full"
                onRetirer={() => demanderRetrait(p)}
                libelleRetirer={`Retirer le tag ${guillemets(p.nom)} ${deNom(eleve.nom)}`}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn(RETRAIT_CARTE_FICHE, "border-t border-line py-3.5 text-sm text-ink-3")}>Aucun tag</p>
      )}

      <AlertDialog open={aConfirmer !== null} onOpenChange={(o) => (o ? null : setAConfirmer(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Workflow strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Retirer le tag {guillemets(aConfirmer?.nom ?? "")}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Une automatisation réagit au retrait de ce tag{FINE}: les groupes d’accès qu’il avait donnés à {eleve.nom} peuvent lui être retirés. Un accès
              acheté ou donné à la main reste, et la progression est gardée.
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={() => (aConfirmer ? retirer(aConfirmer) : undefined)} render={<Button />}>
              Retirer le tag
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CarteFiche>
  );
}

// « Ajouter un tag » : un popover ancré au lien, plutôt qu'une fenêtre pour un seul champ. Le sélecteur crée un tag à la
// volée ; « Ajouter » reste éteint tant que rien n'est choisi. Focus d'ouverture d'UI SDK : au doigt, le popover (le
// clavier d'iOS ne s'ouvre pas tout seul), le premier champ à la souris et au clavier.
function AjouterTag({
  eleve,
  poses,
  ouvert,
  onOuvertChange,
}: {
  eleve: { id: string; nom: string };
  poses: Pose[];
  ouvert: boolean;
  onOuvertChange: (o: boolean) => void;
}) {
  const enEnvoi = useRef(false);
  return (
    <Popover open={ouvert} onOpenChange={(v, details) => (!v && enEnvoi.current ? details.cancel() : onOuvertChange(v))}>
      <PopoverTrigger render={<Button variant="ghost" size="sm" className="-my-1.5 -mr-3.5" />}>
        <Plus strokeWidth={1.75} aria-hidden="true" />
        Ajouter un tag
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 outline-none">
        <FormulaireAjouter
          eleve={eleve}
          poses={poses}
          verrouiller={(v) => {
            enEnvoi.current = v;
          }}
          fermer={() => onOuvertChange(false)}
        />
      </PopoverContent>
    </Popover>
  );
}

function FormulaireAjouter({
  eleve,
  poses,
  verrouiller,
  fermer,
}: {
  eleve: { id: string; nom: string };
  poses: Pose[];
  verrouiller: (v: boolean) => void;
  fermer: () => void;
}) {
  const router = useRouter();
  const contexte = useEtiquettes();
  const [choisis, setChoisis] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const etiquettes = contexte?.etiquettes ?? [];
  const automatiques = choisis.map((id) => etiquettes.find((e) => e.id === id)).filter((e) => e?.emailAuAjout);

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!choisis.length) return setErreur("Choisissez au moins un tag.");
    setErreur(null);
    verrouiller(true);
    demarrer(async () => {
      try {
        const r = await poserTagsEleveAction({ userId: eleve.id, etiquetteIds: choisis });
        if (!r.ok) return setErreur(r.erreur);
        const noms = choisis.map((id) => etiquettes.find((x) => x.id === id)?.nom ?? "").filter(Boolean);
        fermer();
        annoncer(
          noms.length > 1 ? `${noms.length} tags ajoutés à ${eleve.nom}.` : `Tag ${guillemets(noms[0] ?? "")} ajouté à ${eleve.nom}.`,
          r.donnees.automatisations,
        );
        router.refresh();
      } catch (err) {
        console.error(err);
        setErreur(ERREUR_RESEAU);
      } finally {
        verrouiller(false);
      }
    });
  }

  return (
    <form onSubmit={envoyer} noValidate className="grid gap-3">
      <PopoverHeader>
        <PopoverTitle>Ajouter un tag</PopoverTitle>
        <PopoverDescription>Pour vous seul{FINE}; ses automatisations s’appliquent tout de suite</PopoverDescription>
      </PopoverHeader>
      <Field className="gap-1.5">
        <FieldLabel className="sr-only">Tags</FieldLabel>
        <SelecteurEtiquettes
          etiquettes={etiquettes}
          valeur={choisis}
          onChange={(ids) => {
            setChoisis(ids);
            setErreur(null);
          }}
          creer={contexte?.creer}
          exclure={poses.map((p) => p.id)}
          invalide={Boolean(erreur)}
        />
        <FieldDescription>Un nom qui n’existe pas encore crée le tag</FieldDescription>
      </Field>
      {automatiques.length ? (
        <Alert variant="info">
          <Tags strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>
            {automatiques.length > 1 ? "Ces tags déclenchent" : `Le tag ${guillemets(automatiques[0]?.nom ?? "")} déclenche`} un {EMAIL}
            {FINE}: {eleve.nom} le recevra, dans la limite du quota du jour.
          </AlertDescription>
        </Alert>
      ) : null}
      {erreur ? (
        <Alert variant="erreur">
          <CircleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={enCours} onClick={fermer}>
          Annuler
        </Button>
        <Button type="submit" size="sm" chargement={enCours} disabled={!choisis.length}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter
        </Button>
      </div>
    </form>
  );
}
