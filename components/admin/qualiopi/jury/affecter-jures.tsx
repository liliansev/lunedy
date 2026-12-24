"use client";

import { CircleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { affecterJuresAction } from "@/app/(admin)/admin/jury/actions";
import { Button, buttonVariants } from "@/components/admin/controles";
import { ERREUR_RESEAU, type EpreuveVue, type JureChoixVue, LIBELLE_ROLE, pluriel, type RoleCompte } from "@/components/admin/qualiopi/jury/onglet-jury";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deNom, EMAIL, FINE } from "@/lib/typographie";

// Affectation des jurés (rôles ADMIN, FORMATEUR ou JURY) d'un passage, ou de toute une journée de l'épreuve : une case
// par juré, cochée pour ceux déjà désignés sur tous les passages visés. Les passages dont la grille est signée ne
// changent pas (le serveur les écarte et les compte). Un juré qui a signé n'est jamais retiré.

export type CibleJures = { type: "jour"; jour: string } | { type: "passages"; passageIds: string[]; libelle: string };

export function FenetreJures({
  epreuve,
  cible,
  jours,
  jures,
  fermer,
}: {
  epreuve: EpreuveVue;
  cible: CibleJures;
  jours: { jour: string; libelle: string }[];
  jures: JureChoixVue[];
  fermer: () => void;
}) {
  const [jour, setJour] = useState(cible.type === "jour" ? cible.jour : null);
  const ids = cible.type === "passages" ? new Set(cible.passageIds) : null;
  const vises = epreuve.passages.filter((p) => (ids ? ids.has(p.id) : p.jour === jour));
  const titre = cible.type === "passages" ? `Jurés ${deNom(cible.libelle)}` : "Jurés d’une journée";

  return (
    <>
      <DialogHeader>
        <DialogTitle>{titre}</DialogTitle>
        <DialogDescription>{cible.type === "passages" ? "Ceux qui évaluent ce passage" : "Les mêmes jurés pour toute la journée"}</DialogDescription>
      </DialogHeader>
      {cible.type === "jour" ? (
        <div className="px-6 pt-4">
          <Field className="gap-1.5">
            <FieldLabel>Journée</FieldLabel>
            <Select
              items={jours.map((j) => ({ value: j.jour, label: j.libelle }))}
              value={jour}
              onValueChange={(v) => typeof v === "string" && setJour(v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {jours.map((j) => (
                  <SelectItem key={j.jour} value={j.jour}>
                    {j.libelle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      ) : null}
      <ChoixJures key={jour ?? "passages"} epreuveId={epreuve.id} cible={cible} jour={jour} vises={vises} jures={jures} fermer={fermer} />
    </>
  );
}

function ChoixJures({
  epreuveId,
  cible,
  jour,
  vises,
  jures,
  fermer,
}: {
  epreuveId: string;
  cible: CibleJures;
  jour: string | null;
  vises: EpreuveVue["passages"];
  jures: JureChoixVue[];
  fermer: () => void;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const ouverts = vises.filter((p) => !p.fige);
  const signes = vises.length - ouverts.length;

  // Combien de passages ouverts chaque juré a déjà ; les jurés désignés qui n'ont plus le rôle restent affichés (à retirer)
  const presence = new Map<string, { nom: string; role: RoleCompte; n: number; signe: boolean }>();
  for (const p of ouverts)
    for (const j of p.jures) {
      const l = presence.get(j.userId) ?? { nom: j.nom, role: j.role, n: 0, signe: false };
      l.n += 1;
      l.signe ||= j.signe;
      presence.set(j.userId, l);
    }
  const choix: { id: string; nom: string; email: string | null; role: RoleCompte }[] = [
    ...jures,
    ...[...presence.entries()].filter(([id]) => !jures.some((j) => j.id === id)).map(([id, l]) => ({ id, nom: l.nom, email: null, role: l.role })),
  ];
  const partout = [...presence.entries()].filter(([, l]) => l.n === ouverts.length).map(([id]) => id);
  const heterogene = [...presence.values()].some((l) => l.n < ouverts.length);

  const [choisis, setChoisis] = useState<string[]>(partout);
  const [mode, setMode] = useState<"ajouter" | "remplacer">(heterogene ? "ajouter" : "remplacer");

  function enregistrer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await affecterJuresAction({
          epreuveId,
          cible: cible.type === "passages" ? { type: "passages", passageIds: cible.passageIds } : { type: "jour", jour },
          jureIds: choisis,
          mode,
        });
        if (!r.ok) return setErreur(r.erreur);
        const { passages, ajoutes, retires, signes: gardes } = r.donnees;
        fermer();
        toast.success(
          [
            `${pluriel(passages, "passage mis à jour", "passages mis à jour")}`,
            ajoutes ? `${pluriel(ajoutes, "désignation ajoutée", "désignations ajoutées")}` : null,
            retires ? `${pluriel(retires, "retirée", "retirées")}` : null,
            gardes ? `${pluriel(gardes, "grille signée laissée telle quelle", "grilles signées laissées telles quelles")}` : null,
          ]
            .filter(Boolean)
            .join(", ") + ".",
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur(ERREUR_RESEAU);
      }
    });
  }

  return (
    <>
      <DialogBody>
        {!ouverts.length ? (
          <Alert variant="info">
            <AlertDescription>
              {vises.length ? `Les grilles de ces passages sont signées${FINE}: leurs jurés ne changent plus.` : "Aucun passage planifié ce jour-là."}
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {cible.type === "jour" ? (
              <p className="texte-meta text-ink-3">
                {pluriel(ouverts.length, "passage", "passages")} à affecter
                {signes ? `, ${pluriel(signes, "grille signée laissée telle quelle", "grilles signées laissées telles quelles")}` : ""}.
              </p>
            ) : null}
            {choix.length ? (
              <FieldSet className="grid gap-2">
                <FieldLegend className="text-sm font-medium text-ink">Jurés</FieldLegend>
                <CheckboxGroup
                  value={choisis}
                  onValueChange={(v) => setChoisis(v)}
                  className="grid max-h-72 gap-0 divide-y divide-line overflow-y-auto rounded-md border border-line bg-surface"
                >
                  {choix.map((j) => {
                    const l = presence.get(j.id);
                    const partiel = l && l.n < ouverts.length;
                    return (
                      <Label key={j.id} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 px-3 py-2 text-sm font-normal hover:bg-hover">
                        <Checkbox value={j.id} />
                        <span className="grid min-w-0 gap-0.5">
                          <span className="truncate text-ink">{j.nom}</span>
                          <span className="texte-meta truncate text-ink-3">
                            {[LIBELLE_ROLE[j.role], j.email, partiel ? `sur ${l.n} des ${ouverts.length} passages` : null, l?.signe ? "a signé" : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                      </Label>
                    );
                  })}
                </CheckboxGroup>
              </FieldSet>
            ) : (
              <Alert variant="attention">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>Aucun compte ne peut encore être juré. Invitez un juré extérieur, ou confiez ce rôle à un formateur.</AlertDescription>
              </Alert>
            )}
            {heterogene ? (
              <FieldSet className="grid gap-2">
                <FieldLegend className="text-sm font-medium text-ink">Les autres jurés déjà désignés</FieldLegend>
                <RadioGroup<"ajouter" | "remplacer"> value={mode} onValueChange={(v) => v && setMode(v)} className="grid gap-1">
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Radio value="ajouter" />
                    Les garder, ajouter les jurés cochés
                  </label>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Radio value="remplacer" />
                    Les retirer, sauf s’ils ont signé
                  </label>
                </RadioGroup>
              </FieldSet>
            ) : null}
          </>
        )}
        <p className="texte-meta text-ink-3">
          Un juré extérieur se crée dans l’équipe. Désigner ne prévient personne{FINE}: l’invitation part par {EMAIL} depuis le menu de l’épreuve.
        </p>
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Link href="/admin/equipe" className={buttonVariants({ variant: "ghost", className: "mr-auto" })}>
          <UserPlus strokeWidth={1.75} aria-hidden="true" />
          Équipe
        </Link>
        <DialogClose render={<Button variant="ghost" type="button" />} disabled={enCours}>
          Annuler
        </DialogClose>
        <Button chargement={enCours} disabled={!ouverts.length || (mode === "ajouter" && !choisis.length)} onClick={enregistrer}>
          Enregistrer
        </Button>
      </DialogFooter>
    </>
  );
}
