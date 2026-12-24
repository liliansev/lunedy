"use client";

import { Check, Pencil, Reply, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { corrigerDepot } from "@/app/(admin)/admin/ateliers/actions";
import { Button, Textarea } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { EMAIL, FINE } from "@/lib/typographie";

// Retour individuel sur un dépôt : l'élève le reçoit par e-mail à la première correction, et le retrouve dans l'atelier.
// Un retour déjà envoyé se lit d'abord (« Retour envoyé » et sa date relative, le texte, puis « Modifier ») : le
// retoucher ne renvoie aucun e-mail, le bouton le dit (« Enregistrer la modification », secondaire), et il ne s'allume
// que si le texte a changé. `envoyeLe` : la date du premier envoi (texte relatif, date complète en infobulle).
export type DateEnvoi = { texte: string; titre: string; iso: string };

export function CorrectionAtelier({
  depotId,
  eleve,
  initiale,
  envoyeLe = null,
}: {
  depotId: string;
  eleve: string;
  initiale: string | null;
  envoyeLe?: DateEnvoi | null;
}) {
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState(initiale ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const envoye = initiale !== null;
  const change = texte.trim() !== (initiale ?? "").trim();
  // Passage de la lecture à l'édition et retour : le focus suit. Au doigt, seul « Répondre » ouvre le clavier : c'est pour
  // écrire qu'on l'a touché ; « Modifier » laisse d'abord relire.
  const champ = useRef<HTMLTextAreaElement>(null);
  const modifier = useRef<HTMLButtonElement>(null);
  const bascule = useRef(false);
  useEffect(() => {
    if (!bascule.current) return;
    bascule.current = false;
    if (edition && (!envoye || window.matchMedia("(pointer: fine)").matches)) champ.current?.focus();
    if (!edition) modifier.current?.focus();
  }, [edition, envoye]);
  const basculer = (valeur: boolean) => {
    bascule.current = true;
    setEdition(valeur);
  };

  function envoyer() {
    demarrer(async () => {
      try {
        const r = await corrigerDepot({ depotId, correction: texte });
        if (!r.ok) return setErreur(r.erreur);
        setErreur(null);
        basculer(false);
        toast.success(
          envoye
            ? `Retour modifié${FINE}: aucun nouvel ${EMAIL} n’est parti.`
            : `Retour enregistré${FINE}: ${eleve} le reçoit par ${EMAIL} et le retrouve dans l’atelier.`,
        );
        router.refresh();
      } catch (e) {
        console.error(e);
        setErreur("Le retour n’a pas été enregistré. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  if (envoye && !edition) {
    return (
      <div className="grid min-w-0 gap-2">
        {/* Un seul intitulé : l'état et sa date (plus de « Votre retour » en second titre) */}
        <Etat
          ton="succes"
          detail={
            envoyeLe ? (
              <time dateTime={envoyeLe.iso || undefined} title={envoyeLe.titre}>
                {envoyeLe.texte}
              </time>
            ) : undefined
          }
        >
          Retour envoyé
        </Etat>
        <p className="max-w-texte rounded-md bg-surface-2 px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line text-ink-2">{texte}</p>
        <Button ref={modifier} variant="ghost" size="sm" className="-ml-3 w-fit" onClick={() => basculer(true)}>
          <Pencil strokeWidth={1.75} aria-hidden="true" />
          Modifier
        </Button>
      </div>
    );
  }

  // Un livrable se lit d'abord : la zone de réponse s'ouvre à la demande, la liste reste courte
  if (!edition)
    return (
      <Button ref={modifier} variant="outline" size="sm" className="w-fit" onClick={() => basculer(true)}>
        <Reply strokeWidth={1.75} aria-hidden="true" />
        Répondre
        <span className="sr-only">{` à ${eleve}`}</span>
      </Button>
    );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        envoyer();
      }}
      className="grid min-w-0 gap-2"
    >
      <Field invalid={erreur ? true : undefined} className="gap-2">
        <FieldLabel>{envoye ? "Votre retour" : `Votre retour à ${eleve}`}</FieldLabel>
        <Textarea
          ref={champ}
          rows={3}
          maxLength={5000}
          value={texte}
          onValueChange={(valeur) => {
            setTexte(valeur);
            setErreur(null);
          }}
        />
        <FieldError match role="alert">
          {erreur}
        </FieldError>
      </Field>
      {envoye ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="outline" size="sm" chargement={enCours} disabled={!change || !texte.trim()}>
            <Check strokeWidth={1.75} aria-hidden="true" />
            Enregistrer la modification
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={enCours}
            onClick={() => {
              setTexte(initiale ?? "");
              setErreur(null);
              basculer(false);
            }}
          >
            Annuler
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" chargement={enCours} disabled={!texte.trim()}>
            <Send strokeWidth={1.75} aria-hidden="true" />
            Envoyer le retour
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={enCours} onClick={() => basculer(false)}>
            Annuler
          </Button>
        </div>
      )}
    </form>
  );
}
