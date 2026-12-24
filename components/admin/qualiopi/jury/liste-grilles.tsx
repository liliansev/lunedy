"use client";

import { Archive, ArchiveRestore, CircleAlert, Copy, MoreHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { archiverGrilleAction, dupliquerGrilleAction, supprimerGrilleAction } from "@/app/(admin)/admin/grilles/actions";
import { Button } from "@/components/admin/controles";
import { MenuEntete } from "@/components/admin/entete-page";
import { Etat } from "@/components/etat";
import { Alert } from "@/components/ui/alert";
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
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { resumeCompetences } from "@/lib/qualiopi/jury/import-tableau";
import { FINE, formaterNombre, INSECABLE, nomCite } from "@/lib/typographie";

export type GrilleLigne = {
  id: string;
  titre: string;
  certification: string;
  criteres: number[];
  epreuves: number;
  archivee: boolean;
};

const epreuvesUtilisees = (n: number) => (n ? `Utilisée par ${formaterNombre(n)}${INSECABLE}épreuve${n > 1 ? "s" : ""}` : "Aucune épreuve");

// Liste des grilles (page /admin/grilles) : une ligne par grille, son titre (lien vers l'éditeur), la certification visée,
// sa taille (« 9 compétences × 3 critères ») et les épreuves qui l'utilisent ; une grille sans compétence dit « À
// compléter » (elle n'est pas proposée aux épreuves). Le menu « … » de chaque ligne : dupliquer, archiver, supprimer.
export function ListeGrilles({ grilles }: { grilles: GrilleLigne[] }) {
  return (
    <ul aria-label="Grilles d’évaluation">
      {grilles.map((g) => (
        <li key={g.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line px-ligne py-3.5 first:border-t-0">
          <div className="grid min-w-0 gap-0.5">
            <Link
              href={`/admin/grilles/${g.id}`}
              className="relative truncate text-sm font-semibold text-ink transition-colors hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
            >
              {g.titre}
            </Link>
            <p className="texte-meta truncate text-ink-3">{g.certification}</p>
            <p className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
              {g.criteres.length ? <span>{resumeCompetences(g.criteres)}</span> : <Etat ton="creux">Compétences à écrire</Etat>}
              <span>{epreuvesUtilisees(g.epreuves)}</span>
            </p>
          </div>
          <ActionsGrille grille={g} />
        </li>
      ))}
    </ul>
  );
}

// Menu « … » d'une grille, sur sa ligne ou dans l'en-tête de l'éditeur (`entete`) : dupliquer (la copie s'ouvre),
// archiver ou désarchiver (annulable), supprimer (confirmé). Une grille qu'une épreuve utilise ne se supprime pas : la
// fenêtre le dit et propose de l'archiver.
export function ActionsGrille({ grille, entete = false }: { grille: Pick<GrilleLigne, "id" | "titre" | "epreuves" | "archivee">; entete?: boolean }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [suppression, setSuppression] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const { id, titre, epreuves, archivee } = grille;

  function dupliquer() {
    demarrer(async () => {
      const r = await dupliquerGrilleAction({ id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("grilles, duplication", e) }));
      if (!r.ok) return void toast.error(r.erreur);
      toast.success("Copie créée.", { description: r.donnees.titre });
      router.push(`/admin/grilles/${r.donnees.id}`);
    });
  }

  async function archiver(valeur: boolean, { annonce = true }: { annonce?: boolean } = {}) {
    const r = await archiverGrilleAction({ id, archivee: valeur }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("grilles, archivage", e),
    }));
    if (!r.ok) {
      toast.error(r.erreur);
      return false;
    }
    router.refresh();
    if (!annonce) return true;
    if (valeur)
      toastAnnulable("Grille archivée.", () => void archiver(false, { annonce: false }), { description: "Elle n’est plus proposée aux nouvelles épreuves" });
    else toast.success("Grille désarchivée.", { description: "Elle est de nouveau proposée aux épreuves" });
    return true;
  }

  async function supprimer() {
    setErreur(null);
    const r = await supprimerGrilleAction({ id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("grilles, suppression", e) }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Grille supprimée.");
    if (entete) router.push("/admin/grilles");
    else router.refresh();
  }

  async function archiverPlutot() {
    if (!(await archiver(true))) throw new Error("archivage refusé");
  }

  const elements = (
    <>
      <MenuItem onSelect={dupliquer} disabled={enCours}>
        <MenuItemIcon>
          <Copy strokeWidth={1.75} aria-hidden="true" />
        </MenuItemIcon>
        Dupliquer
      </MenuItem>
      <MenuItem
        onSelect={() =>
          demarrer(async () => {
            await archiver(!archivee);
          })
        }
        disabled={enCours}
      >
        <MenuItemIcon>{archivee ? <ArchiveRestore strokeWidth={1.75} aria-hidden="true" /> : <Archive strokeWidth={1.75} aria-hidden="true" />}</MenuItemIcon>
        {archivee ? "Désarchiver" : "Archiver"}
      </MenuItem>
      <MenuSeparator />
      <MenuItem destructive onSelect={() => setSuppression(true)}>
        <MenuItemIcon>
          <Trash2 strokeWidth={1.75} aria-hidden="true" />
        </MenuItemIcon>
        Supprimer la grille
      </MenuItem>
    </>
  );

  return (
    <>
      {entete ? (
        <MenuEntete>{elements}</MenuEntete>
      ) : (
        <Menu>
          <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${titre}`} />}>
            <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
          </MenuTrigger>
          <MenuContent align="end" className="w-56">
            {elements}
          </MenuContent>
        </Menu>
      )}

      <AlertDialog
        open={suppression}
        onOpenChange={(o) => {
          setSuppression(o);
          if (o) setErreur(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia ton={epreuves ? "neutre" : "erreur"}>
              {epreuves ? <Archive strokeWidth={1.75} aria-hidden="true" /> : <Trash2 strokeWidth={1.75} aria-hidden="true" />}
            </AlertDialogMedia>
            <AlertDialogTitle>{epreuves ? `${nomCite(titre)} ne se supprime pas` : `Supprimer ${nomCite(titre)}${FINE}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {epreuves
                ? `${epreuvesUtilisees(epreuves)}. ${archivee ? "Elle est déjà archivée." : `Archivez-la${FINE}: elle ne sera plus proposée aux nouvelles épreuves.`}`
                : "Ses compétences et ses critères sont effacés. Aucune épreuve ne l’utilise."}
            </AlertDialogDescription>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                {erreur}
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{epreuves && archivee ? "Fermer" : "Annuler"}</AlertDialogClose>
            {epreuves ? (
              archivee ? null : (
                <AlertDialogClose value="confirm" action={archiverPlutot} render={<Button />}>
                  <Archive strokeWidth={1.75} aria-hidden="true" />
                  Archiver
                </AlertDialogClose>
              )
            ) : (
              <AlertDialogClose value="confirm" action={supprimer} render={<Button variant="destructive" />}>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
                Supprimer
              </AlertDialogClose>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
