"use client";

import { ChevronDown, ChevronsDownUp, ChevronsUpDown, GripVertical, Plus, Save, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerQuestionnaire } from "@/app/(admin)/admin/questionnaires/actions";
import { ControleOrdre } from "@/components/admin/constructeur/controle-ordre";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { annoncerDesactives } from "@/components/admin/qualiopi/questionnaires/interrupteur-actif";
import { type FormationChoix, TOUTES } from "@/components/admin/qualiopi/questionnaires/nouveau-questionnaire";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldExemple, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SortableList, SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import { Switch } from "@/components/ui/switch";
import { toastAnnulable } from "@/components/ui/toast";
import { echecAction } from "@/lib/action-echouee";
import { identifiantCourt } from "@/lib/identifiant";
import { FINE, formaterNombre } from "@/lib/typographie";
import { type QuestionQuestionnaire, questionnaireSchema, type TYPES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

type TypeQuestion = QuestionQuestionnaire["type"];
type Option = { cle: string; texte: string };
type Question = {
  cle: string;
  id: string;
  type: TypeQuestion;
  intitule: string;
  obligatoire: boolean;
  libelleMin: string;
  libelleMax: string;
  options: Option[];
  multiple: boolean;
  bonnes: string[];
  // Question déjà enregistrée quand des réponses existent : son type et l'ordre de ses réponses ne changent plus
  verrouillee: boolean;
};

export type QuestionnaireEdition = {
  id: string;
  type: (typeof TYPES_QUESTIONNAIRE)[number];
  formationId: string | null;
  titre: string;
  introduction: string | null;
  actif: boolean;
  questions: QuestionQuestionnaire[];
};

const TYPES: { value: TypeQuestion; label: string }[] = [
  { value: "echelle", label: "Échelle de 1 à 5" },
  { value: "choix", label: "Choix parmi des réponses" },
  { value: "texte", label: "Texte libre" },
];
const MAX_QUESTIONS = 60;
const MAX_OPTIONS = 10;

const nouvelleCle = () => `n${identifiantCourt()}`;

// Identifiant d'une question nouvelle : lettres seules (« q-kxwmab »), jamais celui d'une question présente ou retirée.
function nouvelId(pris: Set<string>) {
  for (;;) {
    const lettres = Array.from(crypto.getRandomValues(new Uint8Array(6)), (o) => String.fromCharCode(97 + (o % 26))).join("");
    const id = `q-${lettres}`;
    if (!pris.has(id)) return id;
  }
}

// Clés de départ déterministes (même rendu au serveur et au navigateur) ; les éléments ajoutés ensuite tirent les leurs.
function versEdition(questions: QuestionQuestionnaire[], verrou: boolean): Question[] {
  return questions.map((q, i) => {
    const options = q.type === "choix" ? q.options.map((texte, j) => ({ cle: `q${i}o${j}`, texte })) : [];
    return {
      cle: `q${i}`,
      id: q.id,
      type: q.type,
      intitule: q.intitule,
      obligatoire: q.obligatoire,
      libelleMin: q.type === "echelle" ? (q.libelleMin ?? "") : "",
      libelleMax: q.type === "echelle" ? (q.libelleMax ?? "") : "",
      options,
      multiple: q.type === "choix" ? q.multiple : false,
      bonnes: q.type === "choix" ? q.bonnes.map((i) => options[i]?.cle).filter((c): c is string => Boolean(c)) : [],
      verrouillee: verrou,
    };
  });
}

function versDonnees(questions: Question[], evaluation: boolean): QuestionQuestionnaire[] {
  return questions.map((q): QuestionQuestionnaire => {
    const base = { id: q.id, intitule: q.intitule.trim(), obligatoire: q.obligatoire };
    if (q.type === "echelle") return { ...base, type: "echelle", libelleMin: q.libelleMin.trim() || null, libelleMax: q.libelleMax.trim() || null };
    if (q.type === "texte") return { ...base, type: "texte" };
    return {
      ...base,
      type: "choix",
      options: q.options.map((o) => o.texte.trim()),
      multiple: q.multiple,
      bonnes: evaluation ? q.options.flatMap((o, i) => (q.bonnes.includes(o.cle) ? [i] : [])) : [],
    };
  });
}

// Éditeur d'un questionnaire (onglet Questions de /admin/questionnaires/<id>, à la largeur formulaire) : présentation
// (titre, introduction, portée), puis les questions, sur le modèle de l'éditeur de quiz (liste réordonnable, questions repliables, contrôle de
// ligne commun). Échelle de 1 à 5 avec ses libellés, choix (unique ou multiple, bonnes réponses pour l'évaluation des
// acquis) ou texte libre ; chacune obligatoire ou non. Un seul enregistrement (bouton ou ⌘S), validé par
// questionnaireSchema. L'état actif ne se règle pas ici mais par l'interrupteur de l'en-tête, immédiat : l'éditeur
// renvoie la valeur reçue de la page, relue après chaque bascule, et ne la compte pas dans « Non enregistré ».
// Avec des réponses : avertissement, portée figée, et les questions déjà enregistrées gardent leur type et l'ordre de
// leurs réponses (les réponses passées désignent une réponse par son rang).
export function EditeurQuestionnaire({
  questionnaire,
  formations,
  reponses,
}: {
  questionnaire: QuestionnaireEdition;
  formations: FormationChoix[];
  reponses: number;
}) {
  const router = useRouter();
  const evaluation = questionnaire.type === "EVALUATION";
  const aDesReponses = reponses > 0;
  const [initial] = useState(() => versEdition(questionnaire.questions, aDesReponses));
  const [questions, setQuestions] = useState<Question[]>(initial);
  const [titre, setTitre] = useState(questionnaire.titre);
  const [introduction, setIntroduction] = useState(questionnaire.introduction ?? "");
  const [portee, setPortee] = useState(questionnaire.formationId ?? TOUTES);
  // Identifiants retirés pendant la modification : jamais repris par une question nouvelle
  const [retires, setRetires] = useState<ReadonlySet<string>>(() => new Set());
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const contenu = () => ({
    id: questionnaire.id,
    type: questionnaire.type,
    formationId: portee === TOUTES ? null : portee,
    titre: titre.trim(),
    introduction: introduction.trim() || null,
    questions: versDonnees(questions, evaluation),
  });
  const [reference, setReference] = useState(() => JSON.stringify(contenu()));
  const modifie = JSON.stringify(contenu()) !== reference;

  // Quitter la page avec des modifications : le navigateur demande confirmation.
  useEffect(() => {
    if (!modifie) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [modifie]);

  // ⌘S ou Ctrl+S enregistre, comme les étapes d'une offre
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
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(() => new Set(initial.length <= 3 ? initial.map((q) => q.cle) : []));
  const toutOuvert = questions.length > 0 && questions.every((q) => ouvertes.has(q.cle));
  const items = useMemo(() => [{ value: TOUTES, label: "Toutes les formations" }, ...formations.map((f) => ({ value: f.id, label: f.titre }))], [formations]);

  function modifier(cle: string, modif: (q: Question) => Question) {
    setQuestions((avant) => avant.map((q) => (q.cle === cle ? modif(q) : q)));
  }

  function ajouterQuestion() {
    const cle = nouvelleCle();
    const pris = new Set([...questions.map((q) => q.id), ...retires]);
    setOuvertes((o) => new Set(o).add(cle));
    setQuestions((avant) => [
      ...avant,
      {
        cle,
        id: nouvelId(pris),
        type: "echelle",
        intitule: "",
        obligatoire: true,
        libelleMin: "",
        libelleMax: "",
        options: [],
        multiple: false,
        bonnes: [],
        verrouillee: false,
      },
    ]);
    focaliser({ id: `intitule-${cle}` });
  }

  function supprimerQuestion(index: number) {
    const retiree = questions[index];
    const voisine = questions[index + 1] ?? questions[index - 1];
    setRetires((r) => new Set(r).add(retiree.id));
    setQuestions((avant) => avant.filter((q) => q.cle !== retiree.cle));
    focaliser({ id: voisine ? `intitule-${voisine.cle}` : "ajouter-question" });
    toastAnnulable("Question supprimée.", () =>
      setQuestions((avant) => {
        if (avant.some((q) => q.cle === retiree.cle)) return avant;
        focaliser({ id: `intitule-${retiree.cle}`, depuisNotification: true });
        return [...avant.slice(0, index), retiree, ...avant.slice(index)];
      }),
    );
  }

  function deplacer(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= questions.length) return;
    setQuestions((avant) => {
      const copie = [...avant];
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });
  }

  function changerType(q: Question, type: TypeQuestion) {
    modifier(q.cle, (avant) => ({
      ...avant,
      type,
      obligatoire: type === "texte" ? false : avant.obligatoire,
      options:
        type === "choix" && avant.options.length < 2
          ? [...avant.options, ...Array.from({ length: 2 - avant.options.length }, () => ({ cle: nouvelleCle(), texte: "" }))]
          : avant.options,
    }));
  }

  function ajouterOption(q: Question) {
    const cle = nouvelleCle();
    modifier(q.cle, (avant) => ({ ...avant, options: [...avant.options, { cle, texte: "" }] }));
    focaliser({ id: `option-${cle}` });
  }

  function retirerOption(q: Question, j: number) {
    const voisine = q.options[j + 1] ?? q.options[j - 1];
    modifier(q.cle, (avant) => ({
      ...avant,
      options: avant.options.filter((_, k) => k !== j),
      bonnes: avant.bonnes.filter((b) => b !== avant.options[j].cle),
    }));
    if (voisine) focaliser({ id: `option-${voisine.cle}` });
  }

  function basculerBonne(q: Question, cle: string, bonne: boolean) {
    modifier(q.cle, (avant) => ({
      ...avant,
      bonnes: bonne ? (avant.multiple ? [...avant.bonnes, cle] : [cle]) : avant.bonnes.filter((b) => b !== cle),
    }));
  }

  async function enregistrer() {
    setErreur(null);
    const sansEtat = contenu();
    const donnees = { ...sansEtat, actif: questionnaire.actif };
    const lu = questionnaireSchema.safeParse(donnees);
    if (!lu.success) {
      const p = lu.error.issues[0];
      const rang = p?.path[0] === "questions" && typeof p.path[1] === "number" ? `Question ${p.path[1] + 1}${FINE}: ` : "";
      setErreur(`${rang}${p?.message ?? "Une valeur est invalide."}`);
      return;
    }
    setEnCours(true);
    const r = await enregistrerQuestionnaire(donnees).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("questionnaires, enregistrement", e) }));
    setEnCours(false);
    if (!r.ok) {
      setErreur(r.erreur);
      return;
    }
    setReference(JSON.stringify(sansEtat));
    toast.success("Questionnaire enregistré.", { description: annoncerDesactives(r.donnees.desactives) });
    router.refresh();
  }

  // Le raccourci appelle toujours la dernière version (valeurs saisies, état d'enregistrement)
  useEffect(() => {
    enregistrerRef.current = () => {
      if (!enCours && (modifie || erreur)) enregistrer().catch(console.error);
    };
  });

  return (
    <div className="grid w-full max-w-page-formulaire gap-6">
      {aDesReponses ? (
        <Alert variant="attention">
          <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>
            Déjà <span className="donnee">{formaterNombre(reponses)}</span> réponse{reponses > 1 ? "s" : ""}
          </AlertTitle>
          <AlertDescription>Retirer une question la sort des résultats</AlertDescription>
        </Alert>
      ) : null}

      <section aria-labelledby="titre-presentation" className="grid gap-2.5">
        <h2 id="titre-presentation" className="titre-carte">
          Présentation
        </h2>
        <Card variant="cadre" className="gap-4 px-ligne py-4 dark:border-line-strong">
          <Field className="gap-1.5">
            <FieldLabel>Titre</FieldLabel>
            <Input value={titre} maxLength={200} onValueChange={(v) => setTitre(v)} />
          </Field>
          <Field className="gap-1.5">
            <FieldLabel>Introduction</FieldLabel>
            <Textarea value={introduction} rows={2} maxLength={2000} onValueChange={(v) => setIntroduction(v)} />
            <FieldDescription>Montrée au stagiaire en tête du questionnaire</FieldDescription>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel>Portée</FieldLabel>
            <Select items={items} value={portee} onValueChange={(v) => v && setPortee(v)} disabled={aDesReponses}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {items.map((i) => (
                  <SelectItem key={i.value} value={i.value}>
                    {i.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              {aDesReponses ? `Figée${FINE}: des stagiaires ont déjà répondu` : "Un seul actif par portée, celui d’une formation d’abord"}
            </FieldDescription>
          </Field>
        </Card>
      </section>

      <section aria-labelledby="titre-questions" className="grid gap-2.5">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="grid gap-0.5">
            <h2 id="titre-questions" className="titre-carte">
              Questions <span className="donnee font-normal text-ink-3">{questions.length}</span>
            </h2>
            {evaluation ? <p className="texte-meta text-ink-3">Cochez les bonnes réponses des questions notées</p> : null}
          </div>
          {questions.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2"
              onClick={() => setOuvertes(toutOuvert ? new Set() : new Set(questions.map((q) => q.cle)))}
            >
              {toutOuvert ? <ChevronsDownUp strokeWidth={1.75} aria-hidden="true" /> : <ChevronsUpDown strokeWidth={1.75} aria-hidden="true" />}
              {toutOuvert ? "Tout replier" : "Tout déplier"}
            </Button>
          ) : null}
        </div>

        <div className="grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong">
          <Accordion multiple value={[...ouvertes]} onValueChange={(valeurs) => setOuvertes(new Set(valeurs))}>
            <SortableList
              value={questions.map((q) => q.cle)}
              onValueChange={(ordre) =>
                setQuestions((avant) => ordre.map((cle) => avant.find((q) => q.cle === cle)).filter((q): q is Question => q !== undefined))
              }
              label={(cle) => `Question ${questions.findIndex((q) => q.cle === cle) + 1}`}
              aria-label="Questions"
              className="divide-y divide-line"
            >
              {({ order }) =>
                order.map((cle) => {
                  const i = questions.findIndex((x) => x.cle === cle);
                  const q = questions[i];
                  if (!q) return null;
                  const ouverte = ouvertes.has(q.cle);
                  const libelleType = TYPES.find((t) => t.value === q.type)?.label;
                  return (
                    <SortableListItem key={q.cle} value={q.cle}>
                      <AccordionItem value={q.cle} className="border-b-0">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-1 px-3 pt-3 sm:px-4">
                          <AccordionHeader className="min-w-0">
                            <AccordionTrigger className="-mx-1.5 grid min-w-0 grid-cols-[18px_minmax(0,1fr)] items-start gap-x-2 rounded-md px-1.5 py-1.5">
                              <ChevronDown data-chevron className="mt-px size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                              {/* Repliée : sa place et l'intitulé d'abord, le type dessous ; dépliée, l'intitulé est dans le champ
                                  et la ligne ne dit plus que la place et le type */}
                              <span className="grid min-w-0 gap-0.5">
                                {ouverte ? null : (
                                  <span className="line-clamp-2 text-sm font-semibold text-pretty text-ink">
                                    <span className="tabular-nums">{i + 1}.</span> {q.intitule.trim() || "Question sans texte"}
                                  </span>
                                )}
                                <span className={ouverte ? "text-sm font-medium text-ink-2" : "texte-meta text-ink-3"}>
                                  {ouverte ? (
                                    <>
                                      Question <span className="tabular-nums">{i + 1}</span> ·{" "}
                                    </>
                                  ) : null}
                                  {libelleType}
                                  {q.obligatoire ? null : " · facultative"}
                                </span>
                              </span>
                            </AccordionTrigger>
                          </AccordionHeader>
                          <SortableListHandle value={q.cle} className="hidden @min-[560px]:inline-flex" aria-label={`Déplacer la question ${i + 1}`}>
                            <GripVertical strokeWidth={1.75} aria-hidden="true" />
                          </SortableListHandle>
                          <ControleOrdre
                            nom={`la question ${i + 1}`}
                            premier={i === 0}
                            dernier={i === questions.length - 1}
                            onMonter={() => deplacer(i, -1)}
                            onDescendre={() => deplacer(i, 1)}
                            onSupprimer={questions.length > 1 ? () => supprimerQuestion(i) : undefined}
                          />
                        </div>

                        <AccordionPanel>
                          <div className="grid gap-3 px-3 pt-1 pb-4 sm:px-4 sm:pl-[42px]">
                            <label htmlFor={`intitule-${q.cle}`} className="sr-only">
                              Intitulé de la question {i + 1}
                            </label>
                            <Textarea
                              id={`intitule-${q.cle}`}
                              rows={1}
                              maxLength={500}
                              value={q.intitule}
                              placeholder="Écrivez la question"
                              onChange={(e) => modifier(q.cle, (avant) => ({ ...avant, intitule: e.target.value.replace(/\n/g, " ") }))}
                              onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
                              className="resize-none font-semibold"
                            />

                            <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,16rem)_auto] @min-[560px]:items-end">
                              <Field className="gap-1.5">
                                <FieldLabel>Type de réponse</FieldLabel>
                                <Select items={TYPES} value={q.type} onValueChange={(v) => v && changerType(q, v)} disabled={q.verrouillee}>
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
                              <Field orientation="horizontal" className="min-h-10 items-center gap-2.5">
                                <Switch checked={q.obligatoire} onCheckedChange={(v) => modifier(q.cle, (avant) => ({ ...avant, obligatoire: v }))} />
                                <FieldLabel>Obligatoire</FieldLabel>
                              </Field>
                            </div>

                            {q.type === "echelle" ? (
                              <div className="grid gap-3 @min-[560px]:grid-cols-2">
                                <Field className="gap-1.5">
                                  <FieldLabel>Libellé de la note 1</FieldLabel>
                                  <Input value={q.libelleMin} maxLength={60} onValueChange={(v) => modifier(q.cle, (avant) => ({ ...avant, libelleMin: v }))} />
                                  {q.libelleMin ? null : <FieldExemple>Pas du tout satisfait</FieldExemple>}
                                </Field>
                                <Field className="gap-1.5">
                                  <FieldLabel>Libellé de la note 5</FieldLabel>
                                  <Input value={q.libelleMax} maxLength={60} onValueChange={(v) => modifier(q.cle, (avant) => ({ ...avant, libelleMax: v }))} />
                                  {q.libelleMax ? null : <FieldExemple>Très satisfait</FieldExemple>}
                                </Field>
                              </div>
                            ) : null}

                            {q.type === "choix" ? (
                              <fieldset className="grid gap-1">
                                <legend className="texte-meta mb-1.5 text-ink-3">Réponses proposées{evaluation ? ", bonnes réponses cochées" : ""}</legend>
                                {q.options.map((o, j) => (
                                  <div key={o.cle} className={q.verrouillee ? "grid" : "grid grid-cols-[minmax(0,1fr)_32px] items-start gap-x-2"}>
                                    <div className="flex min-w-0 items-start gap-2">
                                      {evaluation ? (
                                        <Checkbox
                                          checked={q.bonnes.includes(o.cle)}
                                          onCheckedChange={(c) => basculerBonne(q, o.cle, c === true)}
                                          aria-label={`La réponse ${j + 1} est une bonne réponse`}
                                          className="mt-3 ml-1"
                                        />
                                      ) : (
                                        <span className="donnee w-5 shrink-0 pt-[11px] text-right text-xs text-ink-3" aria-hidden="true">
                                          {j + 1}
                                        </span>
                                      )}
                                      <Textarea
                                        id={`option-${o.cle}`}
                                        rows={1}
                                        maxLength={300}
                                        value={o.texte}
                                        placeholder={`Réponse ${j + 1}`}
                                        aria-label={`Réponse ${j + 1} de la question ${i + 1}`}
                                        onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
                                        onChange={(e) =>
                                          modifier(q.cle, (avant) => ({
                                            ...avant,
                                            options: avant.options.map((r) => (r.cle === o.cle ? { ...r, texte: e.target.value.replace(/\n/g, " ") } : r)),
                                          }))
                                        }
                                        className="resize-none border-transparent bg-transparent not-focus:shadow-none hover:border-control-line"
                                      />
                                    </div>
                                    {/* Question déjà posée : ses réponses ne se retirent plus, la croix disparaît (l'alerte le dit) */}
                                    {q.verrouillee ? null : (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        className="mt-1 text-ink-3"
                                        aria-label={`Retirer la réponse ${j + 1}`}
                                        disabled={q.options.length <= 2}
                                        onClick={() => retirerOption(q, j)}
                                      >
                                        <X strokeWidth={1.75} aria-hidden="true" />
                                      </Button>
                                    )}
                                  </div>
                                ))}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                                  {q.options.length < MAX_OPTIONS ? (
                                    <Button type="button" variant="ghost" size="sm" className="w-fit text-ink-2" onClick={() => ajouterOption(q)}>
                                      <Plus strokeWidth={1.75} aria-hidden="true" />
                                      Ajouter une réponse
                                    </Button>
                                  ) : null}
                                  <Field orientation="horizontal" className="items-center gap-2.5">
                                    <Switch
                                      checked={q.multiple}
                                      onCheckedChange={(v) =>
                                        modifier(q.cle, (avant) => ({ ...avant, multiple: v, bonnes: v ? avant.bonnes : avant.bonnes.slice(0, 1) }))
                                      }
                                    />
                                    <FieldLabel>Plusieurs réponses possibles</FieldLabel>
                                  </Field>
                                </div>
                              </fieldset>
                            ) : null}

                            <p className="texte-meta text-ink-3">
                              Identifiant <span className="donnee text-ink-2">{q.id}</span>
                            </p>
                          </div>
                        </AccordionPanel>
                      </AccordionItem>
                    </SortableListItem>
                  );
                })
              }
            </SortableList>
          </Accordion>

          <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface-2 px-3 py-2.5">
            <Button id="ajouter-question" type="button" variant="outline" size="sm" disabled={questions.length >= MAX_QUESTIONS} onClick={ajouterQuestion}>
              <Plus strokeWidth={1.75} aria-hidden="true" />
              Ajouter une question
            </Button>
          </footer>
        </div>
      </section>

      {/* Barre d'enregistrement collée au bas de l'écran pendant la saisie */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-background/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5">
        <Button type="button" chargement={enCours} disabled={!modifie && !erreur} onClick={enregistrer}>
          <Save strokeWidth={1.75} aria-hidden="true" />
          Enregistrer
        </Button>
        <p className="texte-meta min-w-0 flex-1 text-ink-2" role="status">
          {erreur ? <span className="text-error">{erreur}</span> : enCours ? "Enregistrement…" : modifie ? "Non enregistré" : null}
        </p>
      </div>
    </div>
  );
}
