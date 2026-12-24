"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { enregistrerEtapesChecklist } from "@/app/(admin)/admin/formations/actions";
import { EditeurListe, type ElementListe } from "@/components/admin/constructeur/editeur-liste";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { FINE, INSECABLE } from "@/lib/typographie";
import { MAX_ETAPES } from "@/lib/validations/checklist";

// Ce que le serveur garde : l'identifiant stable et le texte sans espaces autour.
const versServeur = (etapes: ElementListe[]) => etapes.map((e) => ({ id: e.cle, texte: e.texte.trim() }));

function valider(etapes: ElementListe[]) {
  if (!etapes.length) return "ajoutez au moins une étape.";
  const vide = etapes.findIndex((e) => !e.texte.trim());
  return vide >= 0 ? `l’étape ${vide + 1} est vide.` : null;
}

// Éditeur d'étapes, sur l'éditeur de liste commun. Chaque étape a un identifiant stable, créé ici (la clé de la ligne)
// : les cases cochées par les élèves le désignent, elles suivent donc l'étape quand on la déplace ou la renomme.
export function EditeurChecklist({ leconId, elements, version }: { leconId: string; elements: { id: string; texte: string }[] | null; version: unknown }) {
  const router = useRouter();
  // Première étape d'une check-list vide : identifiant tiré de la leçon, le même au rendu serveur et dans le navigateur.
  const [initial] = useState<ElementListe[]>(() =>
    elements?.length ? elements.map((e) => ({ cle: e.id, texte: e.texte })) : [{ cle: leconId.slice(-12), texte: "" }],
  );
  // Une version complète est déjà en ligne : la première sauvegarde recharge la page pour débloquer la publication.
  const [enLigne, setEnLigne] = useState(elements !== null);
  const {
    valeur: etapes,
    changer,
    enregistrer,
    probleme,
  } = useSauvegardeAuto({
    cle: `checklist:${leconId}`,
    initial,
    valider,
    nom: "les étapes",
    version,
    envoyer: (valeur, versionEnvoyee) => enregistrerEtapesChecklist({ id: leconId, elements: versServeur(valeur), version: versionEnvoyee }),
    versServeur,
    apresEnregistrement: () => {
      if (enLigne) return;
      setEnLigne(true);
      router.refresh();
    },
  });

  return (
    <section aria-labelledby={`titre-etapes-${leconId}`} className="grid gap-2.5">
      <div className="grid gap-0.5">
        <h2 id={`titre-etapes-${leconId}`} className="titre-carte">
          Étapes <span className="donnee font-normal text-ink-3">{etapes.length}</span>
        </h2>
        <p className="texte-meta max-w-texte text-ink-3">
          Tout cocher termine la leçon.
          {/* Raccourcis : au pointeur fin et sur une largeur où la phrase tient encore sur une ligne */}
          <span className="pointer-coarse:hidden @max-[640px]:hidden">
            {" "}
            Entrée ajoute, Alt{INSECABLE}↑{INSECABLE}↓ déplace.
          </span>
        </p>
      </div>
      <div className="grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong">
        <EditeurListe
          id={`etape-${leconId}`}
          libelle="Étapes"
          elements={etapes}
          changer={changer}
          enregistrer={enregistrer}
          nom={(i) => `Étape ${i + 1}`}
          designe={(i) => `l’étape ${i + 1}`}
          max={MAX_ETAPES}
          longueur={300}
          annonce="Étape supprimée."
          ajouter="Ajouter une étape"
          pied={
            probleme ? (
              <p className="texte-meta min-w-0 text-ink-2">
                {etapes.some((e) => e.texte.trim())
                  ? `Pas encore enregistré${FINE}: ${probleme}`
                  : enLigne
                    ? `Une check-list vide ne s’enregistre pas${FINE}: la version précédente reste en ligne.`
                    : "Écrivez une première étape pour pouvoir publier cette check-list."}
              </p>
            ) : null
          }
        />
      </div>
    </section>
  );
}
