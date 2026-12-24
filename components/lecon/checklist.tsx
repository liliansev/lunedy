"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerChecklist } from "@/app/(eleve)/formations/actions";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { FINE, typographie } from "@/lib/typographie";

// Check-list : cases de 18 px ; une étape cochée garde son encre (on relit une liste de garde-fous), la case cochée
// suffit à le dire. Chaque clic se voit tout de suite ; les envois partent l'un après l'autre pour qu'un ancien
// n'écrase pas un récent. Règle du serveur (B-42) : chaque case envoyée recompte la liste, tout coché valide la leçon,
// une case manquante la rouvre ; dite en une phrase sous la liste. Une leçon validée avant l'ajout d'une étape le reste
// jusqu'à la prochaine case touchée : le bandeau le dit, en une phrase, à la place de la règle, pour que le fil et la
// check-list ne se contredisent pas. Un envoi refusé ne revient en arrière que s'il est le dernier de la file : les
// suivants portent tout l'ensemble coché et le serveur garde le leur (R-ELE-3). Après chaque envoi réussi, l'écran
// reprend l'état enregistré. Refus explicite du serveur (session expirée, liste modifiée), distinct d'une coupure
// réseau.
class Refus extends Error {}

export function Checklist({
  leconId,
  elements,
  cochesInitiales,
  validee = false,
}: {
  leconId: string;
  elements: { id: string; texte: string }[];
  cochesInitiales: string[];
  validee?: boolean;
}) {
  const router = useRouter();
  const suivi = useSuiviLecons();
  const [coches, setCoches] = useState(() => new Set(cochesInitiales));
  const enregistrees = useRef(new Set(cochesInitiales));
  // État de la leçon selon le serveur après le dernier envoi réussi, et numéro du dernier envoi demandé
  const termineeServeur = useRef(validee);
  const dernierEnvoi = useRef(0);
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const total = elements.length;

  // Une étape supprimée depuis le dernier envoi peut rester dans l'ensemble : seules celles de la liste comptent.
  const compter = (ensemble: ReadonlySet<string>) => elements.filter((e) => ensemble.has(e.id)).length;

  function basculer(id: string, coche: boolean) {
    const suivant = new Set(coches);
    if (coche) suivant.add(id);
    else suivant.delete(id);
    setCoches(suivant);
    // Le serveur valide quand tout est coché et rouvre sinon : le fil le montre tout de suite.
    const avant = suivi ? suivi.estTerminee(leconId, validee) : validee;
    const finie = compter(suivant) === total;
    if (finie !== avant) suivi?.marquer(leconId, finie);
    const numero = ++dernierEnvoi.current;

    file.current = file.current.then(async () => {
      // Lu au moment de l'envoi, après les envois précédents de la file.
      const etaitFinie = termineeServeur.current;
      try {
        const r = await enregistrerChecklist({ leconId, coches: [...suivant] });
        if (!r.ok) throw new Refus(r.erreur);
        enregistrees.current = suivant;
        termineeServeur.current = r.donnees.terminee;
        // Dernier envoi de la file : l'écran et le fil prennent l'état enregistré (il annule un retour arrière précédent).
        if (numero === dernierEnvoi.current) {
          setCoches(new Set(suivant));
          suivi?.marquer(leconId, r.donnees.terminee);
        }
        if (r.donnees.terminee !== etaitFinie) {
          if (r.donnees.terminee) toast.success(`Tout est vérifié${FINE}: la leçon est validée.`);
          startTransition(() => router.refresh());
        }
      } catch (erreur) {
        console.error(erreur);
        // Refus du serveur : son message, en français ; coupure réseau : jamais le message brut du navigateur.
        toast.error(erreur instanceof Refus ? erreur.message : "La case n’a pas été enregistrée. Vérifiez votre connexion.");
        // Un envoi plus récent attend : il porte cette case avec les autres, l'écran le garde tel quel.
        if (numero !== dernierEnvoi.current) return;
        // Dernier de la file : retour à l'état enregistré, l'écran ne promet pas ce que le serveur n'a pas gardé.
        setCoches(new Set(enregistrees.current));
        suivi?.marquer(leconId, termineeServeur.current);
      }
    });
  }

  const faites = compter(coches);
  const affichee = suivi ? suivi.estTerminee(leconId, validee) : validee;
  const nouvelles = affichee && faites < total ? total - faites : 0;

  return (
    <div className="grid max-w-lecon">
      {/* Compte écrit comme partout dans la leçon (2026-11-13) : « 5/6 » en mono, à droite de la barre, comme le quiz. */}
      <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <Progress value={total ? (faites / total) * 100 : 0} aria-label="Étapes cochées">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
        <span className="donnee text-xs text-ink-2" aria-live="polite">
          <span aria-hidden="true">
            {faites}/{total}
          </span>
          <span className="sr-only">
            {faites} étape{faites > 1 ? "s" : ""} cochée{faites > 1 ? "s" : ""} sur {total}
          </span>
        </span>
      </div>
      {nouvelles ? (
        <p className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3.5 py-2.5 text-[0.9375rem] text-ink-2">
          <Check className="size-4 shrink-0 text-success" strokeWidth={2.25} aria-hidden="true" />
          <span>
            <b className="font-semibold text-success-text">Leçon validée</b> avant l’ajout de {nouvelles} étape{nouvelles > 1 ? "s" : ""}.{" "}
            {nouvelles > 1 ? "Cochez-les aussi" : "Cochez-la aussi"} pour qu’elle le reste.
          </span>
        </p>
      ) : null}
      {elements.map(({ id, texte }) => {
        const coche = coches.has(id);
        return (
          <label key={id} className="grid cursor-pointer grid-cols-[18px_minmax(0,1fr)] items-start gap-3 border-t border-line py-3 text-[0.9375rem]">
            <Checkbox className="mt-0.5" checked={coche} onCheckedChange={(valeur) => basculer(id, valeur === true)} />
            <span>{typographie(texte)}</span>
          </label>
        );
      })}
      {nouvelles ? null : (
        <p className="texte-meta border-t border-line pt-3 text-ink-3">La leçon se valide quand tout est coché, et se rouvre si vous décochez une étape.</p>
      )}
    </div>
  );
}
