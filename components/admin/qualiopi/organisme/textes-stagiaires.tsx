"use client";

import { PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerTexteStagiaire } from "@/app/(admin)/admin/reglages/qualiopi-actions";
import { Button } from "@/components/admin/controles";
import { EditeurMarkdown } from "@/components/admin/constructeur/editeur-markdown";
import { TEXTE_STAGIAIRE_MAX } from "@/components/admin/qualiopi/organisme/limites";
import { Alert } from "@/components/ui/alert";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre } from "@/lib/typographie";

type Champ = "livretMd" | "reglementMd";

// Livret d'accueil et règlement intérieur (indicateur 9), en Markdown, remis au stagiaire qui les accepte dans son
// espace. Chacun sur une ligne tant qu'il est vide ; « Écrire » ouvre l'éditeur commun (Écrire, Côte à côte, Aperçu).
// Enregistrement explicite : les stagiaires lisent la version enregistrée.
export function TextesStagiaires({ livret, reglement }: { livret: string; reglement: string }) {
  return (
    <div className="grid">
      <TexteStagiaire champ="livretMd" nom="Livret d’accueil" initial={livret} />
      <div className="border-t border-line">
        <TexteStagiaire champ="reglementMd" nom="Règlement intérieur" initial={reglement} />
      </div>
    </div>
  );
}

function TexteStagiaire({ champ, nom, initial }: { champ: Champ; nom: string; initial: string }) {
  const router = useRouter();
  const [texte, setTexte] = useState(initial);
  const [enregistre, setEnregistre] = useState(initial);
  const [edition, setEdition] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const modifie = texte !== enregistre;
  const id = `reglage-${champ}`;

  function enregistrer() {
    if (texte.length > TEXTE_STAGIAIRE_MAX) return setErreur(`${formaterNombre(TEXTE_STAGIAIRE_MAX)} caractères au plus.`);
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await enregistrerTexteStagiaire({ champ, texte });
        if (!r.ok) return setErreur(r.erreur);
        setEnregistre(texte);
        if (!texte.trim()) setEdition(false);
        toast.success(texte.trim() ? `${nom} enregistré${FINE}: les stagiaires lisent cette version.` : `${nom} vidé.`);
        router.refresh();
      } catch (e) {
        setErreur(echecAction(`réglages, ${nom.toLowerCase()}`, e));
      }
    });
  }

  if (!edition) {
    const longueur = enregistre.trim().length;
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5">
        <div className="grid min-w-0 gap-0.5">
          <span className="text-sm font-medium text-ink">{nom}</span>
          <span className="texte-meta text-ink-3">
            {longueur ? (
              <>
                <span className="donnee text-xs">{formaterNombre(enregistre.length)}</span> caractères
              </>
            ) : (
              "Pas encore écrit"
            )}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setEdition(true)}
          aria-label={`${longueur ? "Modifier" : "Écrire"} le ${nom.toLowerCase()}`}
        >
          <PenLine strokeWidth={1.75} aria-hidden="true" />
          {longueur ? "Modifier" : "Écrire"}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid">
      <p className="px-4 pt-3.5 pb-2 text-sm font-medium text-ink">{nom}</p>
      <EditeurMarkdown
        id={id}
        valeur={texte}
        onChange={setTexte}
        libelle={`${nom}, en Markdown`}
        maxLength={TEXTE_STAGIAIRE_MAX}
        decritPar={`${id}-pied`}
        placeholder={nom}
        plat
        pied={
          <div id={`${id}-pied`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-4 py-3">
            <p className="texte-meta text-ink-3">
              <span className="donnee text-xs">{formaterNombre(texte.length)}</span> caractère{texte.length > 1 ? "s" : ""}
              {modifie ? <span className="text-warn-text"> · modifications non enregistrées</span> : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setTexte(enregistre);
                  setErreur(null);
                  setEdition(false);
                }}
              >
                {modifie ? "Annuler" : "Fermer"}
              </Button>
              <Button type="button" chargement={enCours} disabled={!modifie} onClick={enregistrer}>
                Enregistrer
              </Button>
            </div>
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
