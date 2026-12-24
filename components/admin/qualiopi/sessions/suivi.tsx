"use client";

import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { relancerStagiaire } from "@/app/(admin)/admin/sessions/actions";
import { Button } from "@/components/admin/controles";
import { EMAIL } from "@/lib/typographie";

// « Relancer par e-mail » d'un stagiaire sans activité (indicateur 12) : la relance partie est notée sur sa fiche et
// dans l'historique de l'onglet Suivi.
export function BoutonRelancer({ inscriptionId, nom, desactive, raison }: { inscriptionId: string; nom: string; desactive?: boolean; raison?: string }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();

  function relancer() {
    demarrer(async () => {
      try {
        const r = await relancerStagiaire({ inscriptionId });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(`Relance envoyée à ${nom}.`, { description: r.donnees.email });
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error("L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={relancer} chargement={enCours} disabled={desactive} title={raison}>
      <Mail strokeWidth={1.75} aria-hidden="true" />
      Relancer par {EMAIL}
    </Button>
  );
}
