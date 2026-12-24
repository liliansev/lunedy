"use client";

import { ChevronsDownUp, ChevronsUpDown, CircleAlert, Plus, RotateCw, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerGrilleAction } from "@/app/(admin)/admin/grilles/actions";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { Button, Input, Textarea } from "@/components/admin/controles";
import {
  CompetenceEditeur,
  type CompetenceEdition,
  criteresEcrits,
  type ErreursCompetence,
  seuilLu,
} from "@/components/admin/qualiopi/jury/competence-editeur";
import { type BaremeEdition, NotationEditeur, noteMaxEdition, versBareme, versBaremeEdition } from "@/components/admin/qualiopi/jury/notation-editeur";
import { Accordion } from "@/components/ui/accordion";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SortableList } from "@/components/ui/sortable-list";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { identifiantCourt } from "@/lib/identifiant";
import type { GrilleLue } from "@/lib/qualiopi/jury/grilles";
import { MAX_COMPETENCES, resumeCompetences } from "@/lib/qualiopi/jury/import-tableau";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { type EntreeGrille, grilleSchema, LIBELLES_TYPE_CERTIFICATION, TYPES_CERTIFICATION } from "@/lib/validations/jury";

type TypeCertification = (typeof TYPES_CERTIFICATION)[number];
const TYPES = TYPES_CERTIFICATION.map((t) => ({ value: t, label: LIBELLES_TYPE_CERTIFICATION[t] }));

// Ce que l'éditeur reçoit de la page (lib/qualiopi/jury/grilles.ts, lireGrille)
export type GrilleAEditer = Omit<GrilleLue, "archiveeLe" | "epreuves" | "epreuvesFigees">;

type Entete = {
  titre: string;
  description: string;
  certificationType: TypeCertification;
  certificationCode: string;
  certificationIntitule: string;
  blocCode: string;
  blocIntitule: string;
  certificateurNom: string;
  certificateurSiret: string;
  mentionPied: string;
};

// Clés de départ déterministes (même rendu au serveur et au navigateur) : les identifiants de la base ; une grille née
// sans compétence s'ouvre sur une première compétence à écrire, de clés tirées de l'identifiant de la grille. Les
// éléments ajoutés ensuite tirent les leurs (identifiantCourt), que le serveur garde comme identifiants.
function versEdition(g: GrilleAEditer): { entete: Entete; bareme: BaremeEdition; competences: CompetenceEdition[] } {
  const entete: Entete = {
    titre: g.titre,
    description: g.description ?? "",
    certificationType: g.certificationType,
    certificationCode: g.certificationCode ?? "",
    certificationIntitule: g.certificationIntitule,
    blocCode: g.blocCode ?? "",
    blocIntitule: g.blocIntitule ?? "",
    certificateurNom: g.certificateurNom ?? "",
    certificateurSiret: g.certificateurSiret ?? "",
    mentionPied: g.mentionPied ?? "",
  };
  const competences: CompetenceEdition[] = g.competences.length
    ? g.competences.map((c) => ({
        cle: c.id,
        code: c.code,
        intitule: c.intitule,
        seuil: c.seuil === null ? "" : String(c.seuil),
        criteres: c.criteres.length ? c.criteres.map((cr) => ({ cle: cr.id, texte: cr.texte })) : [{ cle: `${c.id}-1`, texte: "" }],
      }))
    : [{ cle: `${g.id}-c1`, code: "C1", intitule: "", seuil: "", criteres: [{ cle: `${g.id}-c1-1`, texte: "" }] }];
  return { entete, bareme: versBaremeEdition(g.bareme), competences };
}

// Ce qui part au serveur (entrée de grilleSchema), et pour chaque compétence le rang affiché de chaque critère envoyé
// (les lignes de critère laissées vides ne partent pas)
function versDonnees(id: string, version: number, entete: Entete, bareme: BaremeEdition, competences: CompetenceEdition[]) {
  const rangs: number[][] = [];
  const donnees: EntreeGrille = {
    id,
    version,
    ...entete,
    bareme: versBareme(bareme),
    competences: competences.map((c, i) => {
      rangs[i] = [];
      const criteres = c.criteres.flatMap((cr, j) => {
        if (!cr.texte.trim()) return [];
        rangs[i].push(j + 1);
        return [{ id: cr.cle, texte: cr.texte }];
      });
      return { id: c.cle, code: c.code, intitule: c.intitule, seuil: seuilLu(c.seuil), criteres };
    }),
  };
  return { donnees, rangs };
}

