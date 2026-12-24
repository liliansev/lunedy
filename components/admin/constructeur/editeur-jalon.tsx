"use client";

import { useState } from "react";
import { enregistrerCompetencesJalon } from "@/app/(admin)/admin/formations/actions";
import { EditeurListe, type ElementListe } from "@/components/admin/constructeur/editeur-liste";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { FieldExemple } from "@/components/ui/field";
import { FINE } from "@/lib/typographie";
import { MAX_COMPETENCES } from "@/lib/validations/jalon";

// Les lignes vides sont ignorées à l'envoi : une ligne qu'on vient d'ajouter n'empêche pas l'enregistrement.
const nettoyer = (competences: ElementListe[]) => competences.map((c) => c.texte.trim()).filter(Boolean);

function valider(competences: ElementListe[]) {
  const longue = competences.findIndex((c) => c.texte.trim().length > 160);
  return longue >= 0 ? `la compétence ${longue + 1} dépasse 160 caractères.` : null;
}

// Compétences d'un jalon, sur l'éditeur de liste commun (même repère numéroté que les étapes d'une check-list). Un
// jalon sans compétence reste valable : la carte de l'élève n'affiche alors que le jalon atteint.
export function EditeurJalon({ leconId, competences, version }: { leconId: string; competences: string[]; version: unknown }) {
  // Clés de départ fixes (rendu serveur et navigateur identiques) ; les lignes ajoutées ensuite en tirent une au hasard.
  const [initial] = useState<ElementListe[]>(() =>
    competences.length ? competences.map((texte, i) => ({ cle: `c${i}`, texte })) : [{ cle: "c0", texte: "" }],
  );
  const {
    valeur: lignes,
    changer,
    enregistrer,
    probleme,
  } = useSauvegardeAuto({
    cle: `jalon:${leconId}`,
    initial,
    valider,
    nom: "les compétences",
    version,
    envoyer: (valeur, versionEnvoyee) => enregistrerCompetencesJalon({ id: leconId, competences: nettoyer(valeur), version: versionEnvoyee }),
    versServeur: nettoyer,
  });
  const remplies = nettoyer(lignes).length;

  return (
    <section aria-labelledby={`titre-competences-${leconId}`} className="grid gap-2.5">
      <div className="grid gap-0.5">
        <h2 id={`titre-competences-${leconId}`} className="titre-carte">
          Compétences acquises <span className="donnee font-normal text-ink-3">{remplies}</span>
        </h2>
        <p className="texte-meta max-w-texte text-ink-3">Cochées sur la carte du module accompli</p>
      </div>
      <div className="grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong">
        <EditeurListe
          id={`competence-${leconId}`}
          libelle="Compétences"
          elements={lignes}
          changer={changer}
          enregistrer={enregistrer}
          nom={(i) => `Compétence ${i + 1}`}
          designe={(i) => `la compétence ${i + 1}`}
          max={MAX_COMPETENCES}
          longueur={200}
          annonce="Compétence retirée."
          ajouter="Ajouter une compétence"
          pied={
            <p className="texte-meta min-w-0 text-ink-3">
              {probleme
                ? `Pas encore enregistré${FINE}: ${probleme}`
                : lignes.length >= MAX_COMPETENCES
                  ? `${MAX_COMPETENCES} compétences au plus.`
                  : "Facultatif"}
            </p>
          }
        />
      </div>
      {/* Exemple seulement tant qu'aucune compétence n'est écrite */}
      {remplies ? null : <FieldExemple>Mener un entretien de découverte</FieldExemple>}
    </section>
  );
}
