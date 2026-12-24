"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { signatureApercu } from "@/components/apercu/actions";
import { signalerApercu } from "@/components/apercu/etat-client";

// Mise en page partagée de l'espace élève (bande de l'aperçu, barre latérale) : Next ne la recalcule pas d'une page à
// l'autre. Or l'aperçu change avec la page (« Mon compte » reste le compte de l'admin) et avec les autres onglets
// (aperçu ouvert ou fermé ailleurs). Pour un admin seulement (rendu par components/apercu/bandeau-apercu.tsx), à chaque
// changement de page et au retour sur l'onglet : l'état est relu sur le serveur et, s'il diffère de celui qui est
// affiché (`rendu`), toute la page est redemandée (router.refresh, mise en page comprise).
export function SuiviApercu({ rendu }: { rendu: string }) {
  const chemin = usePathname();
  const router = useRouter();
  const affiche = useRef(rendu);
  const premier = useRef(true);

  // Aperçu appliqué à cette page (« <clé>:true ») : les formulaires désactivés en aperçu le lisent (etat-client.ts).
  useEffect(() => {
    affiche.current = rendu;
    signalerApercu(rendu.endsWith(":true"));
    return () => signalerApercu(false);
  }, [rendu]);

  useEffect(() => {
    let annule = false;
    const verifier = () => {
      signatureApercu()
        .then((actuelle) => {
          if (!annule && actuelle !== affiche.current) router.refresh();
        })
        .catch((erreur: unknown) => console.error("[apercu] état de l’aperçu illisible", erreur));
    };
    // Au premier affichage, la mise en page vient d'être calculée pour cette page : rien à vérifier.
    if (premier.current) premier.current = false;
    else verifier();
    const auRetour = () => {
      if (document.visibilityState === "visible") verifier();
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      annule = true;
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [chemin, router]);

  return null;
}
