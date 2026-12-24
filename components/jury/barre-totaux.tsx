import { ArrowDown, Signature } from "lucide-react";
import { Button } from "@/components/admin/controles";
import type { TonEtat } from "@/components/etat";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { type EtatCompetence, libelleDecisionCourt, libelleDecisionEcran, type ObjetEvalue, type ResultatGrille } from "@/lib/qualiopi/jury/calcul";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Totaux de la grille, calculés en direct par calculerGrille à chaque note (rendus par grille-notation.tsx, client) :
// - Totaux : panneau « Résultat » (score global sur le maximum, critères notés, compétences validées, décision prévue,
//   une pastille par compétence qui mène à son bloc) ; colonne de droite collée dès 1 000 px de conteneur, sous la
//   grille en dessous ;
// - BarreCollante : sous 1 000 px, une ligne collée en bas de l'écran pendant la notation : le score, la décision prévue
//   et le geste d'après, « Critère suivant » (le premier sans note), puis « Signer » ;
// - AnnonceTotaux : la même chose pour les lecteurs d'écran, annoncée à chaque changement (aria-live, une seule région
//   pour ne pas l'annoncer deux fois).
// Décision : définitive quand tout est noté (libelleDecisionEcran) ; avant, « prévue » : non validée dès que la règle
// de la grille ne peut plus être satisfaite, sinon en cours. Jamais la couleur seule : un point puis un mot.

type Decision = { ton: TonEtat; court: string; long: string };

export function decisionAffichee(r: ResultatGrille, objet: ObjetEvalue): Decision {
  if (r.decisionPrevue === "VALIDE")
    return { ton: "succes", court: libelleDecisionCourt("VALIDE", objet), long: libelleDecisionEcran({ decision: "VALIDE", aRetravailler: 0 }, objet) };
  if (r.decisionPrevue === "NON_VALIDE")
    return {
      ton: "attention",
      court: libelleDecisionCourt("NON_VALIDE", objet),
      long: libelleDecisionEcran({ decision: "NON_VALIDE", aRetravailler: r.aRetravailler }, objet),
    };
  return { ton: "creux", court: "Décision en cours", long: "Décision en cours" };
}

const TON_COMPETENCE: Record<EtatCompetence, TonEtat> = { validee: "succes", non_validee: "attention", inatteignable: "attention", en_cours: "creux" };
const POINT: Record<TonEtat, string> = {
  succes: "bg-success",
  attention: "bg-warn",
  erreur: "bg-error",
  neutre: "bg-ink-3",
  creux: "border-[1.5px] border-ink-3 bg-transparent",
  direct: "bg-live",
};
const MOT_COMPETENCE: Record<EtatCompetence, string> = {
  validee: "validée",
  non_validee: "non validée",
  inatteignable: "non validée",
  en_cours: "en cours",
};

const fraction = (a: number, b: number) => `${formaterNombre(a)}/${formaterNombre(b)}`;

