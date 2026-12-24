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
      <span>
        Créer<span className="max-[560px]:sr-only"> le brouillon</span>
      </span>
      <span className="sr-only">{` pour ${nom}`}</span>
    </Button>
  );
}

// Un brouillon par payeur, à la suite, après une seule confirmation. Un refus n'arrête pas les autres ; le bilan nomme les
// payeurs à reprendre.
export function CreerBrouillons({
  sessionId,
  outil,
  payeurs,
  total,
}: {
  sessionId: string;
  outil: string;
  payeurs: { cle: string; nom: string; totalCentimes: number }[];
  total: string;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const n = payeurs.length;

  async function creer() {
    const refus: string[] = [];
    const ecarts: string[] = [];
    for (const p of payeurs) {
      const r = await creerBrouillon({ sessionId, payeur: p.cle, totalCentimes: p.totalCentimes }).catch((e: unknown) => ({
        ok: false as const,
        erreur: echecAction("session, brouillons de facture", e),
      }));
      if (!r.ok) refus.push(p.nom);
      else if (r.donnees.ecart) ecarts.push(p.nom);
    }
    const crees = n - refus.length;
    if (refus.length)
      toast.error(`${crees} brouillon${crees > 1 ? "s" : ""} sur ${n} créé${crees > 1 ? "s" : ""} chez ${outil}.`, {
        description: `À reprendre un par un${FINE}: ${refus.join(", ")}.`,
      });
    else if (ecarts.length) toast.warning(`${crees} brouillons créés chez ${outil}.`, { description: `Total à vérifier${FINE}: ${ecarts.join(", ")}.` });
    else toast.success(`${crees} brouillons créés chez ${outil}.`);
    router.refresh();
  }

  return (
    <>
      <Button size="sm" onClick={() => setOuvert(true)}>
        <FilePlus2 strokeWidth={1.75} aria-hidden="true" />
        {`Créer les ${n} brouillons`}
      </Button>
      <AlertDialog open={ouvert} onOpenChange={setOuvert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Créer ${n} brouillons chez ${outil}${FINE}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {`Un brouillon par payeur, ${total} en tout. Rien ne part au client${FINE}: vous relisez et validez chaque facture chez ${outil}.`}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={creer} render={<Button />}>
              Créer les brouillons
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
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
