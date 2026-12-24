"use client";

import { CircleAlert, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { relancerInvitations } from "@/app/(admin)/admin/actions";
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
} from "@/components/ui/alert-dialog";
import { EMAIL, FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import type { ParametresEleves } from "@/lib/validations/eleves";

// Ce que la page sait de la relance du jour (lib/eleves.ts, planRelances), sans les adresses.
export type ResumeRelances = { candidats: number; recents: number; envoyables: number; restantJour: number; lot: number; invalides: number; parJour: number };

const eleves = (n: number) => `${formaterNombre(n)}${INSECABLE}élève${n > 1 ? "s" : ""}`;

// Vue « À relancer » de la liste (accès actif, jamais connecté) : une ligne, ce que la relance du jour peut faire
// (« 20 relances possibles aujourd’hui sur 324 », 2026-11-13 : plus de calcul en deux phrases), et « Renvoyer le lien »
// à tous ceux du jour, confirmé dans une fenêtre qui donne le nombre. 20 relances par jour au plus (quota de Resend, la
// part des connexions reste intacte), les plus anciens inscrits d'abord, jamais deux fois en 7 jours.
export function RelanceInvitations({ recherche, resume }: { recherche: Omit<ParametresEleves, "page" | "filtre">; resume: ResumeRelances }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const { candidats, recents, envoyables, restantJour, lot, invalides, parJour } = resume;
  const restent = envoyables - lot;

  // Ce que la relance du jour peut faire, ou pourquoi le bouton est éteint : une ligne.
  const situation = !envoyables ? (
    `${candidats > 1 ? `Les ${formaterNombre(candidats)} ont` : "Il a"} déjà reçu un lien ces 7 derniers jours`
  ) : !restantJour ? (
    `Plus de relance possible aujourd’hui (${formaterNombre(parJour)} par jour au plus)${FINE}: la suite part demain`
  ) : (
    <>
      <span className="donnee text-sm font-semibold">{formaterNombre(lot)}</span> relance{lot > 1 ? "s" : ""} possible{lot > 1 ? "s" : ""} aujourd’hui
      {lot < candidats ? (
        <>
          {" "}
          sur <span className="donnee text-sm">{formaterNombre(candidats)}</span>
        </>
      ) : null}
    </>
  );

  // Action du bouton de l'alerte : la promesse la garde ouverte pendant l'envoi ; un échec la laisse ouverte avec son message.
  async function confirmer() {
    setErreur(null);
    let r: Awaited<ReturnType<typeof relancerInvitations>>;
    try {
      r = await relancerInvitations({ recherche, attendu: lot });
    } catch (e) {
      console.error(e);
      setErreur("L’envoi n’a pas abouti. Rechargez la page pour voir ce qui est parti, puis réessayez.");
      throw e;
    }
    if (!r.ok) {
      setErreur(r.erreur);
      router.refresh();
      throw new Error(r.erreur);
    }
    const b = r.donnees;
    router.refresh();
    const details = [
      b.invalides ? `${formaterNombre(b.invalides)} adresse${b.invalides > 1 ? "s" : ""} en .invalid${FINE}: lien créé, aucun ${EMAIL} parti.` : "",
      b.recents ? `${eleves(b.recents)} déjà relancé${b.recents > 1 ? "s" : ""} ces 7 derniers jours, laissé${b.recents > 1 ? "s" : ""} de côté.` : "",
      b.restent ? `${formaterNombre(b.restent)} attendent les jours suivants.` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (b.echecs.length) {
      toast.warning(`Lien de connexion renvoyé à ${eleves(b.envoyes)}, ${formaterNombre(b.echecs.length)} non parti${b.echecs.length > 1 ? "s" : ""}.`, {
        description: `${b.echecs.join(", ")}${FINE}: réessayez depuis le menu de leur ligne. ${details}`.trim(),
      });
    } else {
      toast.success(`Lien de connexion renvoyé à ${eleves(b.envoyes)}.`, { description: details || undefined });
    }
  }

  if (!candidats) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-line bg-surface px-3.5 py-2 dark:border-line-strong">
      <p className="min-w-0 flex-[1_1_14rem] text-sm text-ink-2">{situation}</p>
      <Button variant="outline" size="sm" disabled={!lot} onClick={() => setOuvert(true)} className="@max-[560px]:w-full">
        <Mail strokeWidth={1.75} aria-hidden="true" />
        {lot ? `Renvoyer le lien à ${eleves(lot)}` : "Renvoyer le lien"}
      </Button>

      <AlertDialog
        open={ouvert}
        onOpenChange={(o) => {
          setOuvert(o);
          setErreur(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia ton="neutre">
              <Mail strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Renvoyer le lien de connexion à {eleves(lot)}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription render={<div />} className="grid gap-2">
              <p>
                {lot > 1 ? "Chacun reçoit" : "L’élève reçoit"} un nouveau lien de connexion par {EMAIL}, sans mot de passe, pour son accès actif.
              </p>
              {restent ? (
                <p>
                  {formaterNombre(restent)} autre{restent > 1 ? "s attendent" : " attend"} les jours suivants{FINE}: {formaterNombre(parJour)} relances par jour
                  au plus, pour garder le quota d’{EMAIL}s des connexions.
                </p>
              ) : null}
              {recents ? (
                <p>
                  {eleves(recents)} relancé{recents > 1 ? "s" : ""} ces 7 derniers jours {recents > 1 ? "sont laissés" : "est laissé"} de côté.
                </p>
              ) : null}
              {invalides ? (
                <p>
                  Dont {formaterNombre(invalides)} adresse{invalides > 1 ? "s" : ""} en .invalid{FINE}: le lien est créé, aucun {EMAIL} n’y part.
                </p>
              ) : null}
            </AlertDialogDescription>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={confirmer} disabled={Boolean(erreur)} render={<Button />}>
              <Mail strokeWidth={1.75} aria-hidden="true" />
              Renvoyer à {eleves(lot)}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
