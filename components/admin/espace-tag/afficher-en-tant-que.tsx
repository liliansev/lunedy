"use client";

import { Copy, Eye, KeyRound } from "lucide-react";
import { startTransition, useActionState, useEffect } from "react";
import { toast } from "@ui-sdk/react/toast";
import { afficherEnTantQueMembre } from "@/app/(admin)/admin/groupes/[id]/actions";
import { MenuEntete } from "@/components/admin/menu-entete";
import { MenuItem, MenuItemIcon } from "@/components/ui/menu";

// Menu « … » de l'en-tête de la page d'un groupe d'accès (2026-11-13 : « Modifier » seul reste en bouton, avec son
// libellé au téléphone aussi ; plus de crayon et d'œil sans mot). « Voir comme un élève » (à la place d'« Afficher en
// tant que membre ») ouvre l'espace élève tel que le voit un élève qui n'a que ce groupe (lib/apercu.ts). L'action
// redirige vers l'accueil ; un refus (groupe archivé ou disparu) s'affiche en toast.
export function MenuGroupe({ tagId, cle, espace }: { tagId: string; cle: string; espace: string }) {
  const [etat, envoyer, enCours] = useActionState(afficherEnTantQueMembre, null);

  useEffect(() => {
    if (etat && !etat.ok) toast.error(etat.erreur);
  }, [etat]);

  function voir() {
    const donnees = new FormData();
    donnees.set("tagId", tagId);
    startTransition(() => envoyer(donnees));
  }

  async function copier(valeur: string, confirmation: string) {
    try {
      await navigator.clipboard.writeText(valeur);
      toast.success(confirmation, { description: valeur });
    } catch (e) {
      console.error(e);
      toast.error("Copie refusée par le navigateur.", { description: valeur });
    }
  }

  return (
    <MenuEntete libelle="Plus d’actions sur le groupe">
      <MenuItem onSelect={voir} disabled={enCours}>
        <MenuItemIcon>
          <Eye strokeWidth={1.75} aria-hidden="true" />
        </MenuItemIcon>
        Voir comme un élève
      </MenuItem>
      <MenuItem onSelect={() => copier(espace, "Adresse de l’espace copiée.")}>
        <MenuItemIcon>
          <Copy strokeWidth={1.75} aria-hidden="true" />
        </MenuItemIcon>
        Copier l’adresse de l’espace
      </MenuItem>
      <MenuItem onSelect={() => copier(cle, "Clé copiée.")}>
        <MenuItemIcon>
          <KeyRound strokeWidth={1.75} aria-hidden="true" />
        </MenuItemIcon>
        Copier la clé (API)
      </MenuItem>
    </MenuEntete>
  );
}
