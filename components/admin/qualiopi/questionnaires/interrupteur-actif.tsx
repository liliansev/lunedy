"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { basculerQuestionnaire } from "@/app/(admin)/admin/questionnaires/actions";
import { Field, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { echecAction } from "@/lib/action-echouee";
import { guillemets } from "@/lib/typographie";

// Message après une activation qui en a désactivé d'autres (un seul questionnaire actif par type et par portée).
export function annoncerDesactives(desactives: string[]) {
  if (!desactives.length) return undefined;
  return desactives.length === 1
    ? `${guillemets(desactives[0])}, de même type et de même portée, est désactivé.`
    : `${desactives.length} questionnaires de même type et de même portée sont désactivés.`;
}

// Interrupteur « Actif » d'un questionnaire, sur sa ligne de la liste et dans l'en-tête de sa page (`libelle` : le mot
// « Actif » écrit à côté) : bascule aussitôt (optimiste), dit ce qu'une activation a désactivé, revient en arrière et le
// dit si le serveur refuse. C'est le seul endroit où l'état se règle.
export function InterrupteurActif({ id, titre, actif, libelle = false }: { id: string; titre: string; actif: boolean; libelle?: boolean }) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  const [affiche, poser] = useOptimistic(actif);

  function basculer(valeur: boolean) {
    demarrer(async () => {
      poser(valeur);
      const r = await basculerQuestionnaire({ id, actif: valeur }).catch((e: unknown) => ({
        ok: false as const,
        erreur: echecAction("questionnaires, activation", e),
      }));
      if (!r.ok) toast.error(r.erreur);
      else toast.success(valeur ? "Questionnaire activé." : "Questionnaire désactivé.", { description: annoncerDesactives(r.donnees.desactives) });
      router.refresh();
    });
  }

  if (!libelle) return <Switch checked={affiche} onCheckedChange={(v) => basculer(v)} aria-label={`${titre} actif`} />;
  return (
    <Field orientation="horizontal" className="w-auto items-center gap-2.5">
      <FieldLabel className="text-sm font-medium text-ink-2">Actif</FieldLabel>
      <Switch checked={affiche} onCheckedChange={(v) => basculer(v)} />
    </Field>
  );
}
