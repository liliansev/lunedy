"use client";

import { Mail } from "lucide-react";
import { useState } from "react";
import { enregistrerMessageFinFormation, enregistrerMessageFinModule } from "@/app/(admin)/admin/formations/actions";
import { EditeurMarkdown } from "@/components/admin/constructeur/editeur-markdown";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { designationModule } from "@/components/admin/constructeur/numero";
import { Button } from "@/components/admin/controles";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldDescription } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE } from "@/lib/typographie";

export const MESSAGE_FIN_MAX = 4000;
// Prénom d'exemple de l'aperçu : {{prenom}} y est remplacé comme dans l'e-mail.
const PRENOM_EXEMPLE = "Camille";

// Message de fin d'une formation ou d'un module (lib/fin.ts) : un seul modèle pour les deux (décision du 2026-11-02),
// une fenêtre ouverte depuis le menu d'un module ou la section « Messages de fin » des réglages de la formation,
// l'éditeur Markdown commun avec son aperçu (prénom d'exemple), enregistré par le bouton.
export type CibleMessageFin = { genre: "module"; id: string; numero: number; optionnel?: boolean; titre?: string } | { genre: "formation"; id: string };

export function FenetreMessageFin({
  cible,
  message,
  ouvert,
  onOuvertChange,
}: {
  cible: CibleMessageFin;
  message: string | null;
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
}) {
  return (
    <Dialog open={ouvert} onOpenChange={onOuvertChange}>
      <DialogContent className="w-[min(640px,calc(100%-24px))]">
        <FormulaireMessageFin cible={cible} message={message} fermer={() => onOuvertChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireMessageFin({ cible, message, fermer }: { cible: CibleMessageFin; message: string | null; fermer: () => void }) {
  const { suivre } = useEnregistrement();
  const [texte, setTexte] = useState(message ?? "");
  const [enCours, setEnCours] = useState(false);
  const modifie = texte.trim() !== (message ?? "").trim();

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    const action = () =>
      (cible.genre === "module"
        ? enregistrerMessageFinModule({ id: cible.id, messageFin: texte })
        : enregistrerMessageFinFormation({ id: cible.id, messageFin: texte })
      ).catch((erreur: unknown) => ({ ok: false as const, erreur: echecAction("constructeur, message de fin", erreur) }));
    // Une action qui lève (onglet resté ouvert pendant un déploiement) devient un refus : le suivi du constructeur
    // l'annonce avec ce message plutôt qu'avec son message générique de connexion.
    const r = await suivre(action, { cle: `message-fin:${cible.id}` });
    setEnCours(false);
    if (r?.ok) fermer();
  }

  const champ = `message-fin-${cible.id}`;
  const quand = cible.genre === "module" ? "en fin de module" : "en fin de formation";
  return (
    <form onSubmit={enregistrer} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>
          {cible.genre === "module" ? `Message de fin du ${designationModule(cible.numero, cible.optionnel)}` : "Message de fin de la formation"}
        </DialogTitle>
        <DialogDescription>
          Un {EMAIL} unique, {quand}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="grid gap-1.5">
          <EditeurMarkdown
            id={champ}
            valeur={texte}
            onChange={setTexte}
            libelle="Message de fin, en Markdown"
            compact
            maxLength={MESSAGE_FIN_MAX}
            placeholder="Le message, en Markdown"
            decritPar={`${champ}-aide`}
            apercu={(t) => t.replaceAll("{{prenom}}", PRENOM_EXEMPLE)}
            apercuVide={
              <p className="text-sm text-ink-3">
                Vide{FINE}: aucun {EMAIL} ne part.
              </p>
            }
            pied={
              <p className="texte-meta border-t border-line px-bloc py-2.5 text-ink-3">
                <span className="donnee text-xs">{texte.length}</span> / <span className="donnee text-xs">{MESSAGE_FIN_MAX}</span> caractères
              </p>
            }
          />
          <AideMessageFin id={`${champ}-aide`} />
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={enCours} />}>Annuler</DialogClose>
        <Button type="submit" chargement={enCours} disabled={!modifie}>
          <Mail strokeWidth={1.75} aria-hidden="true" />
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  );
}

// Aide sous l'éditeur, une ligne : la variable, remplacée dans l'e-mail (l'éditeur, sans aperçu depuis le WYSIWYG, la
// montre telle quelle). La mise en forme se voit dans la barre d'outils, sans phrase.
export function AideMessageFin({ id }: { id: string }) {
  return (
    <FieldDescription id={id}>
      <code className="donnee">{"{{prenom}}"}</code> devient le prénom de l’élève
    </FieldDescription>
  );
}
