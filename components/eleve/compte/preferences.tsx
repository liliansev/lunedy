"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { modifierPreference } from "@/app/(eleve)/compte/actions";
import type { PreferenceInput } from "@/lib/validations/compte";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useMarque } from "@/components/marque";

type Cle = PreferenceInput["cle"];
type Valeurs = Record<Cle, boolean>;

// Une aide d'une ligne, ou rien quand le libellé suffit (2026-11-13 : une ligne ou rien sous un libellé).
// `nom` : la marque (components/marque.tsx).
const reglages = (nom: string): { cle: Cle; libelle: string; aide?: string }[] => [
  { cle: "notifCommentaires", libelle: "E-mails quand on vous répond ou vous mentionne" },
  { cle: "emailsAutomatisations", libelle: `E-mails de l’équipe ${nom}`, aide: "Bienvenue, formation finie, longue absence" },
  { cle: "enchainementAuto", libelle: "Lancer la leçon suivante à la fin d’une vidéo" },
];

// Préférences de « Mon compte » : chaque interrupteur s'enregistre dès qu'on le bascule. Il change tout de suite à
// l'écran (mise à jour optimiste) ; en cas d'échec, il revient à sa place et un toast le dit.
export function Preferences({ initiales, ligne }: { initiales: Valeurs; ligne: string }) {
  const [enregistrees, setEnregistrees] = useState(initiales);
  const [affichees, basculer] = useOptimistic(enregistrees, (avant: Valeurs, { cle, valeur }: PreferenceInput) => ({ ...avant, [cle]: valeur }));
  const [, demarrer] = useTransition();
  const { nomCourt } = useMarque();

  function changer(cle: Cle, valeur: boolean) {
    demarrer(async () => {
      basculer({ cle, valeur });
      const r = await modifierPreference({ cle, valeur }).catch((erreur: unknown) => {
        console.error(erreur);
        return { ok: false as const, erreur: "Ce réglage n’a pas été enregistré. Vérifiez votre connexion puis réessayez." };
      });
      if (!r.ok) {
        toast.error(r.erreur);
        return;
      }
      setEnregistrees((avant) => ({ ...avant, [cle]: valeur }));
    });
  }

  return reglages(nomCourt).map(({ cle, libelle, aide }) => (
    <div key={cle} className={ligne}>
      <Field className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1">
        <FieldLabel className="block w-auto cursor-pointer text-[length:inherit] leading-normal font-semibold text-pretty text-ink">{libelle}</FieldLabel>
        <Switch checked={affichees[cle]} onCheckedChange={(valeur) => changer(cle, valeur)} className="mt-0.5" />
        {aide ? <FieldDescription className="max-w-none! text-pretty">{aide}</FieldDescription> : null}
      </Field>
    </div>
  ));
}
