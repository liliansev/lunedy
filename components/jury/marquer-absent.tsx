"use client";

import { CircleAlert, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { marquerAbsentAction } from "@/app/(jury)/jury/actions";
import { Button } from "@/components/admin/controles";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { deNom, FINE } from "@/lib/typographie";

// Candidat absent : la grille ne se note plus et ne se signe pas (les notes déjà posées restent, sans effet). Confirmé
// par une alerte, puis « Annuler » 10 s dans le toast ; l'absence notée par erreur s'annule aussi plus tard, tant que la
// grille n'est pas signée.
export function MarquerAbsent({ passageId, candidat, absent, desactive }: { passageId: string; candidat: string; absent: boolean; desactive: boolean }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  async function changer(valeur: boolean) {
    const r = await marquerAbsentAction({ passageId, absent: valeur });
    if (!r.ok) throw new Error(r.erreur);
    router.refresh();
  }

  // Action de l'alerte : la promesse la garde ouverte ; un échec la laisse ouverte avec son message
  async function confirmer() {
    setErreur(null);
    try {
      await changer(true);
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : echecAction("jury, absence", e));
      throw e;
    }
    toastAnnulable(`Absence ${deNom(candidat)} notée.`, () => annuler());
  }

  function annuler() {
    demarrer(async () => {
      try {
        await changer(false);
        toast.success("Absence annulée.");
      } catch (e) {
        toast.error(e instanceof Error && e.message ? e.message : echecAction("jury, absence", e));
      }
    });
  }

  if (absent) {
    return (
      <Button type="button" variant="outline" size="sm" className="w-full" onClick={annuler} chargement={enCours} disabled={desactive}>
        Annuler l’absence
      </Button>
    );
  }

  return (
    <AlertDialog onOpenChange={() => setErreur(null)}>
      <AlertDialogTrigger render={<Button type="button" variant="ghost" size="sm" className="w-full" disabled={desactive} />}>
        <UserX strokeWidth={1.75} aria-hidden="true" />
        Candidat absent
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia ton="neutre">
            <UserX strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Noter l’absence {deNom(candidat)}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>La grille ne se notera plus et ne se signera pas. Vous pourrez annuler tant qu’elle n’est pas signée.</AlertDialogDescription>
          {erreur ? (
            <Alert variant="erreur">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>{erreur}</AlertDescription>
            </Alert>
          ) : null}
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
          <AlertDialogClose value="confirm" action={confirmer} render={<Button />}>
            Noter l’absence
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