export function Totaux({ r, objet, fige, className }: { r: ResultatGrille; objet: ObjetEvalue; fige: boolean; className?: string }) {
  const d = decisionAffichee(r, objet);
  const part = r.criteresTotal ? Math.round((r.criteresNotes / r.criteresTotal) * 100) : 0;
  return (
    <div className={cn("grid gap-4", className)}>
      <div className="flex items-baseline gap-2">
        <span className="chiffre-cle text-ink">{formaterNombre(r.scoreTotal)}</span>
        <span className="donnee text-ink-3">/{formaterNombre(r.scoreMax)}</span>
        <span className="texte-meta text-ink-3">points</span>
      </div>
      <div className="grid gap-1.5">
        <div className="texte-meta flex items-center justify-between gap-3">
          <span className="text-ink-2">Critères notés</span>
          <span className="donnee text-ink-2">{fraction(r.criteresNotes, r.criteresTotal)}</span>
        </div>
        <Progress value={part} aria-label="Critères notés" taille="fine">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <dl className="grid gap-2.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-2">Compétences validées</dt>
          <dd className="donnee text-ink">{fraction(r.competencesValidees, r.competencesTotal)}</dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-ink-2">{fige ? "Décision du jury" : r.complet ? "Décision à la signature" : "Décision prévue"}</dt>
          <dd className="flex items-start gap-2 font-medium text-pretty text-ink">
            <i className={cn("mt-[7px] size-[7px] flex-none rounded-full", POINT[d.ton])} aria-hidden="true" />
            {r.decisionPrevue === "INDETERMINEE" ? `Après ${resteANoter(r)}` : d.long}
          </dd>
        </div>
      </dl>
      <nav aria-label="Compétences de la grille">
        <ol className="grid grid-cols-3 gap-1.5">
          {r.competences.map((c) => (
            <li key={c.id} className="min-w-0">
              <a
                href={`#competence-${c.id}`}
                aria-label={`${c.code}${FINE}: ${fraction(c.score, c.max)}, ${MOT_COMPETENCE[c.etat]}`}
                className="flex min-h-9 items-center gap-1.5 rounded-md pointer-coarse:min-h-11 border border-line px-2 text-xs transition-colors hover:bg-hover focus-visible:bg-hover"
              >
                <i className={cn("size-[7px] flex-none rounded-full", POINT[TON_COMPETENCE[c.etat]])} aria-hidden="true" />
                <span className="donnee min-w-0 truncate text-ink">{c.code}</span>
                <span className="donnee ml-auto text-ink-3">{fraction(c.score, c.max)}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

const resteANoter = (r: ResultatGrille) => {
  const n = r.criteresTotal - r.criteresNotes;
  return n > 1 ? `les ${formaterNombre(n)} critères restants` : "le dernier critère";
};

export function BarreCollante({ r, objet, suivant, signer }: { r: ResultatGrille; objet: ObjetEvalue; suivant: () => void; signer: () => void }) {
  const d = decisionAffichee(r, objet);
  const reste = r.criteresTotal - r.criteresNotes;
  return (
    <div className="sticky bottom-0 z-20 -mx-4 flex items-center gap-x-4 border-t border-line bg-surface px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:-mx-5 sm:px-5 @min-[1000px]:hidden">
      {/* Déjà dit aux lecteurs d'écran par AnnonceTotaux */}
      <div aria-hidden="true" className="grid min-w-0 flex-1 leading-tight">
        <span className="whitespace-nowrap">
          <span className="donnee text-base font-semibold text-ink">{formaterNombre(r.scoreTotal)}</span>
          <span className="donnee text-ink-3">/{formaterNombre(r.scoreMax)}</span>
        </span>
        <span className="texte-meta truncate text-ink-3">
          {r.decisionPrevue === "INDETERMINEE" ? `${formaterNombre(reste)}${INSECABLE}${reste > 1 ? "critères restants" : "critère restant"}` : d.court}
        </span>
      </div>
      {reste ? (
        <Button type="button" variant="outline" onClick={suivant}>
          Critère suivant
          <ArrowDown strokeWidth={1.75} aria-hidden="true" />
        </Button>
      ) : (
        <Button type="button" onClick={signer}>
          <Signature strokeWidth={1.75} aria-hidden="true" />
          Signer
        </Button>
      )}
    </div>
  );
}

export function AnnonceTotaux({ r, objet }: { r: ResultatGrille; objet: ObjetEvalue }) {
  const d = decisionAffichee(r, objet);
  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      Score {formaterNombre(r.scoreTotal)} sur {formaterNombre(r.scoreMax)}. {formaterNombre(r.competencesValidees)} compétence
      {r.competencesValidees > 1 ? "s" : ""} validée{r.competencesValidees > 1 ? "s" : ""} sur {formaterNombre(r.competencesTotal)}. {d.long}.
    </p>
  );
}
