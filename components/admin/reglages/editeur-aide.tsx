"use client";

import { ChevronDown, PenLine, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerAide } from "@/app/(admin)/admin/reglages/actions";
import { Button } from "@/components/admin/controles";
import { useContact } from "@/components/contact";
import { EditeurMarkdown } from "@/components/admin/constructeur/editeur-markdown";
import { aideParDefaut } from "@/components/eleve/aide/aide-par-defaut";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Alert } from "@/components/ui/alert";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre } from "@/lib/typographie";
import { AIDE_MAX, aideSchema } from "@/lib/validations/reglages";

// Page d'aide de l'élève (/aide), en Markdown, dans l'éditeur commun des leçons (barre d'outils, aperçu au rendu des leçons).
// Vide (cas ordinaire), une seule ligne (2026-11-13, à la place d'un éditeur vide de 440 px, du texte par défaut en entier
// et d'un pied qui redisait l'intitulé) : les élèves lisent le texte par défaut, « Le modifier » ouvre l'éditeur prérempli,
// et le texte par défaut se déplie pour le lire. Enregistrement explicite, « Publier » : le texte est lu par les élèves.
// `lives` : les lives sont allumés dans Fonctions ; coupés, le texte par défaut n'en parle pas (comme chez l'élève).
export function EditeurAide({ initial, lives }: { initial: string; lives: boolean }) {
  const router = useRouter();
  const contact = useContact();
  const [texte, setTexte] = useState(initial);
  const [enregistre, setEnregistre] = useState(initial);
  const [edition, setEdition] = useState(Boolean(initial.trim()));
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const modifie = texte !== enregistre;

  function enregistrer() {
    const v = aideSchema.safeParse({ aideMd: texte });
    if (!v.success) return setErreur(v.error.issues[0]?.message ?? "Texte invalide.");
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await enregistrerAide(v.data);
        if (!r.ok) return setErreur(r.erreur);
        setEnregistre(texte);
        // Vidée : retour à la ligne compacte
        if (!texte.trim()) setEdition(false);
        toast.success(
          texte.trim() ? `Page d’aide publiée${FINE}: les élèves la lisent déjà.` : `Page d’aide vidée${FINE}: les élèves lisent le texte par défaut.`,
        );
        router.refresh();
      } catch (e) {
        setErreur(echecAction("réglages, page d’aide", e));
      }
    });
  }

  // Outils propres à la page d'aide, au bout de la barre de l'éditeur commun : partir du texte par défaut, ou y revenir.
  const outils = texte.trim() ? (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="anneau-dedans flex-none"
      onClick={() => {
        setTexte("");
        // Jamais publiée : on revient à la ligne compacte plutôt qu'à un éditeur vide
        if (!enregistre.trim()) setEdition(false);
      }}
    >
      <RotateCcw strokeWidth={1.75} aria-hidden="true" />
      Revenir au texte par défaut
    </Button>
  ) : (
    <Button type="button" variant="ghost" size="sm" className="anneau-dedans flex-none" onClick={() => setTexte(aideParDefaut(contact, { lives }))}>
      <PenLine strokeWidth={1.75} aria-hidden="true" />
      Partir du texte par défaut
    </Button>
  );

  if (!edition) {
    return (
      <Collapsible className="grid">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5">
          <p className="texte-meta text-ink-2">Les élèves lisent le texte par défaut</p>
          {/* Marge négative du retrait du bouton discret : passé sous la phrase (téléphone), « Le lire » part du même bord
              gauche qu'elle ; à droite de la phrase, le groupe reste calé à droite. */}
          <div className="-ml-3.5 flex flex-wrap items-center gap-1">
            <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" />}>
              Le lire
              <ChevronDown data-chevron strokeWidth={1.75} aria-hidden="true" />
            </CollapsibleTrigger>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTexte(aideParDefaut(contact, { lives }));
                setEdition(true);
              }}
            >
              <PenLine strokeWidth={1.75} aria-hidden="true" />
              Le modifier
            </Button>
          </div>
        </div>
        <CollapsiblePanel>
          <div className="border-t border-line px-4 py-4">
            <ContenuMarkdown source={aideParDefaut(contact, { lives })} />
          </div>
        </CollapsiblePanel>
      </Collapsible>
    );
  }

  return (
    <div className="grid">
      {/* L'éditeur Markdown commun (barre d'outils, Écrire, Côte à côte, Aperçu), posé à plat dans la carte de la section. */}
      <EditeurMarkdown
        id="reglage-aide"
        valeur={texte}
        onChange={setTexte}
        libelle="Page d’aide, en Markdown"
        maxLength={AIDE_MAX}
        decritPar="reglage-aide-pied"
        placeholder="Texte de la page d’aide"
        outils={outils}
        apercuVide={
          <>
            <span className="texte-meta text-ink-3">Texte par défaut{FINE}:</span>
            <ContenuMarkdown source={aideParDefaut(contact, { lives })} />
          </>
        }
        plat
        pied={
          <div id="reglage-aide-pied" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-4 py-3">
            <p className="texte-meta text-ink-3">
              <span className="donnee text-xs">{formaterNombre(texte.length)}</span> caractère{texte.length > 1 ? "s" : ""}
              {modifie ? <span className="text-warn-text"> · modifications non publiées</span> : null}
            </p>
            <Button type="button" chargement={enCours} disabled={!modifie} onClick={enregistrer}>
              Publier
            </Button>
          </div>
        }
      />
      {erreur ? (
        <div className="px-4 pb-3">
          <Alert variant="erreur">{erreur}</Alert>
        </div>
      ) : null}
    </div>
  );
}
