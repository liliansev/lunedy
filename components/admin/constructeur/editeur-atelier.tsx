"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { enregistrerAtelier } from "@/app/(admin)/admin/formations/actions";
import { EditeurListe, type ElementListe } from "@/components/admin/constructeur/editeur-liste";
import { EditeurMarkdown } from "@/components/admin/constructeur/editeur-markdown";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { Input, Textarea } from "@/components/admin/controles";
import { FieldDescription, FieldExemple } from "@/components/ui/field";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { formaterMinutes } from "@/lib/duree";
import { FINE, INSECABLE } from "@/lib/typographie";
import type { DonneesAtelier } from "@/lib/validations/atelier";

// `duree` : un nombre de minutes, saisi en chiffres (la consigne l'écrit « 45 min », « 1 h 30 »).
type Edition = { objectif: string; duree: string; livrable: string; etapes: ElementListe[]; verifications: ElementListe[]; correctionMd: string };

const MAX_LIGNES = 20;
const remplies = (l: ElementListe[]) => l.map((e) => e.texte.trim()).filter(Boolean);
const versListe = (lignes: string[] | undefined, prefixe: string): ElementListe[] =>
  lignes?.length ? lignes.map((texte, i) => ({ cle: `${prefixe}${i}`, texte })) : [{ cle: `${prefixe}0`, texte: "" }];

// Minutes lues dans une durée déjà écrite (« 45 min », « 1 h 30 », « 2 heures ») : même lecture que le programme de
// l'élève (dureeDuTexte, lib/formation.ts). Un texte sans durée chiffrée ne donne rien.
function minutesDe(texte: string | undefined) {
  if (!texte) return "";
  const heures = texte.match(/(\d{1,2})\s*h(?:eures?)?\b\s*(?:(\d{1,2})\s*(?:min(?:utes?)?)?)?/i);
  if (heures) return String(Number(heures[1]) * 60 + Number(heures[2] ?? 0) || "");
  const minutes = texte.match(/(\d{1,3})\s*min(?:utes?)?\b/i) ?? texte.match(/^\s*(\d{1,3})\s*$/);
  return minutes ? String(Number(minutes[1]) || "") : "";
}

// Ce que le serveur garde : textes sans espaces autour, durée écrite « 45 min », lignes vides retirées.
const versServeur = (v: Edition) => ({
  objectif: v.objectif.trim(),
  duree: v.duree ? (formaterMinutes(Number(v.duree) * 60) ?? "") : "",
  livrable: v.livrable.trim(),
  etapes: remplies(v.etapes),
  verifications: remplies(v.verifications),
  correctionMd: v.correctionMd,
});

function valider(v: Edition) {
  if (!v.objectif.trim()) return "écrivez l’objectif de l’atelier.";
  if (!remplies(v.etapes).length) return "écrivez au moins une étape.";
  if (v.duree && !(Number(v.duree) >= 1 && Number(v.duree) <= 600)) return "la durée va de 1 à 600 minutes.";
  return null;
}

