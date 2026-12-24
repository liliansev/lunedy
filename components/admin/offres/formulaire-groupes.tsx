"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { modifierTagsOffre } from "@/app/(admin)/admin/offres/actions";
import { focaliserErreurBientot, soumettre, useFormulaireEtape } from "@/components/admin/offres/etapes";
import { ChampTags, type TagDonnable } from "@/components/admin/offres/fenetres";
import { Tag } from "@/components/tag";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import { DUREES_PROPOSEES, libelleDuree } from "@/lib/durees-offre";
import { guillemets } from "@/lib/typographie";

// `durees` : jours d'accès par clé de groupe ; un groupe absent n'a pas de fin.
const groupesSchema = z.object({
  tags: z.array(z.string()).min(1, "Choisissez au moins un groupe d’accès à donner."),
  durees: z.record(z.string(), z.number()),
});
type Groupes = z.infer<typeof groupesSchema>;

const SANS_FIN = "0";

// Durée de l'accès à un groupe : sans limite, ou l'une des durées proposées (lib/durees-offre.ts) ; une durée
// enregistrée hors de la liste reste proposée pour ce groupe.
function ChoixDuree({ nom, jours, onChange }: { nom: string; jours: number; onChange: (jours: number) => void }) {
  const proposees = DUREES_PROPOSEES.includes(jours as (typeof DUREES_PROPOSEES)[number]) || !jours ? [...DUREES_PROPOSEES] : [...DUREES_PROPOSEES, jours];
  const choix = [{ value: SANS_FIN, label: "Sans limite" }, ...proposees.toSorted((a, b) => a - b).map((j) => ({ value: String(j), label: libelleDuree(j) }))];
  return (
    <Select items={choix} value={String(jours)} onValueChange={(v) => onChange(Number(v ?? SANS_FIN))}>
      <SelectTrigger aria-label={`Durée de l’accès à ${nom}`} className="w-36 shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {choix.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// Étape Accès de la page d'une offre : les groupes d'accès qu'elle donne, choisis sur place (la liste remplace
// l'ancienne), et la durée de l'accès à chacun (2026-12-05 : « la formation sans limite, les lives pendant
// 4 semaines »). Les participants déjà inscrits gardent leurs accès tels quels : un groupe ajouté ou une durée changée
// valent pour les inscriptions suivantes. Enregistré par le pied de l'étape (« Enregistrer », « Continuer », ⌘S) ou par
// Entrée. `choisis` : identifiants enregistrés ; `durees` : jours par identifiant de groupe.
export function FormulaireGroupes({
  offre,
  tags,
  choisis,
  durees,
}: {
  offre: { id: string; nom: string };
  tags: TagDonnable[];
  choisis: string[];
  durees: Record<string, number>;
}) {
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const parId = new Map(tags.map((t) => [t.id, t.cle]));
  const parCle = new Map(tags.map((t) => [t.cle, t]));
  const enregistres = choisis.flatMap((id) => parId.get(id) ?? []);
  const dureesEnregistrees = Object.fromEntries(Object.entries(durees).flatMap(([id, jours]) => (parId.has(id) ? [[parId.get(id)!, jours]] : [])));
  const form = useForm<Groupes>({ resolver: zodResolver(groupesSchema), defaultValues: { tags: enregistres, durees: dureesEnregistrees } });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [choisies, saisies] = useWatch({ control: form.control, name: ["tags", "durees"] });

  // Groupes ou durées enregistrés changés (ici, dans un autre onglet, page rafraîchie) : le formulaire en repart.
  const { reset } = form;
  const cleEnregistree = JSON.stringify({ tags: enregistres, durees: dureesEnregistrees });
  useEffect(() => reset(JSON.parse(cleEnregistree) as Groupes), [reset, cleEnregistree]);

  // Vrai si c'est enregistré (Continuer passe alors à l'étape suivante).
  async function envoyer(v: Groupes) {
    setErreurServeur(null);
    try {
      const donnes = v.tags.flatMap((cle) => parCle.get(cle) ?? []);
      const r = await modifierTagsOffre({
        offreId: offre.id,
        tags: donnes.map((t) => t.id),
        durees: Object.fromEntries(donnes.flatMap((t) => (v.durees[t.cle] ? [[t.id, v.durees[t.cle]]] : []))),
      });
      if (!r.ok) {
        setErreurServeur(r.erreur);
        echec();
        return false;
      }
      form.reset(v);
      toast.success(`Accès de l’offre ${guillemets(offre.nom)} enregistrés.`, { description: "Ils valent pour les inscriptions suivantes." });
      router.refresh();
      return true;
    } catch (erreur) {
      setErreurServeur(echecAction("offres, groupes d’accès donnés", erreur));
      echec();
      return false;
    }
  }

  // Champ vide ou refus du serveur : le sélecteur n'a pas de référence que React Hook Form puisse focaliser ; on va
  // nous-mêmes au champ en erreur (aria-invalid) ou au message.
  const echec = () => focaliserErreurBientot(() => formulaire.current);

  useFormulaireEtape({
    modifie: isDirty,
    occupe: isSubmitting,
    enregistrer: () => soumettre(form.handleSubmit, envoyer),
    abandonner: () => {
      setErreurServeur(null);
      form.reset();
    },
  });

  const donnes = choisies.flatMap((cle) => parCle.get(cle) ?? []);
  // Sans limite : la clé part (deux saisies équivalentes ne doivent pas marquer l'étape « modifiée »).
  const reglerDuree = (cle: string, jours: number) => {
    const reste = Object.fromEntries(Object.entries(saisies).filter(([c]) => c !== cle));
    form.setValue("durees", jours ? { ...reste, [cle]: jours } : reste, { shouldDirty: true });
  };

  return (
    <form ref={formulaire} onSubmit={(e) => form.handleSubmit(envoyer, echec)(e)} noValidate className="grid gap-4 px-4 py-4">
      <Controller
        control={form.control}
        name="tags"
        render={({ field }) => <ChampTags tags={tags} valeur={field.value} onChange={field.onChange} erreur={errors.tags?.message} />}
      />
      {donnes.length ? (
        // Un groupe de champs sous une légende : chaque liste porte le nom de son groupe d'accès (aria-label).
        <FieldSet className="gap-1.5">
          <FieldLegend variant="label" className="mb-0">
            Durée de chaque accès
          </FieldLegend>
          {/* Une seule colonne, bornée : sans elle, la pilule d'un groupe au nom long élargit la liste hors de la carte. */}
          <ul className="grid grid-cols-1 rounded-md border border-line">
            {donnes.map((t) => (
              <li key={t.cle} className="flex min-h-12 items-center justify-between gap-3 border-b border-line py-1.5 pr-1.5 pl-3 last:border-b-0">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Tag nom={t.nom} couleur={t.couleur} signe className="max-w-full" />
                  {t.lives ? <span className="texte-meta text-ink-3">Accès aux lives</span> : null}
                </span>
                <ChoixDuree nom={t.nom} jours={saisies[t.cle] ?? 0} onChange={(jours) => reglerDuree(t.cle, jours)} />
              </li>
            ))}
          </ul>
          <p className="texte-meta text-ink-3">Comptée dès l’achat, sauf pour un abonnement</p>
        </FieldSet>
      ) : null}
      {erreurServeur ? (
        <Alert variant="erreur">
          <CircleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>{erreurServeur}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
