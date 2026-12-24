"use client";

import { CircleAlert, Info, Signature, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { signerGrilleAction } from "@/app/(jury)/jury/actions";
import { Button } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { decisionAffichee } from "@/components/jury/barre-totaux";
import { quand } from "@/components/jury/format-jury";
import { peutSigner, type StatutPassage } from "@/components/jury/regles";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { echecAction } from "@/lib/action-echouee";
import type { ObjetEvalue, ResultatGrille } from "@/lib/qualiopi/jury/calcul";
import { FINE, formaterNombre } from "@/lib/typographie";

// Signature du juré (pavé de signature partagé avec l'émargement, components/qualiopi/pave-signature.tsx), au nom de
// son compte. L'action principale de l'écran, en jaune : - grille pas encore figée : « Signer la grille », désactivé
// tant qu'un critère reste à noter (la raison est dite) ; la synthèse vide est un simple avertissement. La première
// signature fige la grille pour tous les jurés ; - grille figée par un autre juré : « Ajouter ma signature » sur le
// même contenu ; - déjà signée par ce juré : la date de sa signature. Avant d'envoyer, les observations et la synthèse
// en cours de saisie sont enregistrées (`vider`).
export function SignerGrille({
  passageId,
  candidat,
  moiNom,
  resultat,
  objet,
  statut,
  fige,
  monSigneLe,
  syntheseVide,
  aujourdhui,
  desactive,
  vider,
}: {
  passageId: string;
  candidat: string;
  moiNom: string;
  resultat: ResultatGrille;
  objet: ObjetEvalue;
  statut: StatutPassage;
  fige: boolean;
  monSigneLe: string | null;
  syntheseVide: boolean;
  aujourdhui: string;
  // Grille figée ailleurs pendant la notation : recharger d'abord
  desactive: boolean;
  vider: () => Promise<boolean>;
}) {
  const router = useRouter();
  const idRaison = useId();
  const [ouvert, setOuvert] = useState(false);
  const [trace, setTrace] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  if (monSigneLe) {
    return (
      <Etat ton="succes" detail={quand(monSigneLe, aujourdhui)}>
        Vous avez signé
      </Etat>
    );
  }

  const verdict = fige ? ({ ok: true } as const) : peutSigner(resultat, statut);
  const libelle = fige ? "Ajouter ma signature" : "Signer la grille";
  const decision = decisionAffichee(resultat, objet);

  function signer() {
    if (!trace) return setErreur("Signez dans le cadre.");
    setErreur(null);
    demarrer(async () => {
      try {
        if (!(await vider())) {
          setErreur(`Une observation ou la synthèse n’est pas enregistrée${FINE}: fermez cette fenêtre, réglez-la, puis signez.`);
          return;
        }
        const r = await signerGrilleAction({ passageId, trace });
        if (!r.ok) {
          setErreur(r.erreur);
          return;
        }
        toast.success(r.fige ? "Grille signée et figée." : "Signature ajoutée.");
        setOuvert(false);
        router.refresh();
      } catch (e) {
        setErreur(echecAction("jury, signature", e));
      }
    });
  }

  return (
    <div id="signature" className="grid gap-2">
      <Button
        variant="jaune"
        className="w-full"
        disabled={!verdict.ok || desactive}
        focusableWhenDisabled
        aria-describedby={verdict.ok ? undefined : idRaison}
        onClick={() => {
          setErreur(null);
          setTrace(null);
          setOuvert(true);
        }}
      >
        <Signature strokeWidth={1.75} aria-hidden="true" />
        {libelle}
      </Button>
      {!verdict.ok ? (
        <p id={idRaison} className="texte-meta text-ink-3">
          {verdict.raison}
        </p>
      ) : null}

      <Dialog open={ouvert} onOpenChange={(o) => (enCours ? null : setOuvert(o))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{libelle}</DialogTitle>
            <DialogDescription>
              {candidat} · {decision.long} ·{" "}
              <span className="donnee">
                {formaterNombre(resultat.scoreTotal)}/{formaterNombre(resultat.scoreMax)}
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {fige ? (
              <Alert>
                <Info strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>La grille est déjà signée et figée. Votre signature s’ajoute à la sienne, sur le même contenu.</AlertDescription>
              </Alert>
            ) : (
              <Alert>
                <Info strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>Votre signature fige la grille{FINE}: plus aucune note ne pourra changer, pour aucun juré.</AlertDescription>
              </Alert>
            )}
            {syntheseVide && !fige ? (
              <Alert variant="attention">
                <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>La synthèse est vide. Vous pouvez signer quand même.</AlertDescription>
              </Alert>
            ) : null}
            <div className="grid gap-1.5">
              <PaveSignature onChange={setTrace} libelle="Votre signature" disabled={enCours} />
              <p className="texte-meta text-ink-3">
                Signé au nom de <span className="font-medium text-ink-2">{moiNom}</span>. Une signature enregistrée ne se modifie plus.
              </p>
            </div>
            {erreur ? (
              <Alert variant="erreur">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" type="button" disabled={enCours} />}>Annuler</DialogClose>
            <Button variant="jaune" onClick={signer} chargement={enCours}>
              <Signature strokeWidth={1.75} aria-hidden="true" />
              Signer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
