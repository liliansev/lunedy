"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { ControleSegmente } from "@/components/controle-segmente";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type SessionFiltre = { id: string; libelle: string };

const TOUTES = "toutes";

// Filtres des résultats d'un questionnaire : session (liste), moment pour l'évaluation des acquis (entrée, sortie), puis
// l'export CSV des réponses filtrées de la même façon. Chaque filtre est dans l'adresse (?session=, ?moment=).
export function FiltresResultats({
  questionnaireId,
  sessions,
  session,
  moment,
  evaluation,
  compteurs,
}: {
  questionnaireId: string;
  sessions: SessionFiltre[];
  session: string | null;
  moment: "ENTREE" | "SORTIE" | null;
  evaluation: boolean;
  compteurs: { tous: string; entree: string; sortie: string };
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const adresse = (s: string | null, m: string | null, base = `/admin/questionnaires/${questionnaireId}`) => {
    const p = new URLSearchParams();
    if (base.endsWith(questionnaireId)) p.set("onglet", "resultats");
    if (s) p.set("session", s);
    if (m) p.set("moment", m.toLowerCase());
    const q = p.toString();
    return q ? `${base}?${q}` : base;
  };
  const items = [{ value: TOUTES, label: "Toutes les sessions" }, ...sessions.map((s) => ({ value: s.id, label: s.libelle }))];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-busy={enCours || undefined}>
      <Select
        items={items}
        value={session ?? TOUTES}
        onValueChange={(v) => demarrer(() => router.push(adresse(v === TOUTES || v === null ? null : v, moment), { scroll: false }))}
      >
        <SelectTrigger className="w-auto min-w-56 max-w-full" aria-label="Session">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {items.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {evaluation ? (
        <ControleSegmente
          etiquette="Moment de l’évaluation"
          actif={moment ?? "tous"}
          elements={[
            { valeur: "tous", libelle: "Tous", compteur: compteurs.tous, href: adresse(session, null) },
            { valeur: "ENTREE", libelle: "Entrée", compteur: compteurs.entree, href: adresse(session, "ENTREE") },
            { valeur: "SORTIE", libelle: "Sortie", compteur: compteurs.sortie, href: adresse(session, "SORTIE") },
          ]}
        />
      ) : null}
      <a
        href={adresse(session, moment, `/admin/questionnaires/${questionnaireId}/export`)}
        download
        className={cn(buttonVariants({ variant: "outline" }), "ml-auto @max-[560px]:ml-0")}
      >
        <Download strokeWidth={1.75} aria-hidden="true" />
        Exporter en CSV
      </a>
    </div>
  );
}
