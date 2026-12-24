"use client";

import { CircleAlert, PowerOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { basculerQuestionnaire, supprimerQuestionnaire } from "@/app/(admin)/admin/questionnaires/actions";
import { Button } from "@/components/admin/controles";
import { MenuEntete } from "@/components/admin/entete-page";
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
import { MenuItem, MenuItemIcon } from "@/components/ui/menu";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre, nomCite } from "@/lib/typographie";

// Menu « … » d'un questionnaire : « Supprimer » (l'export CSV est dans l'onglet Résultats, avec ses filtres). Avec des réponses, la suppression est
// refusée (preuve pour l'audit) : la fenêtre le dit et propose de le désactiver à la place.
export function MenuQuestionnaire({ id, titre, actif, reponses }: { id: string; titre: string; actif: boolean; reponses: number }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function supprimer() {
    setErreur(null);
    const r = await supprimerQuestionnaire({ id }).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("questionnaires, suppression", e) }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Questionnaire supprimé.");
    router.push("/admin/questionnaires");
  }

  async function desactiver() {
    setErreur(null);
    const r = await basculerQuestionnaire({ id, actif: false }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("questionnaires, désactivation", e),
    }));
    if (!r.ok) {
      setErreur(r.erreur);
      throw new Error(r.erreur);
    }
    toast.success("Questionnaire désactivé.", { description: "Ses réponses restent dans les résultats." });
    router.refresh();
  }

  return (
    <>
      <MenuEntete>
        <MenuItem destructive onSelect={() => setOuvert(true)}>
          <MenuItemIcon>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Supprimer le questionnaire
        </MenuItem>
      </MenuEntete>

      <AlertDialog
        open={ouvert}
        onOpenChange={(o) => {
          setOuvert(o);
          if (o) setErreur(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia ton={reponses ? "neutre" : "erreur"}>
              {reponses ? <PowerOff strokeWidth={1.75} aria-hidden="true" /> : <Trash2 strokeWidth={1.75} aria-hidden="true" />}
            </AlertDialogMedia>
            <AlertDialogTitle>{reponses ? `${nomCite(titre)} ne se supprime pas` : `Supprimer ${nomCite(titre)}${FINE}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {reponses
                ? `Il a ${formaterNombre(reponses)} réponse${reponses > 1 ? "s" : ""}, gardée${reponses > 1 ? "s" : ""} comme preuve pour l’audit. ${actif ? `Désactivez-le${FINE}: les stagiaires ne le verront plus.` : "Il est déjà désactivé."}`
                : "Ses questions sont effacées. Aucun stagiaire n’y a répondu."}
            </AlertDialogDescription>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                {erreur}
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{reponses && !actif ? "Fermer" : "Annuler"}</AlertDialogClose>
            {reponses ? (
              actif ? (
                <AlertDialogClose value="confirm" action={desactiver} render={<Button />}>
                  <PowerOff strokeWidth={1.75} aria-hidden="true" />
                  Désactiver
                </AlertDialogClose>
              ) : null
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
