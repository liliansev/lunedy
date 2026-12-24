"use client";

import {
  BellRing,
  CalendarClock,
  CalendarPlus,
  Check,
  CirclePause,
  Copy,
  Flag,
  Hourglass,
  KeyRound,
  LockKeyhole,
  LockKeyholeOpen,
  LogOut,
  Mail,
  NotebookPen,
  Play,
  Split,
  Tag as IconeTag,
  TagX,
  TriangleAlert,
  Webhook,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { activerAutomatisationAction } from "@/app/(admin)/admin/automatisations/actions";
import { nombre, quandParis } from "@/components/admin/workflow/format";
import { Button, Input } from "@/components/admin/controles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toastAnnulable } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { FINE, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { ActionAuto, ConditionAuto, Declencheur, TypeEtapeLue } from "@/lib/validations/automatisations";
import { useMarque } from "@/components/marque";

// Pièces partagées par la liste des workflows (/admin/automatisations) et la toile (/admin/automatisations/<id>) :
// icônes des étapes, interrupteur Actif, dernière réponse d'un appel d'URL, santé (abandons, alertes en attente),
// secret de signature montré une fois.

export const ERREUR_RESEAU = "L’enregistrement n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// ---------- Icônes ----------

// Icône d'une étape (ou du déclencheur), à sa taille
export function IconeEtape({ type, action, className }: { type: TypeEtapeLue | "DECLENCHEUR"; action?: ActionAuto | null; className?: string }) {
  const p = { className, strokeWidth: 1.75, "aria-hidden": true } as const;
  if (type === "DECLENCHEUR") return <Zap {...p} />;
  if (type === "ATTENTE") return <Hourglass {...p} />;
  if (type === "CONDITION") return <Split {...p} />;
  if (type === "OBJECTIF") return <Flag {...p} />;
  switch (action) {
    case "DONNER_GROUPES":
      return <KeyRound {...p} />;
    case "RETIRER_GROUPES":
      return <LockKeyhole {...p} />;
    case "AJOUTER_TAGS":
      return <IconeTag {...p} />;
    case "RETIRER_TAGS":
      return <TagX {...p} />;
    case "ENVOYER_EMAIL":
      return <Mail {...p} />;
    case "ALERTER":
      return <BellRing {...p} />;
    case "APPELER_URL":
      return <Webhook {...p} />;
    case "SORTIR_AUTOMATISATIONS":
      return <LogOut {...p} />;
    case "PROLONGER_ACCES":
      return <CalendarClock {...p} />;
    case "NOTE_FICHE":
      return <NotebookPen {...p} />;
    case "INSCRIRE_RAPPEL_LIVE":
      return <CalendarPlus {...p} />;
    case "OUVRIR_MODULE":
      return <LockKeyholeOpen {...p} />;
    default:
      // Action pas encore choisie : l'icône de « Action » du menu « + » (le déclencheur garde l'éclair)
      return <Play {...p} />;
  }
}

// Pastille d'icône d'une étape (liste, toile, panneau). `ton` :
// - "papier" (liste, panneau) : le déclencheur sur le voile jaune, les autres sur le papier gris ;
// - "scene" (toile, pas encore atteinte) : voile blanc de la scène, déclencheur compris (le jaune y dit le parcours) ;
// - "allume" (toile, atteinte par un membre) : nœud jaune, icône noire, comme les nœuds faits du fil.
export function PastilleEtape({
  type,
  action,
  taille = "normale",
  ton = "papier",
  className,
}: {
  type: TypeEtapeLue | "DECLENCHEUR";
  action?: ActionAuto | null;
  taille?: "petite" | "normale";
  ton?: "papier" | "scene" | "allume";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-md border",
        taille === "petite" ? "size-7" : "size-8",
        ton === "allume"
          ? "border-transparent bg-canvas-accent text-on-canvas-accent"
          : ton === "scene"
            ? "border-canvas-line bg-on-canvas/8 dark:bg-on-canvas/13 text-on-canvas-2"
            : type === "DECLENCHEUR"
              ? "border-transparent bg-choisi text-ink"
              : "border-line bg-surface-2 text-ink-2 dark:bg-hover",
        className,
      )}
      aria-hidden="true"
    >
      <IconeEtape type={type} action={action} className={taille === "petite" ? "size-3.5" : "size-4"} />
    </span>
  );
}

