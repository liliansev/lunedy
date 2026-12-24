"use client";

import { CircleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button, Input } from "@/components/admin/controles";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { FormateurCreneau } from "@/lib/qualiopi/emargement-regles";

const AUTRE = "autre";
const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// Signature du formateur sur un créneau : son nom et son tracé (pavé de signature partagé, components/qualiopi). Jamais
// celle d'un stagiaire : chacun signe depuis son espace. `nomFixe` (espace formateur) : le nom du compte, affiché sans
// champ, celui que le serveur enregistre.
export function SignatureFormateur({
  titre,
  nomParDefaut,
  nomFixe = false,
  formateurs = [],
  envoyer,
  fermer,
}: {
  titre: string;
  nomParDefaut: string;
  nomFixe?: boolean;
  // Formateurs qui n'ont pas encore signé : on choisit parmi eux, ou un autre intervenant à nommer
  formateurs?: FormateurCreneau[];
  envoyer: (nom: string, trace: string, formateurId: string | null) => Promise<{ ok: true } | { ok: false; erreur: string }>;
  fermer: () => void;
}) {
  const [nom, setNom] = useState(nomParDefaut);
  const [choix, setChoix] = useState(formateurs[0]?.id ?? AUTRE);
  const choisi = formateurs.find((f) => f.id === choix) ?? null;
  const items = [...formateurs.map((f) => ({ value: f.id, label: f.nom })), { value: AUTRE, label: "Un autre intervenant" }];
  const [trace, setTrace] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function signer() {
    const signataire = choisi?.nom ?? nom.trim();
    if (!signataire) return setErreur("Indiquez le nom du formateur.");
    if (!trace) return setErreur("Signez dans le cadre.");
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await envoyer(signataire, trace, choisi?.id ?? null);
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
          <>
            {formateurs.length ? (
              <Field className="gap-1.5">
                <FieldLabel>Formateur</FieldLabel>
                <Select items={items} value={choix} onValueChange={(v) => v && setChoix(v)}>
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
            ) : null}
            {choisi ? null : (
              <Field className="gap-1.5">
                <FieldLabel>Nom du formateur</FieldLabel>
                <Input data-icone="personne" autoComplete="off" value={nom} onChange={(e) => setNom(e.target.value)} />
              </Field>
            )}
          </>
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
