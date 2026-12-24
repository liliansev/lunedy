"use client";

import { FilePlus2, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { actualiserFactures, creerBrouillon, oublierFacture } from "@/app/(admin)/admin/sessions/facturation-actions";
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
import { echecAction } from "@/lib/action-echouee";
import { FINE, nomCite } from "@/lib/typographie";

const montant = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

type Reponse<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Lance l'action, dit le résultat, puis relit la page : un refus peut aussi avoir changé la liste (facture à vérifier)
function useAction() {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const lancer = <T,>(quoi: string, action: () => Promise<Reponse<T>>, reussi: (donnees: T) => void) =>
    demarrer(async () => {
      try {
        const r = await action();
        if (r.ok) reussi(r.donnees);
        else toast.error(r.erreur);
      } catch (e) {
        toast.error(echecAction(quoi, e));
      }
      router.refresh();
    });
  return [enCours, lancer] as const;
}

export function CreerBrouillon({
  sessionId,
  payeur,
  nom,
  totalCentimes,
  outil,
  desactive,
}: {
  sessionId: string;
  payeur: string;
  nom: string;
  totalCentimes: number;
  outil: string;
  desactive: boolean;
}) {
  const [enCours, lancer] = useAction();
  return (
    <Button
      variant="outline"
      size="sm"
      className="w-fit"
      disabled={desactive}
      chargement={enCours}
      onClick={() =>
        lancer(
          "session, brouillon de facture",
          () => creerBrouillon({ sessionId, payeur, totalCentimes }),
          ({ ecart }) =>
            ecart
              ? toast.warning(`Brouillon créé chez ${outil}, avec un écart de ${montant.format(ecart / 100)}.`, {
                  description: "Vérifiez le total avant de valider.",
                })
              : toast.success(`Brouillon créé chez ${outil}.`, { description: nom }),
        )
      }
    >
      <FilePlus2 strokeWidth={1.75} aria-hidden="true" />
      Créer le brouillon
      <span className="sr-only">{` pour ${nom}`}</span>
    </Button>
  );
}

export function Actualiser({ sessionId }: { sessionId: string }) {
  const [enCours, lancer] = useAction();
  return (
    <Button
      variant="outline"
      size="sm"
      chargement={enCours}
      onClick={() =>
        lancer(
          "session, état des factures",
          () => actualiserFactures({ sessionId }),
          ({ retirees, aVerifier }) => {
            if (retirees)
              toast.info(retirees > 1 ? "Des factures ont été supprimées ou annulées." : "Une facture a été supprimée ou annulée.", {
                description: `${retirees > 1 ? "Leurs" : "Ses"} stagiaires sont de nouveau à facturer.`,
              });
            else if (!aVerifier) toast.success("Factures à jour.");
            if (aVerifier) toast.warning(aVerifier > 1 ? `${aVerifier} factures restent à vérifier.` : "Une facture reste à vérifier.");
          },
        )
      }
    >
      <RefreshCw strokeWidth={1.75} aria-hidden="true" />
      Actualiser
    </Button>
  );
}

export function OublierFacture({ id, payeur, outil, relier }: { id: string; payeur: string; outil: string; relier: boolean }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);

  // La promesse garde la fenêtre ouverte, un échec aussi
  async function retirer() {
    const r = await oublierFacture({ factureId: id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("session, facture retirée", e) }));
    if (!r.ok) {
      toast.error(r.erreur);
      router.refresh();
      throw new Error(r.erreur);
    }
    toast.success("Facture retirée du suivi.");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>
        Retirer
        <span className="sr-only">{` la facture de ${payeur}`}</span>
      </Button>
      <AlertDialog open={ouvert} onOpenChange={setOuvert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>{`Retirer la facture de ${nomCite(payeur)}${FINE}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {relier
                ? `Relier de nouveau son compte ${outil} reprend le suivi. Si vous la retirez, ses stagiaires redeviennent à facturer ici, alors que la facture existe toujours chez ${outil}.`
                : `Ses stagiaires redeviennent à facturer ici. Vérifiez d’abord que ce brouillon n’existe pas chez ${outil}, pour ne pas facturer deux fois.`}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={retirer} render={<Button variant="destructive" />}>
              Retirer
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