// ---------- Choix proposés dans les panneaux ----------

// Déclencheurs proposés : « formation terminée » couvre aussi un module précis (MODULE_TERMINE), choisi avec la source ;
// un livrable déposé ou corrigé, la présence ou l'absence à un live, une question posée ou restée sans réponse sont un
// seul choix chacun, précisé ensuite (pas de mur d'options).
export const CHOIX_QUAND = [
  "TAG_AJOUTE",
  "TAG_RETIRE",
  "OFFRE_ACHETEE",
  "ACCES_DONNE",
  "ACCES_TERMINE",
  "ACCES_EXPIRE_BIENTOT",
  "PAIEMENT_ECHOUE",
  "FORMATION_TERMINEE",
  "PROGRESSION_ATTEINTE",
  "QUIZ_ECHOUE",
  "LIVRABLE_DEPOSE",
  "LIVE_PRESENT",
  "QUESTION_POSEE",
  "DELAI_APRES_ACCES",
  "INACTIF",
] as const;
export type ChoixQuand = (typeof CHOIX_QUAND)[number];
const CHOIX_DU_DECLENCHEUR: Partial<Record<Declencheur, ChoixQuand>> = {
  MODULE_TERMINE: "FORMATION_TERMINEE",
  LIVRABLE_CORRIGE: "LIVRABLE_DEPOSE",
  LIVE_ABSENT: "LIVE_PRESENT",
  QUESTION_SANS_REPONSE: "QUESTION_POSEE",
};
export const choixDe = (d: Declencheur): ChoixQuand => CHOIX_DU_DECLENCHEUR[d] ?? (d as ChoixQuand);

// Choix du panneau, regroupés par famille (une ligne par choix, l'aide sous le choix coché, sur une ligne)
export type Famille<T extends string> = { titre: string; choix: readonly T[] };

export const FAMILLES_QUAND: Famille<ChoixQuand>[] = [
  { titre: "Tags", choix: ["TAG_AJOUTE", "TAG_RETIRE"] },
  { titre: "Accès et achats", choix: ["OFFRE_ACHETEE", "ACCES_DONNE", "ACCES_TERMINE", "ACCES_EXPIRE_BIENTOT", "PAIEMENT_ECHOUE"] },
  { titre: "Progression", choix: ["FORMATION_TERMINEE", "PROGRESSION_ATTEINTE", "QUIZ_ECHOUE", "LIVRABLE_DEPOSE"] },
  { titre: "Lives et questions", choix: ["LIVE_PRESENT", "QUESTION_POSEE"] },
  { titre: "Temps", choix: ["DELAI_APRES_ACCES", "INACTIF"] },
];

export const FAMILLES_ACTION: Famille<ActionAuto>[] = [
  { titre: "Accès", choix: ["DONNER_GROUPES", "RETIRER_GROUPES", "PROLONGER_ACCES", "OUVRIR_MODULE"] },
  { titre: "Tags", choix: ["AJOUTER_TAGS", "RETIRER_TAGS"] },
  { titre: "Messages et appels", choix: ["ENVOYER_EMAIL", "ALERTER", "APPELER_URL"] },
  { titre: "Suivi", choix: ["NOTE_FICHE", "INSCRIRE_RAPPEL_LIVE", "SORTIR_AUTOMATISATIONS"] },
];

export const FAMILLES_CONDITION: Famille<ConditionAuto>[] = [
  { titre: "Tags et accès", choix: ["A_TAG", "A_GROUPE", "OFFRE_ACHETEE", "ABONNEMENT_ACTIF"] },
  { titre: "Progression", choix: ["FORMATION_TERMINEE", "PROGRESSION_MIN", "LIVRABLE"] },
  { titre: "Présence", choix: ["CONNEXION", "PRESENT_LIVE"] },
];

