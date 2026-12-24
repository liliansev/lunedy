"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerFenetreEmargement } from "@/app/(admin)/admin/reglages/qualiopi-actions";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { AVANCES, dureeEnMots, type FenetreEmargement, MARGES } from "@/lib/qualiopi/emargement-regles";

// Fenêtre de signature des feuilles de présence, pour les stagiaires et les formateurs. Enregistrée au choix ; un refus
// remet la valeur d'avant.
export function ReglageFenetreEmargement({ initiale }: { initiale: FenetreEmargement }) {
  const router = useRouter();
  const [fenetre, setFenetre] = useState(initiale);
  const [enCours, setEnCours] = useState(false);

  async function changer(suivante: FenetreEmargement) {
    const avant = fenetre;
    setFenetre(suivante);
    setEnCours(true);
    try {
      const r = await enregistrerFenetreEmargement(suivante);
      if (!r.ok) {
        setFenetre(avant);
        toast.error(r.erreur);
        return;
      }
      toast.success("Délais de signature enregistrés.");
      router.refresh();
    } catch (e) {
      setFenetre(avant);
      toast.error(echecAction("réglages, délais de signature", e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="grid gap-4 px-4 py-4 @min-[560px]:grid-cols-2">
      <Delai
        libelle="La signature s’ouvre"
        minutes={fenetre.avance}
        choix={AVANCES}
        ecrire={(m) => (m ? `${dureeEnMots(m)} avant le début` : "À l’heure du début")}
        disabled={enCours}
        changer={(avance) => changer({ ...fenetre, avance }).catch(console.error)}
      />
      <Delai
        libelle="Elle se ferme"
        minutes={fenetre.marge}
        choix={MARGES}
        ecrire={(m) => (m ? `${dureeEnMots(m)} après la fin` : "À l’heure de la fin")}
        disabled={enCours}
        changer={(marge) => changer({ ...fenetre, marge }).catch(console.error)}
      />
    </div>
  );
}

function Delai({
  libelle,
  minutes,
  choix,
  ecrire,
  disabled,
  changer,
}: {
  libelle: string;
  minutes: number;
  choix: number[];
  ecrire: (minutes: number) => string;
  disabled: boolean;
  changer: (minutes: number) => void;
}) {
  const items = [...new Set([...choix, minutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: ecrire(m) }));
  return (
    <Field className="gap-1.5">
      <FieldLabel>{libelle}</FieldLabel>
      <Select items={items} value={String(minutes)} disabled={disabled} onValueChange={(v) => v && changer(Number(v))}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
