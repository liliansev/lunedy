"use client";

import { Copy, MoreHorizontal, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { dupliquerFormation, supprimerFormation } from "@/app/(admin)/admin/formations/actions";
import { Button } from "@/components/admin/controles";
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
import type { DonneesToast } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { FINE, guillemets, nomCite } from "@/lib/typographie";

// Menu « … » d'une formation (liste des formations) : Dupliquer, puis Supprimer, proposé seulement pour une formation
// jamais publiée et sans trace d'élève (le serveur revérifie, automatisations comprises). Pas d'archivage : une formation
// n'a pas de colonne pour cela, et « Repasser en brouillon » la cache déjà des élèves (voir corrections.md).
export function ActionsFormation({ id, titre, supprimable, className }: { id: string; titre: string; supprimable: boolean; className?: string }) {
  const router = useRouter();
  const [aSupprimer, setASupprimer] = useState(false);
  const [suppression, setSuppression] = useState(false);
  const [enCours, demarrer] = useTransition();

  function dupliquer() {
    const attente = toast.loading(`Copie de ${guillemets(titre)}…`);
    demarrer(async () => {
      try {
        const r = await dupliquerFormation({ id });
        if (!r.ok) return void toast.error(r.erreur, { id: attente });
        const ouvrir = { label: "Ouvrir", onAction: () => router.push(`/admin/formations/${r.donnees.id}`) };
        const { fichiersNonCopies, leconsSansFichiers } = r.donnees;
        if (fichiersNonCopies || leconsSansFichiers)
          // Une partie des fichiers joints n'a pas suivi : la copie existe, mais ses liens vers ces fichiers sont cassés.
          toast.warning(`Copie créée en brouillon, avec des fichiers joints manquants.`, {
            id: attente,
            description: `${fichiersNonCopies ? `${fichiersNonCopies} fichier${fichiersNonCopies > 1 ? "s" : ""} non copié${fichiersNonCopies > 1 ? "s" : ""}` : ""}${fichiersNonCopies && leconsSansFichiers ? ", " : ""}${leconsSansFichiers ? `fichiers de ${leconsSansFichiers} leçon${leconsSansFichiers > 1 ? "s" : ""} non copiés` : ""}${FINE}: leurs liens sont cassés dans la copie. Les vidéos sont aussi à renvoyer.`,
            duration: Infinity,
            data: { fermeture: true } satisfies DonneesToast,
            action: ouvrir,
          });
        else toast.success(`Copie créée en brouillon${FINE}: les vidéos sont à renvoyer.`, { id: attente, action: ouvrir });
        router.refresh();
      } catch (erreur) {
        toast.error(echecAction("formations, copie", erreur), { id: attente });
      }
    });
  }

  // Action de la fenêtre : elle reste ouverte (bouton en attente) jusqu'à la réponse, et le reste si la suppression échoue.
  async function supprimer() {
    let r: Awaited<ReturnType<typeof supprimerFormation>>;
    setSuppression(true);
    try {
      r = await supprimerFormation({ id });
    } catch (erreur) {
      toast.error(echecAction("formations, suppression", erreur));
      throw erreur;
    } finally {
      setSuppression(false);
    }
    if (!r.ok) {
      toast.error(r.erreur);
      throw new Error(r.erreur);
    }
    toast(`${guillemets(titre)} supprimée.`);
    router.refresh();
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions de ${guillemets(titre)}`} className={className} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-60">
          <MenuItem disabled={enCours} onSelect={dupliquer}>
            <MenuItemIcon>
              <Copy strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Dupliquer
          </MenuItem>
          {supprimable ? (
            <>
              <MenuSeparator />
              <MenuItem destructive onSelect={() => setASupprimer(true)}>
                <MenuItemIcon>
                  <Trash2 strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Supprimer
              </MenuItem>
            </>
          ) : null}
        </MenuContent>
      </Menu>

      <AlertDialog open={aSupprimer} onOpenChange={(ouvert) => setASupprimer(ouvert)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer {nomCite(titre)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              Elle n’a jamais été publiée et aucun élève n’y a laissé de trace. Ses modules, ses leçons et leur contenu sont effacés définitivement{FINE}; les
              fichiers de ses vidéos restent stockés.
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={supprimer} render={<Button variant="destructive" chargement={suppression} />}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              Supprimer la formation
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