export const DECLENCHEUR_CHOIX: Record<ChoixQuand, { titre: string; aide: string }> = {
  TAG_AJOUTE: { titre: "Un tag est ajouté", aide: "À la main, par l’API ou une automatisation." },
  TAG_RETIRE: { titre: "Un tag est retiré", aide: "À la main, par l’API ou une automatisation." },
  OFFRE_ACHETEE: { titre: "Une offre est achetée", aide: "Après l’ouverture des accès de l’achat." },
  ACCES_DONNE: { titre: "Un groupe d’accès est donné", aide: "Par toute voie, s’il ne l’avait pas encore." },
  ACCES_TERMINE: { titre: "Un accès se termine", aide: "Le membre n’a plus aucun accès au groupe." },
  ACCES_EXPIRE_BIENTOT: { titre: "Un accès expire bientôt", aide: "N jours avant la fin d’un accès daté." },
  PAIEMENT_ECHOUE: { titre: "Un paiement échoue", aide: "Prélèvement refusé, une fois par facture." },
  FORMATION_TERMINEE: { titre: "Une formation est terminée", aide: "Toute la formation ou un module précis." },
  PROGRESSION_ATTEINTE: { titre: "Un seuil de progression est atteint", aide: "25, 50, 75 % ou votre valeur." },
  QUIZ_ECHOUE: { titre: "Un quiz est échoué plusieurs fois", aide: "À la N-ième tentative ratée d’un même quiz." },
  LIVRABLE_DEPOSE: { titre: "Un livrable est déposé ou corrigé", aide: "Dépôt d’un atelier, ou sa correction." },
  LIVE_PRESENT: { titre: "Présence ou absence à un live", aide: "Notée par « Rejoindre » ou par l’équipe." },
  QUESTION_POSEE: { titre: "Une question est posée sous une leçon", aide: "Publiée, ou restée sans réponse." },
  DELAI_APRES_ACCES: { titre: "Quelques jours après l’arrivée", aide: "N jours après l’arrivée dans un groupe." },
  INACTIF: { titre: "Un membre ne revient pas", aide: "N jours sans ouvrir de leçon." },
};

export const ACTION_CHOIX: Record<ActionAuto, { titre: string; aide: string }> = {
  DONNER_GROUPES: { titre: "Donner des groupes d’accès", aide: "À vie ou pour une durée, avec ou sans e‑mail." },
  RETIRER_GROUPES: { titre: "Retirer des groupes d’accès", aide: "Seuls ceux donnés par une automatisation." },
  PROLONGER_ACCES: { titre: "Prolonger un accès", aide: "Des jours en plus sur un accès daté." },
  OUVRIR_MODULE: { titre: "Ouvrir un module", aide: "Un module différé, ouvert pour ce membre." },
  AJOUTER_TAGS: { titre: "Ajouter des tags", aide: "Qui peuvent lancer leurs automatisations." },
  RETIRER_TAGS: { titre: "Retirer des tags", aide: "Qui peuvent lancer leurs automatisations." },
  ENVOYER_EMAIL: { titre: "Envoyer un e‑mail au membre", aide: "Votre texte, avec son prénom." },
  ALERTER: { titre: "M’envoyer une alerte", aide: "Un e‑mail à l’adresse de contact." },
  APPELER_URL: { titre: "Appeler une URL", aide: "Un webhook signé vers n8n ou Make." },
  NOTE_FICHE: { titre: "Noter sur la fiche", aide: "Note interne, visible de l’équipe seulement." },
  INSCRIRE_RAPPEL_LIVE: { titre: "Inscrire au rappel d’un live", aide: "Comme « Me rappeler » : un e‑mail 1 h avant." },
  SORTIR_AUTOMATISATIONS: { titre: "Sortir d’automatisations", aide: "L’arrête dans d’autres automatisations." },
};

export const CONDITION_CHOIX: Record<ConditionAuto, { titre: string; aide: string }> = {
  A_TAG: { titre: "Un tag", aide: "Le membre porte, ou non, ce tag." },
  A_GROUPE: { titre: "Un groupe d’accès", aide: "Le membre a, ou non, un accès actif à ce groupe." },
  OFFRE_ACHETEE: { titre: "Une offre achetée", aide: "Le membre a acheté, ou non, cette offre." },
  ABONNEMENT_ACTIF: { titre: "Un abonnement actif", aide: "Un accès en cours payé par abonnement Stripe." },
  FORMATION_TERMINEE: { titre: "Une formation terminée", aide: "Toutes ses leçons publiées terminées." },
  PROGRESSION_MIN: { titre: "Une progression", aide: "Au moins un pourcentage d’une formation." },
  LIVRABLE: { titre: "Un livrable", aide: "Déposé, ou déjà corrigé, pour un atelier." },
  CONNEXION: { titre: "Une connexion", aide: "Connecté ces derniers jours, ou jamais." },
  PRESENT_LIVE: { titre: "Une présence à un live", aide: "Notée par « Rejoindre » ou par l’équipe." },
};

