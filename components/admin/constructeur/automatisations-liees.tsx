import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FINE, guillemets } from "@/lib/typographie";

// Automatisations liées à une leçon, un module ou un live qu'on s'apprête à supprimer, lues à l'ouverture de la
// confirmation (lib/automatisations-admin.ts, automatisationsDuContenu) : celles qui partent de lui (suppression refusée,
// lien vers chacune pour changer son déclencheur), celles qui seront désactivées (une étape le désigne) et celles, déjà en
// pause, qui garderont une étape à compléter.
export type AutomatisationLiee = { id: string; nom: string | null; libelle: string };
export type UsageContenu = { sources: AutomatisationLiee[]; desactivees: AutomatisationLiee[]; enPause: AutomatisationLiee[] };

// Une automatisation sans nom se dit par son déclencheur et sa source (libellé, qui contient déjà ses guillemets).
function Liens({ liste, classe }: { liste: AutomatisationLiee[]; classe?: string }) {
  return liste.map((a, i) => (
    <Fragment key={a.id}>
      {i ? ", " : null}
      <Link href={`/admin/automatisations/${a.id}`} className={classe}>
        {a.nom ? guillemets(a.nom) : a.libelle}
      </Link>
    </Fragment>
  ));
}

export const usageVide = (u: UsageContenu | null) => !u || (!u.sources.length && !u.desactivees.length && !u.enPause.length);

const citer = (a: AutomatisationLiee) => (a.nom ? guillemets(a.nom) : a.libelle);

// Notification après une suppression qui a désactivé des automatisations (une étape visait le contenu supprimé), ou null
export function phraseDesactivees(desactivees: AutomatisationLiee[]) {
  if (!desactivees.length) return null;
  const plusieurs = desactivees.length > 1;
  return `${plusieurs ? "Automatisations désactivées" : "Automatisation désactivée"}${FINE}: ${desactivees.map(citer).join(", ")}. ${plusieurs ? "Leurs" : "Ses"} membres en cours restent en pause.`;
}

// `sujet` : « Cette leçon », « Ce module », « Ce live » ; `cible` : « cette leçon », « ce module », « ce live ».
export function AutomatisationsLiees({ usage, sujet, cible }: { usage: UsageContenu; sujet: string; cible: string }) {
  if (usage.sources.length) {
    const plusieurs = usage.sources.length > 1;
    return (
      <Alert variant="erreur">
        <CircleAlert strokeWidth={1.75} aria-hidden="true" />
        <AlertDescription>
          {sujet} sert de déclencheur {plusieurs ? "aux automatisations" : "à l’automatisation"} <Liens liste={usage.sources} />
          {FINE}: {plusieurs ? "changez-les" : "changez-la"} d’abord.
        </AlertDescription>
      </Alert>
    );
  }
  if (!usage.desactivees.length && !usage.enPause.length) return null;
  const n = usage.desactivees.length;
  const p = usage.enPause.length;
  return (
    <div className="grid gap-1.5 text-[0.9375rem] text-ink-2">
      {n ? (
        <p>
          {n > 1 ? "Les automatisations" : "L’automatisation"} <Liens liste={usage.desactivees} classe="lien" />{" "}
          {n > 1 ? "seront désactivées" : "sera désactivée"}
          {FINE}: {n > 1 ? "une de leurs étapes vise" : "une de ses étapes vise"} {cible}. Les membres en cours y restent en pause.
        </p>
      ) : null}
      {p ? (
        <p>
          {p > 1 ? "Les automatisations" : "L’automatisation"} <Liens liste={usage.enPause} classe="lien" />, déjà en pause, {p > 1 ? "auront" : "aura"} une
          étape à compléter.
        </p>
      ) : null}
    </div>
  );
}
