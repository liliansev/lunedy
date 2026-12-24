"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useOptimistic, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { modifierFonction } from "@/app/(admin)/admin/reglages/actions";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toastAnnulable } from "@/components/ui/toast";
import { type CleFonction, FONCTIONS, type Fonctions } from "@/lib/fonctions-base";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Interrupteurs des fonctions (/admin/reglages/fonctions) : un par fonction de lib/fonctions-base.ts, enregistré dès la
// bascule, comme les préférences de « Mon compte ». L'interrupteur change tout de suite (mise à jour optimiste) ; en
// cas d'échec, il revient à sa place et un toast le dit. Réussi : la page se relit (barre latérale comprise, une entrée
// apparaît ou disparaît) et le toast propose d'annuler. `icones` : l'icône de chaque fonction, celle de son entrée
// dans la barre (components/icones.tsx), rendue par le serveur. `horsOffre` : fonctions que l'offre hébergée de
// l'organisme ne comprend pas (lib/organisme/offre-hebergee.ts), coupées et sans interrupteur utilisable.
export function InterrupteursFonctions({
  initiales,
  icones,
  horsOffre,
}: {
  initiales: Fonctions;
  icones: Record<CleFonction, ReactNode>;
  horsOffre: CleFonction[];
}) {
  const router = useRouter();
  const [enregistrees, setEnregistrees] = useState(initiales);
  const [affichees, basculer] = useOptimistic(enregistrees, (avant: Fonctions, { cle, active }: { cle: CleFonction; active: boolean }) => ({
    ...avant,
    [cle]: active,
  }));
  const [, demarrer] = useTransition();

  function changer(cle: CleFonction, active: boolean, annulation = false) {
    const libelle = FONCTIONS.find((f) => f.cle === cle)?.libelle ?? cle;
    demarrer(async () => {
      basculer({ cle, active });
      const r = await modifierFonction({ cle, active }).catch((erreur: unknown) => {
        console.error(erreur);
        return { ok: false as const, erreur: "Ce réglage n’a pas été enregistré. Vérifiez votre connexion puis réessayez." };
      });
      if (!r.ok) {
        toast.error(r.erreur);
        return;
      }
      setEnregistrees((avant) => ({ ...avant, [cle]: active }));
      router.refresh();
      if (annulation) return;
      const message = active
        ? `La fonction ${libelle} est allumée.`
        : `La fonction ${libelle} est coupée${FINE}: elle n’apparaît plus nulle part. Rien n’est effacé.`;
      toastAnnulable(message, () => changer(cle, !active, true));
    });
  }

  return (
    <ul aria-label="Fonctions">
      {FONCTIONS.map(({ cle, libelle, aide }) => (
        <li key={cle} className="border-b border-line px-4 py-3.5 last:border-b-0">
          <Field className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5">
            <span className="row-span-2 mt-0.5 flex size-5 items-center justify-center text-ink-3 [&_svg]:size-5" aria-hidden="true">
              {icones[cle]}
            </span>
            <FieldLabel
              className={cn(
                "block w-auto text-[length:inherit] leading-normal font-semibold text-pretty text-ink",
                horsOffre.includes(cle) ? "cursor-default" : "cursor-pointer",
              )}
            >
              {libelle}
            </FieldLabel>
            <Switch
              checked={affichees[cle]}
              disabled={horsOffre.includes(cle)}
              onCheckedChange={(active) => changer(cle, active)}
              className="row-span-2 mt-0.5"
            />
            <FieldDescription className="col-start-2 max-w-none! text-pretty">
              {horsOffre.includes(cle) ? "Absent de votre offre actuelle" : aide}
            </FieldDescription>
          </Field>
        </li>
      ))}
    </ul>
  );
}