// Contenu comparé pour « Non enregistré » : sans les identifiants (que le serveur peut remplacer) ni la version
const contenu = (d: EntreeGrille) =>
  JSON.stringify({
    ...d,
    id: undefined,
    version: undefined,
    competences: d.competences.map((c) => ({ ...c, id: undefined, criteres: c.criteres.map((cr) => cr.texte) })),
  });

type Validation = { erreurs: Map<string, string>; parCompetence: Map<number, ErreursCompetence>; premiere: string | null };

// Erreurs de grilleSchema rangées par champ (en-tête) et par compétence ; un seuil illisible est signalé ici, le schéma
// ne voyant qu'un seuil vide
function valider(donnees: EntreeGrille, rangs: number[][], competences: CompetenceEdition[]): Validation {
  const erreurs = new Map<string, string>();
  const parCompetence = new Map<number, ErreursCompetence>();
  let premiere: string | null = null;
  const pour = (i: number) => {
    const e = parCompetence.get(i) ?? { parCritere: [] };
    parCompetence.set(i, e);
    return e;
  };
  const noter = (message: string, ou: string) => {
    premiere ??= `${ou}${message}`;
  };
  competences.forEach((c, i) => {
    if (c.seuil.trim() && seuilLu(c.seuil) === null) {
      pour(i).seuil = "Un nombre entier de points.";
      noter("Un nombre entier de points.", `Compétence ${i + 1}${FINE}: `);
    }
  });
  const lu = grilleSchema.safeParse(donnees);
  if (!lu.success) {
    for (const p of lu.error.issues) {
      const [racine, i, champ, j] = p.path;
      if (racine === "competences" && typeof i === "number") {
        const e = pour(i);
        if (champ === "criteres" && typeof j === "number") {
          const rang = rangs[i]?.[j] ?? j + 1;
          if (!e.parCritere.some((x) => x.rang === rang)) e.parCritere.push({ rang, message: p.message });
          noter(p.message, `Compétence ${i + 1}, critère ${rang}${FINE}: `);
        } else if (champ === "code" || champ === "intitule" || champ === "seuil" || champ === "criteres") {
          e[champ] ??= p.message;
          noter(p.message, `Compétence ${i + 1}${FINE}: `);
        }
      } else if (racine === "bareme") {
        const cle = p.path.join(".");
        if (!erreurs.has(cle)) erreurs.set(cle, p.message);
        noter(p.message, `Notation${FINE}: `);
      } else if (typeof racine === "string") {
        if (!erreurs.has(racine)) erreurs.set(racine, p.message);
        noter(p.message, "");
      }
    }
  }
  return { erreurs, parCompetence, premiere };
}

// Code libre suivant (« C4 ») pour une compétence ajoutée
function codeSuivant(competences: CompetenceEdition[]) {
  const pris = new Set(competences.map((c) => c.code.trim().toLowerCase()));
  let n = competences.length + 1;
  while (pris.has(`c${n}`)) n++;
  return `C${n}`;
}