// ---------- Interrupteur Actif ----------

// `libelle` : déjà cité (nom entre guillemets, ou description qui en contient). Bascule à effet : le toast porte
// « Annuler » pendant 10 s (toastAnnulable), qui remet l'état d'avant par la même action. Refusé par le serveur tant que
// l'automatisation est incomplète : la raison s'affiche dans un message.
export function InterrupteurAutomatisation({ id, active, libelle, className }: { id: string; active: boolean; libelle: string; className?: string }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [valeur, setValeur] = useOptimistic(active);

  function basculer(coche: boolean, annulation = false) {
    demarrer(async () => {
      setValeur(coche);
      try {
        const r = await activerAutomatisationAction({ id, active: coche });
        if (!r.ok) return void toast.error(r.erreur);
        if (annulation) toast.success(coche ? `Automatisation ${libelle} réactivée.` : `Automatisation ${libelle} remise en pause.`);
        else
          toastAnnulable(coche ? `Automatisation ${libelle} activée.` : `Automatisation ${libelle} en pause.`, () => basculer(!coche, true), {
            description: coche ? "Elle vaut pour ce qui arrive à partir de maintenant." : "Les membres en route attendent sa réactivation.",
          });
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <Switch
      checked={valeur}
      className={className}
      aria-label={`Automatisation ${libelle} active`}
      aria-busy={enCours || undefined}
      onCheckedChange={(coche) => basculer(coche)}
    />
  );
}

// ---------- Appel d'URL ----------

export type Reponse = { code: number | null; dureeMs: number | null; le: Date | string; erreur: string | null } | null;

// Réponse d'un appel d'URL : code et durée, ou l'erreur. `essai` : celle du dernier « Envoyer un essai », tenue à part de
// la dernière vraie réponse.
export function DerniereReponse({ derniere, essai = false }: { derniere: Reponse; essai?: boolean }) {
  if (!derniere) return essai ? null : <p className="texte-meta text-ink-3">Jamais appelée pour l’instant</p>;
  const ok = derniere.code !== null && derniere.code >= 200 && derniere.code < 300;
  return (
    <p className="texte-meta flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-ink-2">
      <span className="text-ink-3">{essai ? "Essai" : "Dernier appel"}</span>
      <span className={cn("inline-flex items-center gap-1.5 font-medium", ok ? "text-success-text" : "text-error")}>
        <span className={cn("size-[7px] rounded-full", ok ? "bg-success" : "bg-error")} aria-hidden="true" />
        {derniere.code !== null ? `Réponse ${derniere.code}` : "Pas de réponse"}
      </span>
      {derniere.dureeMs !== null ? (
        <span className="donnee text-ink-3">
          {derniere.dureeMs}
          {INSECABLE}ms
        </span>
      ) : null}
      <span className="text-ink-3">· {quandParis(derniere.le)}</span>
      {!ok && derniere.erreur ? <span className="min-w-0 basis-full text-ink-3">{derniere.erreur}</span> : null}
    </p>
  );
}

// Secret de signature d'un appel d'URL, montré une seule fois (création, nouveau secret).
export function FenetreSecret({ secret, onFermer }: { secret: string | null; onFermer: () => void }) {
  const [copie, setCopie] = useState(false);
  const { prefixeEntetes } = useMarque();
  return (
    <Dialog open={secret !== null} onOpenChange={(o) => (o ? null : (onFermer(), setCopie(false)))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Secret de signature</DialogTitle>
          <DialogDescription>
            Copiez-le maintenant dans n8n ou Make{FINE}: il ne sera plus affiché. Il signe chaque appel (en-tête {prefixeEntetes}-Signature).
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex min-w-0 items-center gap-2">
            <Input readOnly value={secret ?? ""} aria-label="Secret de signature" className="donnee min-w-0 flex-1" onFocus={(e) => e.currentTarget.select()} />
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(secret ?? "").then(
                  () => setCopie(true),
                  () => toast.error(`Copie impossible${FINE}: sélectionnez le secret et copiez-le à la main.`),
                )
              }
            >
              {copie ? <Check strokeWidth={1.75} aria-hidden="true" /> : <Copy strokeWidth={1.75} aria-hidden="true" />}
              {copie ? "Copié" : "Copier"}
            </Button>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button type="button" />}>J’ai copié le secret</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Santé ----------

type Sante = {
  id: string;
  active: boolean;
  // Exécutions en cours ou en attente : en pause tant que le workflow est inactif
  executions: { enCours: number };
  abandons: { nombre: number; membres: number } | null;
  alertesEnAttente: { nombre: number; raison: "abandon" | "refus" | "quota" | null } | null;
};

// Membres en pause (workflow inactif), abandons des 30 derniers jours (lien vers les membres concernés) et alertes en
// attente avec leur raison.
// `pause` : dire les membres en pause (la liste les compte déjà dans sa ligne d'exécutions)
export function SanteAutomatisation({ a, pause = true, className }: { a: Sante; pause?: boolean; className?: string }) {
  const enPause = a.active || !pause ? 0 : a.executions.enCours;
  if (!a.abandons && !a.alertesEnAttente && !enPause) return null;
  return (
    <div className={cn("grid gap-0.5", className)}>
      {enPause ? (
        <p className="texte-meta flex min-w-0 items-start gap-2 text-ink-2">
          <CirclePause className="mt-[0.2em] size-3.5 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0">
            {nombre(enPause, "membre en pause", "membres en pause")}
            {FINE}: {enPause > 1 ? "ils reprendront" : "il reprendra"} où {enPause > 1 ? "ils en étaient" : "il en était"} à la réactivation
          </span>
        </p>
      ) : null}
      {a.abandons ? (
        <p className="texte-meta flex min-w-0 items-start gap-2 text-error">
          <TriangleAlert className="mt-[0.2em] size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0">
            {nombre(a.abandons.nombre, "abandon", "abandons")} ces 30 derniers jours ({nombre(a.abandons.membres, "membre", "membres")}){" "}
            <Link
              href={`/admin/eleves?concerne=abandons:${a.id}`}
              className="relative z-10 ml-1 font-medium whitespace-nowrap text-accent-text hover:underline hover:decoration-primary/35 hover:underline-offset-3"
            >
              Voir les membres
            </Link>
          </span>
        </p>
      ) : null}
      {a.alertesEnAttente ? (
        <p className="texte-meta flex min-w-0 items-start gap-2 text-ink-2">
          <BellRing className="mt-[0.2em] size-3.5 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0">
            {nombre(a.alertesEnAttente.nombre, "alerte en attente", "alertes en attente")}
            {a.alertesEnAttente.raison === "quota"
              ? `${FINE}: quota du jour des e‑mails atteint, envoi regroupé dès qu’il le permet`
              : a.alertesEnAttente.raison === "refus"
                ? `${FINE}: Resend a refusé l’envoi, nouvel essai dans 5${INSECABLE}min`
                : a.alertesEnAttente.raison === "abandon"
                  ? `${FINE}: abandonnées, Resend refuse l’envoi (vérifiez l’adresse de contact des réglages)`
                  : ", envoi dans la minute"}
          </span>
        </p>
      ) : null}
    </div>
  );
}

export function AvertissementQuota({ message }: { message?: string }) {
  return (
    <Alert variant="attention">
      <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>
        {message ??
          `Un e‑mail part à chaque membre concerné. Resend en envoie 100 par jour, liens de connexion compris${FINE}: avant de lancer cette automatisation sur beaucoup de membres d’un coup, coupez l’e‑mail ici le temps de l’envoi.`}
      </AlertDescription>
    </Alert>
  );
}

// ---------- Largeur d'écran ----------

// Vrai quand la requête média correspond (faux au rendu serveur). Le panneau des blocs est une colonne à droite sur un
// grand écran, une feuille ailleurs.
export function useRequeteMedia(requete: string) {
  return useSyncExternalStore(
    (rappel) => {
      const m = window.matchMedia(requete);
      m.addEventListener("change", rappel);
      return () => m.removeEventListener("change", rappel);
    },
    () => window.matchMedia(requete).matches,
    () => false,
  );
}
