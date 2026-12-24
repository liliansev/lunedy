"use client";

import { Check, Pencil, Send } from "lucide-react";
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
  const [edition, setEdition] = useState(initiale === null);
  const [texte, setTexte] = useState(initiale ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const envoye = initiale !== null;
  const change = texte.trim() !== (initiale ?? "").trim();
  // Passage de la lecture à l'édition et retour : le focus suit (le champ à la souris et au clavier, jamais au doigt,
  // où il ouvrirait le clavier d'iOS ; « Modifier » au retour).
  const champ = useRef<HTMLTextAreaElement>(null);
  const modifier = useRef<HTMLButtonElement>(null);
  const bascule = useRef(false);
  useEffect(() => {
    if (!bascule.current) return;
    bascule.current = false;
    if (edition && window.matchMedia("(pointer: fine)").matches) champ.current?.focus();
    if (!edition) modifier.current?.focus();
  }, [edition]);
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
        if (envoye) basculer(false);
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
          rows={4}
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
        <Button type="submit" size="sm" chargement={enCours} disabled={!texte.trim()} className="w-fit">
          <Send strokeWidth={1.75} aria-hidden="true" />
          Envoyer le retour
        </Button>
      )}
    </form>
  );
}
