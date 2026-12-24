"use client";

import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { reglerOuvertureModule } from "@/app/(admin)/admin/formations/actions";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { Button } from "@/components/admin/controles";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { partiesParis } from "@/lib/heure-paris";

type Ouverture = { jours: number | null; le: Date | null };
type Mode = "acces" | "jours" | "date";

// Date d'ouverture lue à l'heure de Paris, quel que soit le fuseau du navigateur de l'administration.
const jourParis = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

// Libellé court du réglage, dans la bande du module ; null : ouvert dès l'accès.
export function libelleOuverture({ jours, le }: Ouverture) {
  if (le) return `S’ouvre le ${jourParis.format(le).replace(".", "")}`;
  if (jours) return `S’ouvre ${jours} jour${jours > 1 ? "s" : ""} après l’accès`;
  return null;
}

// Fenêtre « Ouverture du module » : dès l'accès, tant de jours après le début de l'accès de chaque élève, ou à une date.
export function FenetreOuverture({
  moduleId,
  designation,
  ouverture,
  ouvert,
  onOuvertChange,
}: {
  moduleId: string;
  // « module 3 », ou « bonus »
  designation: string;
  ouverture: Ouverture;
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
}) {
  return (
    <Dialog open={ouvert} onOpenChange={onOuvertChange}>
      <DialogContent>
        <FormulaireOuverture moduleId={moduleId} designation={designation} ouverture={ouverture} fermer={() => onOuvertChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FormulaireOuverture({
  moduleId,
  designation,
  ouverture,
  fermer,
}: {
  moduleId: string;
  designation: string;
  ouverture: Ouverture;
  fermer: () => void;
}) {
  const { suivre } = useEnregistrement();
  const [mode, setMode] = useState<Mode>(ouverture.le ? "date" : ouverture.jours ? "jours" : "acces");
  const [jours, setJours] = useState<number | null>(ouverture.jours ?? 7);
  const [date, setDate] = useState<string | null>(ouverture.le ? partiesParis(ouverture.le).jour : null);
  const [enCours, setEnCours] = useState(false);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    const entree =
      mode === "jours" ? { id: moduleId, mode, jours: jours ?? 0 } : mode === "date" ? { id: moduleId, mode, date: date ?? "" } : { id: moduleId, mode };
    const r = await suivre(() => reglerOuvertureModule(entree), { cle: `ouverture:${moduleId}` });
    setEnCours(false);
    if (r?.ok) fermer();
  }

  return (
    <form onSubmit={enregistrer} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Ouverture du {designation}</DialogTitle>
        <DialogDescription>Fermé, il reste visible, avec sa date</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <RadioGroup<Mode>
          value={mode}
          onValueChange={(valeur) => (valeur ? setMode(valeur) : undefined)}
          aria-label="Quand le module s’ouvre"
          className="gap-3"
        >
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <Radio value="acces" />
            Dès l’accès à la formation
          </label>
          <div className="grid gap-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Radio value="jours" />
              Quelques jours après le début de l’accès de chaque élève
            </label>
            {mode === "jours" ? (
              <div className="flex items-center gap-2 pl-7 text-sm text-ink-2">
                <NumberInput min={1} max={730} value={jours} onValueChange={(valeur) => setJours(valeur)} className="w-24">
                  <NumberInputGroup>
                    <NumberInputControl aria-label="Nombre de jours après le début de l’accès" className="font-mono" />
                  </NumberInputGroup>
                </NumberInput>
                jours après
              </div>
            ) : null}
          </div>
          <div className="grid gap-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Radio value="date" />À une date, pour tous les élèves
            </label>
            {mode === "date" ? (
              <div className="pl-7">
                <DateInput value={date} onValueChange={(valeur) => setDate(valeur)} aria-label="Date d’ouverture (heure de Paris)" className="w-48" />
              </div>
            ) : null}
          </div>
        </RadioGroup>
        {/* L'aide sous le choix : l'heure exacte de l'ouverture, pour les deux modes différés */}
        {mode === "acces" ? null : <p className="texte-meta text-ink-3">À minuit, heure de Paris</p>}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" disabled={enCours} />}>Annuler</DialogClose>
        <Button type="submit" chargement={enCours}>
          <CalendarClock strokeWidth={1.75} aria-hidden="true" />
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  );
}
