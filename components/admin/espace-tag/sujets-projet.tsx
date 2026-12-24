"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronDown, Copy, FileText, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import type { StatutSujet } from "@/generated/prisma/enums";
import { deciderSujetProjet } from "@/app/(admin)/admin/groupes/[id]/actions";
import { EtatSujet, heureParis, jourSemaine } from "@/components/admin/espace-tag/affichage";
import { Button, Textarea } from "@/components/admin/controles";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { COMMENTAIRE_SUJET_MAX, type DecisionSujet, type DecisionSujetEntree, decisionSujetSchema } from "@/lib/validations/bootcamp";

type Sujet = {
  id: string;
  texte: string;
  statut: StatutSujet;
  commentaire: string | null;
  traiteLe: Date | null;
  deposeLe: Date;
  modifieLe: Date;
  version: string;
};
type Ligne = { participant: { id: string; nom: string; email: string; actif: boolean }; sujet: Sujet | null };

// Au-delà, le texte du sujet s'ouvre par « Lire le sujet en entier » (trois lignes visibles avant).
const LONG = 280;

// Sujets de projet d'un bootcamp : un participant par ligne (ordre d'inscription, la ligne ne bouge pas après une
// décision), son sujet ou « Pas encore déposé » avec la date limite, le statut, le texte dépliable, le commentaire déjà
// envoyé. « Valider » et « À revoir » ouvrent une fenêtre avec le sujet relu et un commentaire (obligatoire pour
// « À revoir ») ; chaque décision part par e-mail au participant. Un e-mail qui échoue n'annule pas la décision : un
// avertissement reste sur la ligne.
export function SujetsProjet({ lignes, sujetAvant, maintenant }: { lignes: Ligne[]; sujetAvant: Date | null; maintenant: Date }) {
  const [avertissements, setAvertissements] = useState<Record<string, string>>({});
  if (!lignes.length) {
    return (
      <EtatVide Icone={FileText} titre="Aucun élève pour l’instant" className="py-8">
        Leurs sujets s’afficheront ici
      </EtatVide>
    );
  }
  const limitePassee = sujetAvant !== null && sujetAvant < maintenant;
  const dateLimite = sujetAvant ? `${jourSemaine(sujetAvant, maintenant)} à ${heureParis(sujetAvant)}` : null;

  return (
    <ul className="grid" aria-label="Sujets de projet des élèves">
      {lignes.map(({ participant: p, sujet: s }) => {
        const retard = s && sujetAvant && s.deposeLe > sujetAvant;
        // Modifié après une décision (le participant a repris son sujet « À revoir »)
        const repris = s?.traiteLe && s.statut === "EN_ATTENTE" && s.modifieLe > s.traiteLe;
        const detail = !s
          ? dateLimite
            ? limitePassee
              ? `date limite passée (${dateLimite})`
              : `avant le ${dateLimite}`
            : undefined
          : s.statut === "EN_ATTENTE"
            ? `${repris ? "modifié" : "déposé"} le ${jourSemaine(repris ? s.modifieLe : s.deposeLe, maintenant)}${retard ? ", après la date limite" : ""}`
            : s.traiteLe
              ? `le ${jourSemaine(s.traiteLe, maintenant)}`
              : undefined;
        const avertissement = s ? avertissements[s.id] : undefined;
        return (
          <li key={p.id} className="grid gap-2.5 border-b border-line px-4 py-3.5 last:border-b-0">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
              <div className="grid min-w-0">
                <Link
                  href={`/admin/eleves/${p.id}`}
                  className="relative truncate text-sm font-semibold transition-colors hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
                >
                  {p.nom}
                </Link>
                <span className="texte-meta truncate text-ink-3">{p.actif ? p.email : `Accès terminé · ${p.email}`}</span>
              </div>
              <EtatSujet statut={s?.statut ?? null} detail={detail} />
            </div>
            {s ? (
              <>
                <TexteSujet texte={s.texte} />
                {s.commentaire && s.statut !== "EN_ATTENTE" ? (
                  <p className="texte-meta border-l-2 border-line-strong pl-3 whitespace-pre-line text-ink-2">
                    <span className="font-medium text-ink">Votre commentaire{FINE}: </span>
                    {s.commentaire}
                  </p>
                ) : null}
                {avertissement ? (
                  <Alert variant="attention">
                    <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
                    <AlertDescription>{avertissement}</AlertDescription>
                  </Alert>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  {s.statut !== "VALIDE" ? (
                    <FenetreDecision decision="VALIDE" sujet={s} participant={p.nom} onAvertissement={(m) => setAvertissements((a) => ({ ...a, [s.id]: m }))} />
                  ) : null}
                  {s.statut !== "A_REVOIR" ? (
                    <FenetreDecision
                      decision="A_REVOIR"
                      sujet={s}
                      participant={p.nom}
                      onAvertissement={(m) => setAvertissements((a) => ({ ...a, [s.id]: m }))}
                    />
                  ) : null}
                </div>
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

// Texte du sujet tel que le participant l'a écrit (retours à la ligne gardés) ; long, il s'ouvre en entier sur demande.
function TexteSujet({ texte }: { texte: string }) {
  const [ouvert, setOuvert] = useState(false);
  const classe = "text-[0.9375rem] break-words whitespace-pre-line text-ink";
  if (texte.length <= LONG && texte.split("\n").length <= 3) return <p className={classe}>{texte}</p>;
  return (
    <Collapsible open={ouvert} onOpenChange={setOuvert} className="grid justify-items-start gap-1">
      {/* Fermé : trois lignes à l'écran, le texte entier reste lu par les lecteurs d'écran */}
      {!ouvert ? <p className={cn(classe, "line-clamp-3")}>{texte}</p> : null}
      <CollapsiblePanel className="w-full">
        <p className={classe}>{texte}</p>
      </CollapsiblePanel>
      <CollapsibleTrigger className="texte-meta -mx-1 inline-flex items-center gap-1 rounded-xs px-1 py-0.5 font-medium text-ink-2 hover:text-ink">
        {ouvert ? "Replier le sujet" : "Lire le sujet en entier"}
        <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </CollapsibleTrigger>
    </Collapsible>
  );
}

const TEXTES: Record<DecisionSujet, { bouton: string; titre: (nom: string) => string; envoyer: string; succes: (nom: string) => string }> = {
  VALIDE: {
    bouton: "Valider",
    titre: (nom) => `Valider le sujet de ${nom}`,
    envoyer: "Valider le sujet",
    succes: (nom) => `Sujet validé, e-mail envoyé à ${nom}.`,
  },
  A_REVOIR: {
    bouton: "À revoir",
    titre: (nom) => `Demander à ${nom} de revoir son sujet`,
    envoyer: "Envoyer la demande",
    succes: (nom) => `Demande envoyée par e-mail à ${nom}.`,
  },
};

// Fenêtre d'une décision : le sujet relu, un commentaire, l'envoi. Le sujet modifié entre-temps est refusé par le
// serveur (version) : le message le dit, la page se recharge pour le relire.
function FenetreDecision({
  decision,
  sujet,
  participant,
  onAvertissement,
}: {
  decision: DecisionSujet;
  sujet: Sujet;
  participant: string;
  onAvertissement: (message: string) => void;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const textes = TEXTES[decision];
  const form = useForm<DecisionSujetEntree>({ resolver: zodResolver(decisionSujetSchema), defaultValues: { decision, commentaire: "" } });
  const { errors, isSubmitting } = form.formState;
  const commentaire = useWatch({ control: form.control, name: "commentaire" });
  const prenom = participant.split(" ")[0] || participant;

  async function envoyer(v: DecisionSujetEntree) {
    setErreurServeur(null);
    try {
      const r = await deciderSujetProjet({ sujetId: sujet.id, version: sujet.version, decision: v });
      if (!r.ok) {
        setErreurServeur(r.erreur);
        router.refresh();
        return;
      }
      setOuvert(false);
      form.reset({ decision, commentaire: "" });
      if (r.donnees.avertissement) {
        onAvertissement(r.donnees.avertissement);
        toast.warning("Décision enregistrée, e-mail non envoyé.");
      } else toast.success(textes.succes(participant));
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction("groupe d’accès, sujet de projet", erreur));
    }
  }

  const Icone = decision === "VALIDE" ? Check : RotateCcw;
  return (
    <>
      <Button
        variant={decision === "VALIDE" ? "outline" : "ghost"}
        size="sm"
        onClick={() => setOuvert(true)}
        aria-label={`${textes.bouton}${FINE}: sujet de ${participant}`}
      >
        <Icone strokeWidth={1.75} aria-hidden="true" />
        {textes.bouton}
      </Button>
      <Dialog
        open={ouvert}
        onOpenChange={(o, details) => {
          if (isSubmitting) return details.cancel();
          setOuvert(o);
          if (!o) setErreurServeur(null);
        }}
      >
        <DialogContent>
          <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
            <DialogHeader>
              <DialogTitle>{textes.titre(participant)}</DialogTitle>
              <DialogDescription>
                {prenom} reçoit un e-mail avec {decision === "VALIDE" ? "votre commentaire, s’il y en a un," : "votre commentaire"} et le sujet tel qu’il est
                ci-dessous
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="grid gap-1.5">
                <span className="surtitre">Sujet relu</span>
                <p
                  tabIndex={0}
                  className="anneau-dedans max-h-48 overflow-y-auto rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-[0.9375rem] break-words whitespace-pre-line text-ink"
                >
                  {sujet.texte}
                </p>
              </div>
              <Field invalid={errors.commentaire ? true : undefined} className="gap-1.5">
                <FieldLabel>{decision === "VALIDE" ? "Commentaire (facultatif)" : "Ce qu’il faut revoir"}</FieldLabel>
                <Textarea
                  rows={4}
                  maxLength={COMMENTAIRE_SUJET_MAX}
                  placeholder={
                    decision === "VALIDE"
                      ? "Bon sujet, commencez par le déclencheur."
                      : `Le sujet est trop large${FINE}: choisissez un seul processus à automatiser.`
                  }
                  {...form.register("commentaire", { onChange: () => setErreurServeur(null) })}
                />
                <FieldDescription>
                  {decision === "VALIDE" ? "Un conseil pour démarrer, une précision." : `Obligatoire${FINE}: l’élève reprend son sujet d’après ce texte.`}{" "}
                  <span className="donnee text-xs">{formaterNombre(commentaire.length)}</span>
                  {FINE}/{FINE}
                  <span className="donnee text-xs">{formaterNombre(COMMENTAIRE_SUJET_MAX)}</span>
                </FieldDescription>
                <FieldError match>{errors.commentaire?.message}</FieldError>
              </Field>
              {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" disabled={isSubmitting} />}>Annuler</DialogClose>
              <Button type="submit" chargement={isSubmitting}>
                <Icone strokeWidth={1.75} aria-hidden="true" />
                {textes.envoyer}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// « Copier les adresses » : les e-mails des participants qui n'ont rien déposé, séparés par des virgules (à coller dans
// le champ « À » d'un message). Pas d'envoi groupé depuis l'espace.
export function CopierAdressesSansSujet({ adresses }: { adresses: string[] }) {
  const [copie, setCopie] = useState(false);
  if (!adresses.length) return null;
  const n = adresses.length;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          const echec = (erreur?: unknown) => {
            if (erreur) console.error("[copie]", erreur);
            toast.error("La copie a échoué. Les adresses sont dans la liste ci-dessous.");
          };
          if (!navigator.clipboard) return echec();
          navigator.clipboard.writeText(adresses.join(", ")).then(() => {
            setCopie(true);
            toast.success(n > 1 ? `${n} adresses copiées, à coller dans un message de relance.` : "Adresse copiée, à coller dans un message de relance.");
            setTimeout(() => setCopie(false), 1600);
          }, echec);
        }}
      >
        {copie ? <Check strokeWidth={2.25} className="text-success" aria-hidden="true" /> : <Copy strokeWidth={1.75} aria-hidden="true" />}
        {n > 1 ? "Copier les adresses sans sujet" : "Copier l’adresse sans sujet"}
        <span className="donnee text-xs text-ink-3">{formaterNombre(n)}</span>
      </Button>
    </>
  );
}
