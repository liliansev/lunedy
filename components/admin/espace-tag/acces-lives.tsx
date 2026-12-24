"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { basculerReglageBootcamp } from "@/app/(admin)/admin/groupes/[id]/actions";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { FINE, guillemets } from "@/lib/typographie";

// « Accès aux lives » d'un groupe d'accès (Tag.lives, lib/public-lives.ts) : ses élèves ont « Lives » dans leur menu et
// voient les lives sans public précis. Enregistré dès la bascule, « Annuler » dans le toast pendant 10 s, comme les
// réglages du bootcamp. `annulation` : le retour en arrière demandé par le toast, sans nouveau toast annulable.
export function AccesLives({ tagId, nom, actif }: { tagId: string; nom: string; actif: boolean }) {
  const router = useRouter();
  const [coche, setCoche] = useState(actif);
  const [, demarrer] = useTransition();

  function basculer(valeur: boolean, annulation = false) {
    setCoche(valeur);
    demarrer(async () => {
      try {
        const r = await basculerReglageBootcamp({ tagId, interrupteur: "lives", actif: valeur });
        if (!r.ok) {
          setCoche(!valeur);
          return void toast.error(r.erreur);
        }
        const message = valeur
          ? `Les élèves du groupe ${guillemets(nom)} ont accès aux lives.`
          : `Le groupe ${guillemets(nom)} ne donne plus l’accès aux lives${FINE}: ses élèves ne voient que les lives qui le visent.`;
        if (annulation) toast.success(message);
        else toastAnnulable(message, () => basculer(!valeur, true));
        router.refresh();
      } catch (erreur) {
        setCoche(!valeur);
        toast.error(echecAction("groupe d’accès, accès aux lives", erreur));
      }
    });
  }

  return (
    <div className="px-4 py-3.5">
      <Field orientation="horizontal" className="items-start gap-3">
        <Switch checked={coche} onCheckedChange={(valeur) => basculer(valeur)} className="mt-0.5" />
        <FieldContent className="grid gap-0.5">
          <FieldLabel className="text-sm font-medium">Donner l’accès aux lives</FieldLabel>
          <FieldDescription>Ses élèves ont {guillemets("Lives")} dans leur menu</FieldDescription>
        </FieldContent>
      </Field>
    </div>
  );
}
