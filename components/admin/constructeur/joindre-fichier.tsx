"use client";

import { toast } from "@ui-sdk/react/toast";
import { Paperclip } from "lucide-react";
import { useRef, useState } from "react";
import { BoutonOutil } from "@/components/admin/editeur-riche/barre";
import { EXTENSIONS_FICHIER_LECON, joindreAuTexte, TAILLE_MAX_FICHIER_LECON } from "@/lib/fichiers-lecon";
import { FINE, nomCite } from "@/lib/typographie";

const ACCEPTE = EXTENSIONS_FICHIER_LECON.map((e) => `.${e}`).join(",");

// « Joindre un fichier » au bout de la barre de l'éditeur d'une leçon (lib/fichiers-lecon.ts) : le fichier part sur R2
// par /api/admin/lecons/<leçon>/fichiers, puis son lien s'ajoute à la section « Fichiers joints » du texte, enregistrée
// avec lui (et gardée en brouillon sur une leçon publiée, comme toute modification). L'élève le retrouve sous la leçon,
// dans l'onglet Ressources et dans sa page Ressources. Un fichier du même nom remplace l'ancien, sous le même lien.
export function JoindreFichier({ leconId, changer }: { leconId: string; changer: (maj: (avant: string) => string) => void }) {
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(fichiers: File[]) {
    setEnvoi(true);
    for (const fichier of fichiers) {
      const id = toast.loading(`Envoi de ${nomCite(fichier.name)}…`);
      if (fichier.size > TAILLE_MAX_FICHIER_LECON) {
        toast.update(id, { type: "error", title: `${nomCite(fichier.name)} est trop lourd${FINE}: 20${FINE}Mo au plus.` });
        continue;
      }
      const formulaire = new FormData();
      formulaire.set("fichier", fichier);
      try {
        const reponse = await fetch(`/api/admin/lecons/${leconId}/fichiers`, { method: "POST", body: formulaire });
        const r = (await reponse.json().catch(() => null)) as { ok: true; nom: string; remplace: boolean } | { ok: false; erreur: string } | null;
        if (!r?.ok) {
          toast.update(id, { type: "error", title: r?.erreur ?? "Le fichier n’a pas pu être envoyé. Réessayez." });
          continue;
        }
        let dejaLie = false;
        changer((avant) => {
          const joint = joindreAuTexte(avant, leconId, r.nom, fichier.name);
          dejaLie = joint.dejaLie;
          return joint.texte;
        });
        toast.update(id, {
          type: "success",
          title: r.remplace || dejaLie ? `${nomCite(fichier.name)} remplacé` : `${nomCite(fichier.name)} joint à la leçon`,
          description:
            r.remplace || dejaLie ? `Même lien${FINE}: les élèves téléchargent la nouvelle version.` : `Lien ajouté sous «${FINE}Fichiers joints${FINE}».`,
        });
      } catch {
        toast.update(id, { type: "error", title: "Pas de réponse du serveur. Vérifiez la connexion, puis réessayez." });
      }
    }
    setEnvoi(false);
  }

  return (
    <>
      <BoutonOutil
        libelle={envoi ? "Envoi du fichier en cours" : "Joindre un fichier"}
        Icone={Paperclip}
        disabled={envoi}
        onClick={() => champ.current?.click()}
      />
      <input
        ref={champ}
        type="file"
        accept={ACCEPTE}
        multiple
        hidden
        onChange={(e) => {
          const fichiers = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (fichiers.length) void envoyer(fichiers);
        }}
      />
    </>
  );
}
