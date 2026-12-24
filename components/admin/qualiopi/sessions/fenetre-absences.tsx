"use client";

import { CircleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button, Input } from "@/components/admin/controles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { type EtatAbsence, ETATS_ABSENCE, MOTIF_ABSENCE_MAX } from "@/lib/qualiopi/emargement-regles";
import { FINE } from "@/lib/typographie";

const LIBELLES: Record<EtatAbsence, string> = { non_renseignee: "Rien à noter", justifiee: "Absence justifiée", non_justifiee: "Absence non justifiée" };
const CHOIX = ETATS_ABSENCE.map((value) => ({ value, label: LIBELLES[value] }));

export type AbsenceSaisie = { inscriptionId: string; etat: EtatAbsence; motif: string };
export type ResultatAbsences = { ok: true; dejaSignes: string[] } | { ok: false; erreur: string };

// Absences d'un créneau, notées d'un coup : un choix par stagiaire attendu qui n'a pas signé, et un motif facultatif.
export function FenetreAbsences({
  titre,
  stagiaires,
  absences,
  envoyer,
  fermer,
}: {
  titre: string;
  stagiaires: { id: string; nom: string }[];
  absences: Record<string, { etat: EtatAbsence; motif: string }>;
  envoyer: (saisies: AbsenceSaisie[]) => Promise<ResultatAbsences>;
  fermer: () => void;
}) {
  const [saisies, setSaisies] = useState<AbsenceSaisie[]>(() =>
    stagiaires.map((s) => ({ inscriptionId: s.id, etat: absences[s.id]?.etat ?? "non_renseignee", motif: absences[s.id]?.motif ?? "" })),
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const changer = (id: string, valeurs: Partial<AbsenceSaisie>) => setSaisies((avant) => avant.map((s) => (s.inscriptionId === id ? { ...s, ...valeurs } : s)));

  function enregistrer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await envoyer(saisies);
        if (!r.ok) return setErreur(r.erreur);
        toast.success(r.dejaSignes.length ? `Absences enregistrées${FINE}: ${r.dejaSignes.join(", ")} a signé entre-temps.` : "Absences enregistrées.");
        fermer();
      } catch (e) {
        setErreur(echecAction("émargement, absences", e));
      }
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Noter les absences</DialogTitle>
        <DialogDescription>{titre}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldDescription>N’écrivez aucun détail médical</FieldDescription>
        <ul className="grid gap-4">
          {stagiaires.map((s, i) => {
            const saisie = saisies[i];
            return (
              <li key={s.id} className="grid gap-2 border-t border-line pt-4 first:border-t-0 first:pt-0">
                <Field className="gap-1.5">
                  <FieldLabel>{s.nom}</FieldLabel>
                  <Select items={CHOIX} value={saisie.etat} onValueChange={(v) => v && changer(s.id, { etat: v as EtatAbsence })} disabled={enCours}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHOIX.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {saisie.etat === "non_renseignee" ? null : (
                  <Field className="gap-1.5">
                    <FieldLabel>Motif (facultatif)</FieldLabel>
                    <Input
                      autoComplete="off"
                      maxLength={MOTIF_ABSENCE_MAX}
                      value={saisie.motif}
                      disabled={enCours}
                      onChange={(e) => changer(s.id, { motif: e.target.value })}
                    />
                  </Field>
                )}
              </li>
            );
          })}
        </ul>
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button onClick={enregistrer} chargement={enCours}>
          Enregistrer
        </Button>
      </DialogFooter>
    </>
  );
}
