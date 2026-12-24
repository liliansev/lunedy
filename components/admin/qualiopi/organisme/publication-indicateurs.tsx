"use client";

import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { publierIndicateurs } from "@/app/(admin)/admin/reglages/qualiopi-actions";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";

// Publication des indicateurs de résultats (indicateur 2) : la page publique /indicateurs et les résultats sur la page de
// programme de chaque formation. Enregistrée à la bascule ; un refus remet l'interrupteur où il était.
export function PublicationIndicateurs({ initial }: { initial: boolean }) {
  const router = useRouter();
  const [publics, setPublics] = useState(initial);
  const [enCours, setEnCours] = useState(false);

  async function basculer(coche: boolean) {
    setPublics(coche);
    setEnCours(true);
    try {
      const r = await publierIndicateurs({ publics: coche });
      if (!r.ok) {
        setPublics(!coche);
        toast.error(r.erreur);
        return;
      }
      toast.success(coche ? `Indicateurs publiés${FINE}: la page publique est en ligne.` : "Indicateurs retirés de la page publique.");
      router.refresh();
    } catch (e) {
      setPublics(!coche);
      toast.error(echecAction("réglages, publication des indicateurs", e));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="grid gap-3 px-4 py-4">
      <Field orientation="horizontal" className="items-start gap-3">
        <Switch checked={publics} disabled={enCours} onCheckedChange={(coche) => basculer(coche).catch(console.error)} className="mt-0.5" />
        <FieldContent className="grid gap-0.5">
          <FieldLabel className="text-sm font-medium">Publier les indicateurs de résultats</FieldLabel>
          <FieldDescription>Satisfaction, réussite et abandon, sur la page publique</FieldDescription>
        </FieldContent>
      </Field>
      {publics ? (
        <a href="/indicateurs" target="_blank" rel="noopener noreferrer" className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm">
          Voir la page publique
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      ) : null}
    </div>
  );
}