// Éditeur d'une grille d'évaluation (/admin/grilles/<id>, à la largeur formulaire) : présentation (titre, mise en
// situation), certification visée (type, numéro, intitulé, bloc, certificateur, mention de pied), notation (échelle, règle de
// décision, mot employé), puis les compétences,
// sur le modèle de l'éditeur de questionnaire (liste réordonnable, compétences repliables, contrôle de ligne commun) :
// code, intitulé, points pour valider (vide : plus de la moitié des points), critères ordonnés. Un seul enregistrement
// pour tout l'arbre (bouton ou ⌘S), validé par grilleSchema, avec la version lue à l'ouverture : si la grille a changé
// ailleurs entre-temps, rien n'est écrit et l'éditeur le dit. Les erreurs s'affichent sous leurs champs après une
// première tentative, et suivent la saisie.
export function EditeurGrille({ grille }: { grille: GrilleAEditer }) {
  const router = useRouter();
  const [initial] = useState(() => versEdition(grille));
  const [entete, setEntete] = useState<Entete>(initial.entete);
  const [bareme, setBareme] = useState<BaremeEdition>(initial.bareme);
  const [competences, setCompetences] = useState<CompetenceEdition[]>(initial.competences);
  const [version, setVersion] = useState(grille.version);
  const [tente, setTente] = useState(false);
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [conflit, setConflit] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const { donnees, rangs } = useMemo(() => versDonnees(grille.id, version, entete, bareme, competences), [grille.id, version, entete, bareme, competences]);
  const validation = useMemo(() => valider(donnees, rangs, competences), [donnees, rangs, competences]);
  const [reference, setReference] = useState(() =>
    contenu(versDonnees(grille.id, grille.version, initial.entete, initial.bareme, initial.competences).donnees),
  );
  const modifie = contenu(donnees) !== reference;
  const erreurs = tente ? validation : null;
  const message = erreurServeur ?? (tente ? validation.premiere : null);

  // Quitter la page avec des modifications : le navigateur demande confirmation.
  useEffect(() => {
    if (!modifie) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [modifie]);

  // ⌘S ou Ctrl+S enregistre, comme l'éditeur de questionnaire
  const enregistrerRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        enregistrerRef.current();
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  const focaliser = useFocusApresRendu();
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(() => new Set(initial.competences.length <= 3 ? initial.competences.map((c) => c.cle) : []));
  const toutOuvert = competences.length > 0 && competences.every((c) => ouvertes.has(c.cle));
  const criteresParCompetence = competences.map((c) => criteresEcrits(c).length);
  const noteMax = noteMaxEdition(bareme);
  const points = noteMax * criteresParCompetence.reduce((a, b) => a + b, 0);

  function changerEntete<K extends keyof Entete>(cle: K, valeur: Entete[K]) {
    setEntete((avant) => ({ ...avant, [cle]: valeur }));
  }

  function changerCompetence(cle: string, modif: (avant: CompetenceEdition) => CompetenceEdition) {
    setCompetences((avant) => avant.map((c) => (c.cle === cle ? modif(c) : c)));
  }

  function ajouterCompetence() {
    const cle = identifiantCourt();
    setOuvertes((o) => new Set(o).add(cle));
    setCompetences((avant) => [...avant, { cle, code: codeSuivant(avant), intitule: "", seuil: "", criteres: [{ cle: identifiantCourt(), texte: "" }] }]);
    focaliser({ id: `intitule-${cle}` });
  }

  function supprimerCompetence(index: number) {
    const retiree = competences[index];
    const voisine = competences[index + 1] ?? competences[index - 1];
    setCompetences((avant) => avant.filter((c) => c.cle !== retiree.cle));
    focaliser({ id: voisine ? `code-${voisine.cle}` : "ajouter-competence" });
    toastAnnulable("Compétence supprimée.", () =>
      setCompetences((avant) => {
        if (avant.some((c) => c.cle === retiree.cle)) return avant;
        focaliser({ id: `code-${retiree.cle}`, depuisNotification: true });
        return [...avant.slice(0, index), retiree, ...avant.slice(index)];
      }),
    );
  }

  function deplacer(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= competences.length) return;
    setCompetences((avant) => {
      const copie = [...avant];
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });
  }

  // Identifiants retenus par le serveur : ceux de l'éditeur, sauf rare collision ; une clé remplacée suit sa compétence
  // ou son critère, où qu'ils soient passés pendant l'enregistrement
  function adopter(envoyees: EntreeGrille["competences"], retenues: { id: string; criteres: string[] }[]) {
    const remplace = new Map<string, string>();
    envoyees.forEach((c, i) => {
      const r = retenues[i];
      if (!r) return;
      if (c.id && c.id !== r.id) remplace.set(c.id, r.id);
      c.criteres.forEach((cr, j) => {
        if (cr.id && r.criteres[j] && cr.id !== r.criteres[j]) remplace.set(cr.id, r.criteres[j]);
      });
    });
    if (!remplace.size) return;
    const cle = (k: string) => remplace.get(k) ?? k;
    setCompetences((avant) => avant.map((c) => ({ ...c, cle: cle(c.cle), criteres: c.criteres.map((cr) => ({ ...cr, cle: cle(cr.cle) })) })));
    setOuvertes((avant) => new Set([...avant].map(cle)));
  }

  async function enregistrer() {
    setErreurServeur(null);
    setTente(true);
    if (validation.premiere) return;
    const envoi = donnees;
    setEnCours(true);
    const r = await enregistrerGrilleAction(envoi).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("grilles, enregistrement", e) }));
    setEnCours(false);
    if (!r.ok) {
      setErreurServeur(r.erreur);
      if ("conflit" in r) setConflit(true);
      return;
    }
    setVersion(r.donnees.version);
    adopter(envoi.competences, r.donnees.competences);
    setReference(contenu(envoi));
    setTente(false);
    toast.success("Grille enregistrée.");
    router.refresh();
  }

  // Le raccourci appelle toujours la dernière version (valeurs saisies, état d'enregistrement)
  useEffect(() => {
    enregistrerRef.current = () => {
      if (!enCours && !conflit && (modifie || message)) enregistrer().catch(console.error);
    };
  });

  const erreurChamp = (cle: keyof Entete) => erreurs?.erreurs.get(cle);
  const champ = (cle: keyof Entete, libelle: string, options: { max: number; exemple?: string; description?: string; mono?: boolean } = { max: 300 }) => (
    <Field invalid={erreurChamp(cle) ? true : undefined} className="gap-1.5">
      <FieldLabel>{libelle}</FieldLabel>
      <Input
        value={entete[cle]}
        maxLength={options.max}
        autoComplete="off"
        className={options.mono ? "tabular-nums" : undefined}
        onValueChange={(v) => changerEntete(cle, v)}
      />
      {options.exemple && !entete[cle] ? <FieldExemple>{options.exemple}</FieldExemple> : null}
      {options.description ? <FieldDescription>{options.description}</FieldDescription> : null}
      <FieldError match>{erreurChamp(cle)}</FieldError>
    </Field>
  );

  return (
    <div className="grid w-full max-w-page-formulaire gap-6">
      {conflit ? (
        <Alert variant="erreur">
          <CircleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Grille modifiée ailleurs</AlertTitle>
          <AlertDescription>Rien n’a été enregistré. Rechargez la page pour repartir de la version enregistrée.</AlertDescription>
          <AlertAction>
            <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
              <RotateCw strokeWidth={1.75} aria-hidden="true" />
              Recharger
            </Button>
          </AlertAction>
        </Alert>
      ) : null}

      <section aria-labelledby="titre-presentation" className="grid gap-2.5">
        <h2 id="titre-presentation" className="titre-carte">
          Présentation
        </h2>
        <Card variant="cadre" className="gap-4 px-ligne py-4 dark:border-line-strong">
          {champ("titre", "Titre de la grille", { max: 200 })}
          <Field invalid={erreurChamp("description") ? true : undefined} className="gap-1.5">
            <FieldLabel>Mise en situation professionnelle</FieldLabel>
            <Textarea value={entete.description} rows={3} maxLength={4000} onValueChange={(v) => changerEntete("description", v)} />
            <FieldDescription>Facultative, en tête de la grille du jury</FieldDescription>
            <FieldError match>{erreurChamp("description")}</FieldError>
          </Field>
        </Card>
      </section>

      <section aria-labelledby="titre-certification" className="grid gap-2.5">
        <h2 id="titre-certification" className="titre-carte">
          Certification
        </h2>
        <Card variant="cadre" className="gap-4 px-ligne py-4 dark:border-line-strong">
          <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
            <Field className="gap-1.5">
              <FieldLabel>Type</FieldLabel>
              <Select items={TYPES} value={entete.certificationType} onValueChange={(v) => v && changerEntete("certificationType", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {champ("certificationCode", entete.certificationType === "AUTRE" ? "Code" : "Numéro", {
              max: 20,
              mono: true,
              exemple: entete.certificationType === "AUTRE" ? undefined : "12345",
            })}
          </div>
          {champ("certificationIntitule", "Intitulé de la certification")}
          <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
            {champ("blocCode", "Bloc", { max: 20, exemple: "BC02" })}
            {champ("blocIntitule", "Intitulé du bloc")}
          </div>
          <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
            {champ("certificateurNom", "Certificateur", { max: 200 })}
            {champ("certificateurSiret", "SIRET du certificateur", { max: 20, mono: true })}
          </div>
          <Field invalid={erreurChamp("mentionPied") ? true : undefined} className="gap-1.5">
            <FieldLabel>Mention de pied</FieldLabel>
            <Textarea value={entete.mentionPied} rows={2} maxLength={1000} onValueChange={(v) => changerEntete("mentionPied", v)} />
            <FieldDescription>Au bas de la grille signée, comme le demande le certificateur</FieldDescription>
            <FieldError match>{erreurChamp("mentionPied")}</FieldError>
          </Field>
        </Card>
      </section>

      <NotationEditeur bareme={bareme} changer={setBareme} competences={competences.length} points={points} erreurs={erreurs?.erreurs ?? null} />

      <section aria-labelledby="titre-competences" className="grid gap-2.5">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="grid gap-0.5">
            <h2 id="titre-competences" className="titre-carte">
              Compétences <span className="donnee font-normal text-ink-3">{competences.length}</span>
            </h2>
            <p className="texte-meta text-ink-3">
              {resumeCompetences(criteresParCompetence)}
              {points ? ` · ${formaterNombre(points)}${INSECABLE}points` : ""}
            </p>
          </div>
          {competences.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2"
              onClick={() => setOuvertes(toutOuvert ? new Set() : new Set(competences.map((c) => c.cle)))}
            >
              {toutOuvert ? <ChevronsDownUp strokeWidth={1.75} aria-hidden="true" /> : <ChevronsUpDown strokeWidth={1.75} aria-hidden="true" />}
              {toutOuvert ? "Tout replier" : "Tout déplier"}
            </Button>
          ) : null}
        </div>
        {erreurs?.erreurs.get("competences") ? <p className="text-sm text-error">{erreurs.erreurs.get("competences")}</p> : null}

        <div className="grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong">
          <Accordion multiple value={[...ouvertes]} onValueChange={(valeurs) => setOuvertes(new Set(valeurs))}>
            <SortableList
              value={competences.map((c) => c.cle)}
              onValueChange={(ordre) =>
                setCompetences((avant) => ordre.map((cle) => avant.find((c) => c.cle === cle)).filter((c): c is CompetenceEdition => c !== undefined))
              }
              label={(cle) => `Compétence ${competences.findIndex((c) => c.cle === cle) + 1}`}
              aria-label="Compétences"
              className="divide-y divide-line"
            >
              {({ order }) =>
                order.map((cle) => {
                  const i = competences.findIndex((c) => c.cle === cle);
                  const c = competences[i];
                  if (!c) return null;
                  return (
                    <CompetenceEditeur
                      key={c.cle}
                      competence={c}
                      index={i}
                      total={competences.length}
                      noteMax={noteMax}
                      ouverte={ouvertes.has(c.cle)}
                      erreurs={erreurs?.parCompetence.get(i) ?? null}
                      changer={(modif) => changerCompetence(c.cle, modif)}
                      monter={() => deplacer(i, -1)}
                      descendre={() => deplacer(i, 1)}
                      supprimer={() => supprimerCompetence(i)}
                    />
                  );
                })
              }
            </SortableList>
          </Accordion>

          <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface-2 px-3 py-2.5">
            <Button
              id="ajouter-competence"
              type="button"
              variant="outline"
              size="sm"
              disabled={competences.length >= MAX_COMPETENCES}
              onClick={ajouterCompetence}
            >
              <Plus strokeWidth={1.75} aria-hidden="true" />
              Ajouter une compétence
            </Button>
          </footer>
        </div>
      </section>

      {/* Barre d'enregistrement collée au bas de l'écran pendant la saisie */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-background/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5">
        <Button type="button" chargement={enCours} disabled={conflit || (!modifie && !message)} onClick={enregistrer}>
          <Save strokeWidth={1.75} aria-hidden="true" />
          Enregistrer
        </Button>
        <p className="texte-meta min-w-0 flex-1 text-ink-2" role="status">
          {message ? <span className="text-error">{message}</span> : enCours ? "Enregistrement…" : modifie ? "Non enregistré" : "Enregistré"}
        </p>
      </div>
    </div>
  );
}