// Consigne d'un atelier : objectif, durée en minutes, livrable, étapes et vérifications avant dépôt (l'éditeur de liste
// commun, comme la check-list), puis le corrigé type que l'élève découvre après son dépôt (l'éditeur Markdown commun).
// Enregistrée seule, comme le reste du constructeur.
export function EditeurAtelier({ leconId, donnees, version }: { leconId: string; donnees: DonneesAtelier | null; version: unknown }) {
  const router = useRouter();
  const ids = useId();
  const [initial] = useState<Edition>(() => ({
    objectif: donnees?.objectif ?? "",
    duree: minutesDe(donnees?.duree),
    livrable: donnees?.livrable ?? "",
    etapes: versListe(donnees?.etapes, "e"),
    verifications: versListe(donnees?.verifications, "v"),
    correctionMd: donnees?.correctionMd ?? "",
  }));
  const [enLigne, setEnLigne] = useState(donnees !== null);
  const { valeur, changer, enregistrer, probleme } = useSauvegardeAuto({
    cle: `atelier:${leconId}`,
    initial,
    valider,
    nom: "la consigne",
    version,
    envoyer: (v, versionEnvoyee) => enregistrerAtelier({ id: leconId, ...versServeur(v), version: versionEnvoyee }),
    versServeur,
    apresEnregistrement: () => {
      if (enLigne) return;
      setEnLigne(true);
      router.refresh();
    },
  });

  const champ = (nom: "objectif" | "livrable") => ({
    id: `${ids}-${nom}`,
    value: valeur[nom],
    onChange: (e: { target: { value: string } }) => changer((avant) => ({ ...avant, [nom]: e.target.value })),
    onBlur: () => enregistrer(),
  });
  const liste = (nom: "etapes" | "verifications") => (suivante: (avant: ElementListe[]) => ElementListe[]) =>
    changer((avant) => ({ ...avant, [nom]: suivante(avant[nom]) }));
  const etiquette = "text-sm font-semibold";
  const commence = Boolean(valeur.objectif.trim() || remplies(valeur.etapes).length || valeur.livrable.trim());
  const cadre = "grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong";

  return (
    <section aria-labelledby={`${ids}-titre`} className="grid gap-6">
      <div className="grid gap-2.5">
        <div className="grid gap-0.5">
          <h2 id={`${ids}-titre`} className="titre-carte">
            Consigne
          </h2>
          <p className="texte-meta max-w-texte text-ink-3">L’atelier se valide au dépôt du livrable</p>
        </div>
        <div className={`${cadre} gap-4 px-4 py-4 sm:px-5`}>
          <div className="grid gap-1.5">
            <label htmlFor={`${ids}-objectif`} className={etiquette}>
              Objectif
            </label>
            {/* Exemple seulement sous un champ vide (règle de FieldExemple) */}
            <Textarea rows={2} maxLength={500} aria-describedby={valeur.objectif.trim() ? undefined : `${ids}-objectif-ex`} {...champ("objectif")} />
            {valeur.objectif.trim() ? null : (
              <FieldExemple id={`${ids}-objectif-ex`}>Chaque matin, les factures en retard reçoivent une relance polie, une seule fois.</FieldExemple>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
            <div className="grid content-start gap-1.5">
              <label htmlFor={`${ids}-duree`} className={etiquette}>
                Durée estimée
              </label>
              {/* En minutes, chiffres seulement : la durée s'affiche en mono dans le programme et le constructeur. */}
              <NumberInput
                min={1}
                max={600}
                step={1}
                format={{ maximumFractionDigits: 0 }}
                value={valeur.duree ? Number(valeur.duree) : null}
                onValueChange={(duree) => changer((avant) => ({ ...avant, duree: duree === null ? "" : String(Math.round(duree)) }))}
                onValueCommit={() => enregistrer()}
              >
                <NumberInputGroup>
                  <NumberInputControl id={`${ids}-duree`} aria-describedby={`${ids}-duree-aide`} className="font-mono" />
                  <span className="donnee pointer-events-none grid place-items-center pr-3 text-ink-3" aria-hidden="true">
                    min
                  </span>
                </NumberInputGroup>
              </NumberInput>
              <FieldDescription id={`${ids}-duree-aide`}>Facultative</FieldDescription>
            </div>
            <div className="grid content-start gap-1.5">
              <label htmlFor={`${ids}-livrable`} className={etiquette}>
                Livrable attendu
              </label>
              <Input maxLength={160} autoComplete="off" aria-describedby={valeur.livrable.trim() ? undefined : `${ids}-livrable-ex`} {...champ("livrable")} />
              {valeur.livrable.trim() ? null : <FieldExemple id={`${ids}-livrable-ex`}>le JSON du workflow</FieldExemple>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-2.5">
        <div className="grid gap-0.5">
          <h3 className="titre-carte">
            Étapes <span className="donnee font-normal text-ink-3">{remplies(valeur.etapes).length}</span>
          </h3>
          <p className="texte-meta max-w-texte text-ink-3">
            Dans l’ordre.
            {/* Raccourcis : au pointeur fin et sur une largeur où la phrase tient encore sur une ligne */}
            <span className="pointer-coarse:hidden @max-[640px]:hidden">
              {" "}
              Entrée ajoute, Alt{INSECABLE}↑{INSECABLE}↓ déplace.
            </span>
          </p>
        </div>
        <div className={cadre}>
          <EditeurListe
            id={`${ids}-etape`}
            libelle="Étapes"
            elements={valeur.etapes}
            changer={liste("etapes")}
            enregistrer={enregistrer}
            nom={(i) => `Étape ${i + 1}`}
            designe={(i) => `l’étape ${i + 1}`}
            max={MAX_LIGNES}
            longueur={300}
            annonce="Étape supprimée."
            ajouter="Ajouter une étape"
          />
        </div>
      </div>

      <div className="grid gap-2.5">
        <div className="grid gap-0.5">
          <h3 className="titre-carte">
            Avant de déposer <span className="donnee font-normal text-ink-3">{remplies(valeur.verifications).length}</span>
          </h3>
          <p className="texte-meta max-w-texte text-ink-3">Facultatif, coché par l’élève avant l’envoi</p>
        </div>
        <div className={cadre}>
          <EditeurListe
            id={`${ids}-verification`}
            libelle="Vérifications"
            elements={valeur.verifications}
            changer={liste("verifications")}
            enregistrer={enregistrer}
            nom={(i) => `Vérification ${i + 1}`}
            designe={(i) => `la vérification ${i + 1}`}
            max={MAX_LIGNES}
            longueur={300}
            placeholder={(i) => (i === 0 ? "Vérification" : `Vérification ${i + 1}`)}
            annonce="Vérification supprimée."
            ajouter="Ajouter une vérification"
          />
        </div>
      </div>

      <div className="grid gap-2.5">
        <div className="grid gap-0.5">
          <h3 className="titre-carte">Corrigé type</h3>
          <p className="texte-meta max-w-texte text-ink-3">Facultatif, montré à l’élève après son dépôt</p>
        </div>
        <EditeurMarkdown
          id={`${ids}-correctionMd`}
          valeur={valeur.correctionMd}
          onChange={(texte) => changer((avant) => ({ ...avant, correctionMd: texte }))}
          onBlur={() => enregistrer()}
          libelle="Corrigé type, en Markdown"
          compact
          maxLength={20_000}
          placeholder="Le corrigé, en Markdown"
        />
      </div>

      {probleme ? (
        <p className="texte-meta text-ink-2" role="status">
          {commence
            ? `Pas encore enregistré${FINE}: ${probleme}`
            : enLigne
              ? `Une consigne vide ne s’enregistre pas${FINE}: la version précédente reste en ligne.`
              : "Écrivez l’objectif et une première étape pour pouvoir publier cet atelier."}
        </p>
      ) : null}
    </section>
  );
}
