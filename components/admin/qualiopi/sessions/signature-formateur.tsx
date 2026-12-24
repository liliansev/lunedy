"use client";

import { CircleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button, Input } from "@/components/admin/controles";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// Signature du formateur sur un créneau : son nom et son tracé (pavé de signature partagé, components/qualiopi). Jamais
// celle d'un stagiaire : chacun signe depuis son espace. `nomFixe` (espace formateur) : le nom du compte, affiché sans
// champ, celui que le serveur enregistre.
export function SignatureFormateur({
  titre,
  nomParDefaut,
  nomFixe = false,
  envoyer,
  fermer,
}: {
  titre: string;
  nomParDefaut: string;
  nomFixe?: boolean;
  envoyer: (nom: string, trace: string) => Promise<{ ok: true } | { ok: false; erreur: string }>;
  fermer: () => void;
}) {
  const [nom, setNom] = useState(nomParDefaut);
  const [trace, setTrace] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function signer() {
    if (!nom.trim()) return setErreur("Indiquez le nom du formateur.");
    if (!trace) return setErreur("Signez dans le cadre.");
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await envoyer(nom.trim(), trace);
        if (!r.ok) return setErreur(r.erreur);
        toast.success("Signature du formateur enregistrée.");
        fermer();
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Signature du formateur</DialogTitle>
        <DialogDescription>{titre}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {nomFixe ? (
          <p className="text-sm text-ink-2">
            Signé au nom de <span className="font-semibold text-ink">{nom}</span>
          </p>
        ) : (
          <Field className="gap-1.5">
            <FieldLabel>Nom du formateur</FieldLabel>
            <Input data-icone="personne" autoComplete="name" value={nom} onChange={(e) => setNom(e.target.value)} />
          </Field>
        )}
        <div className="grid gap-1.5">
          <PaveSignature onChange={setTrace} libelle="Signature du formateur" />
          <FieldDescription>Une signature enregistrée ne se modifie plus</FieldDescription>
        </div>
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button onClick={signer} chargement={enCours}>
          Signer
        </Button>
      </DialogFooter>
    </>
  );
}
