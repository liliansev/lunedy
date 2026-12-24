"use client";

import { ChevronDown, ChevronsDownUp, ChevronsUpDown, GripVertical, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FocusEvent, type KeyboardEvent } from "react";
import { enregistrerQuestionsQuiz } from "@/app/(admin)/admin/formations/actions";
import { ControleOrdre } from "@/components/admin/constructeur/controle-ordre";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { Button, Textarea } from "@/components/admin/controles";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { SortableList, SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import { toastAnnulable } from "@/components/ui/toast";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { identifiantCourt } from "@/lib/identifiant";
import { FINE, guillemets } from "@/lib/typographie";
import { donneesQuizSchema, MAX_OPTIONS, MAX_QUESTIONS, SEUIL_QUIZ, type QuestionQuiz } from "@/lib/validations/quiz";

type Reponse = { cle: string; texte: string };
type Question = { cle: string; question: string; options: Reponse[]; bonne: string | null; explication: string };

// Identifiants stables côté navigateur : une réponse garde sa clé quand on en retire une autre,
// donc la bonne réponse cochée reste la bonne.
function versEdition(questions: QuestionQuiz[] | null): Question[] {
  if (!questions?.length)
    return [
      {
        cle: "q0",
        question: "",
        options: [
          { cle: "q0r0", texte: "" },
          { cle: "q0r1", texte: "" },
        ],
        bonne: null,
        explication: "",
      },
    ];
  return questions.map((q, i) => ({
    cle: `q${i}`,
    question: q.question,
    options: q.options.map((texte, j) => ({ cle: `q${i}r${j}`, texte })),
    bonne: `q${i}r${q.bonne}`,
    explication: q.explication ?? "",
  }));
}

function versDonnees(questions: Question[]): QuestionQuiz[] {
  return questions.map((q) => ({
    question: q.question.trim(),
    options: q.options.map((o) => o.texte.trim()),
    bonne: q.options.findIndex((o) => o.cle === q.bonne),
    explication: q.explication.trim() || undefined,
  }));
}

const commencee = (q: Question) => q.question.trim() !== "" || q.options.some((o) => o.texte.trim() !== "");

function aCompleter(q: Question) {
  if (!q.question.trim()) return "écrivez la question";
  if (q.options.some((o) => !o.texte.trim())) return "une réponse est vide";
  if (!q.options.some((o) => o.cle === q.bonne)) return "cochez la bonne réponse";
  return null;
}

function valider(questions: Question[]) {
  if (!questions.length) return "ajoutez au moins une question.";
  for (const [i, q] of questions.entries()) {
    const manque = aCompleter(q);
    if (manque) return `question ${i + 1}, ${manque}.`;
  }
  const lu = donneesQuizSchema.safeParse({ questions: versDonnees(questions) });
  return lu.success ? null : (lu.error.issues[0]?.message ?? "une valeur est invalide.");
}

// Les champs de réponse sont dans le groupe de boutons radio : les flèches doivent déplacer le curseur
// dans le champ, pas la bonne réponse, et le groupe ne doit pas sélectionner tout le texte au focus.
const garderLesFleches = (e: KeyboardEvent) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) e.stopPropagation();
};
const garderLaSelection = (e: FocusEvent) => e.stopPropagation();

// Éditeur de questions : chaque question a de 2 à 6 réponses dont une juste, et une explication facultative montrée
// après la réponse. Enregistré seul, comme le reste du constructeur ; une question incomplète bloque l'envoi et le dit.
export function EditeurQuiz({ leconId, questions: initiales, version }: { leconId: string; questions: QuestionQuiz[] | null; version: unknown }) {
  const router = useRouter();
  const [initial] = useState(() => versEdition(initiales));
  const nouvelleCle = () => `n${identifiantCourt()}`;
  // Une version complète est déjà en ligne : la première sauvegarde recharge la page pour débloquer la publication.
  const [enLigne, setEnLigne] = useState(initiales !== null);
  const {
    valeur: questions,
    changer,
    enregistrer,
    probleme,
  } = useSauvegardeAuto({
    cle: `quiz:${leconId}`,
    initial,
    nom: "les questions",
    version,
    envoyer: (valeur, versionEnvoyee) => enregistrerQuestionsQuiz({ id: leconId, questions: versDonnees(valeur), version: versionEnvoyee }),
    versServeur: versDonnees,
    valider,
    apresEnregistrement: () => {
      if (enLigne) return;
      setEnLigne(true);
      router.refresh();
    },
  });

  const focaliser = useFocusApresRendu();
  // Questions dépliées : toutes pour un quiz court ; au-delà de deux, celles à compléter (les autres se lisent en résumé :
  // la question et sa bonne réponse). Une question ajoutée arrive dépliée.
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(
    () => new Set(initial.length <= 2 ? initial.map((q) => q.cle) : initial.filter((q) => aCompleter(q)).map((q) => q.cle)),
  );
  const ouvrir = (cle: string) => setOuvertes((o) => new Set(o).add(cle));
  const toutOuvert = questions.every((q) => ouvertes.has(q.cle));

  function modifier(cle: string, modif: (q: Question) => Question) {
    changer((avant) => avant.map((q) => (q.cle === cle ? modif(q) : q)));
  }

  function ajouterQuestion() {
    const cle = nouvelleCle();
    ouvrir(cle);
    changer((avant) => [
      ...avant,
      {
        cle,
        question: "",
        options: [
          { cle: nouvelleCle(), texte: "" },
          { cle: nouvelleCle(), texte: "" },
        ],
        bonne: null,
        explication: "",
      },
    ]);
    focaliser({ id: `question-${cle}` });
  }

  function supprimerQuestion(index: number) {
    const retiree = questions[index];
    const suivante = questions[index + 1] ?? questions[index - 1];
    changer((avant) => avant.filter((q) => q.cle !== retiree.cle));
    focaliser({ id: suivante ? `question-${suivante.cle}` : `ajouter-question-${leconId}` });
    toastAnnulable("Question supprimée.", () =>
      changer((avant) => {
        if (avant.some((q) => q.cle === retiree.cle)) return avant;
        focaliser({ id: `question-${retiree.cle}`, depuisNotification: true });
        return [...avant.slice(0, index), retiree, ...avant.slice(index)];
      }),
    );
  }

  // « Monter », « Descendre » du menu « … » au doigt ; ailleurs, la poignée de la liste réordonnable.
  function deplacer(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= questions.length) return;
    changer((avant) => {
      const copie = [...avant];
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });
  }

  function reordonner(ordre: string[]) {
    changer((avant) => ordre.map((cle) => avant.find((q) => q.cle === cle)).filter((q): q is Question => q !== undefined));
  }

  function ajouterReponse(q: Question) {
    const cle = nouvelleCle();
    modifier(q.cle, (avant) => ({ ...avant, options: [...avant.options, { cle, texte: "" }] }));
    focaliser({ id: `reponse-${cle}` });
  }

  function retirerReponse(q: Question, j: number) {
    const voisine = q.options[j + 1] ?? q.options[j - 1];
    modifier(q.cle, (avant) => ({
      ...avant,
      options: avant.options.filter((_, k) => k !== j),
      bonne: avant.bonne === avant.options[j].cle ? null : avant.bonne,
    }));
    if (voisine) focaliser({ id: `reponse-${voisine.cle}` });
  }

  return (
    <section aria-labelledby={`titre-questions-${leconId}`} className="grid gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="grid gap-0.5">
          <h2 id={`titre-questions-${leconId}`} className="titre-carte">
            Questions <span className="donnee font-normal text-ink-3">{questions.length}</span>
          </h2>
          <p className="texte-meta max-w-texte text-ink-3">
            Réussi à partir de{" "}
            <span className="donnee">
              {SEUIL_QUIZ}
              {FINE}%
            </span>{" "}
            de bonnes réponses.
          </p>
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
            onValueChange={(ordre) => reordonner(ordre)}
            label={(cle) => `Question ${questions.findIndex((q) => q.cle === cle) + 1}`}
            aria-label="Questions"
            className="divide-y divide-line"
          >
            {({ order }) =>
              order.map((cle) => {
                const i = questions.findIndex((x) => x.cle === cle);
                const q = questions[i];
                if (!q) return null;
                const manque = aCompleter(q);
                const bonne = q.options.find((o) => o.cle === q.bonne);
                const ouverte = ouvertes.has(q.cle);
                return (
                  <SortableListItem key={q.cle} value={q.cle}>
                    <AccordionItem value={q.cle} className="border-b-0">
                      {/* En-tête de la question : surtitre « Question 1 » (au téléphone comme sur ordinateur), résumé quand elle
                      est repliée (la question et sa bonne réponse), contrôle d'ordre à droite, dans la même colonne que
                      les croix des réponses. */}
                      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-1 px-3 pt-3 sm:px-4">
                        <AccordionHeader className="min-w-0">
                          <AccordionTrigger className="-mx-1.5 grid min-w-0 grid-cols-[18px_minmax(0,1fr)] items-start gap-x-2 rounded-md px-1.5 py-1.5">
                            <ChevronDown data-chevron className="mt-px size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                            <span className="grid min-w-0 gap-1">
                              <span className="surtitre">
                                Question <span className="tabular-nums">{i + 1}</span>
                                {manque && commencee(q) ? <span className="text-warn-text"> · à compléter</span> : null}
                              </span>
                              {ouverte ? null : (
                                <span className="grid min-w-0 gap-0.5">
                                  <span className="truncate text-sm font-semibold text-ink">{q.question.trim() || "Question sans texte"}</span>
                                  <span className="texte-meta truncate text-ink-3">
                                    {bonne?.texte.trim() ? (
                                      <>
                                        Bonne réponse{FINE}: <span className="text-ink-2">{guillemets(bonne.texte.trim())}</span>
                                      </>
                                    ) : (
                                      "Bonne réponse à cocher"
                                    )}
                                  </span>
                                </span>
                              )}
                            </span>
                          </AccordionTrigger>
                        </AccordionHeader>
                        <SortableListHandle value={q.cle} aria-label={`Déplacer la question ${i + 1}`}>
                          <GripVertical strokeWidth={1.75} aria-hidden="true" />
                        </SortableListHandle>
                        <ControleOrdre
                          nom={`la question ${i + 1}`}
                          premier={i === 0}
                          dernier={i === questions.length - 1}
                          onMonter={() => deplacer(i, -1)}
                          onDescendre={() => deplacer(i, 1)}
                          onSupprimer={() => supprimerQuestion(i)}
                        />
                      </div>

                      <AccordionPanel>
                        {/* Une grille à deux colonnes pour toute la question : le contenu, puis la colonne des contrôles (32 px,
                        les croix des réponses). Question, réponses et explication finissent au même bord droit. */}
                        <div className="grid grid-cols-[minmax(0,1fr)_32px] gap-x-2 gap-y-3 px-3 pt-1 pb-4 sm:px-4 sm:pl-[42px]">
                          <label htmlFor={`question-${q.cle}`} className="sr-only">
                            Question {i + 1}
                          </label>
                          <Textarea
                            id={`question-${q.cle}`}
                            rows={1}
                            maxLength={500}
                            value={q.question}
                            placeholder="Écrivez la question"
                            onChange={(e) => modifier(q.cle, (avant) => ({ ...avant, question: e.target.value.replace(/\n/g, " ") }))}
                            onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
                            onBlur={() => enregistrer()}
                            className="col-start-1 resize-none font-semibold"
                          />

                          <fieldset className="col-span-2 grid gap-1">
                            <legend className="texte-meta mb-1.5 text-ink-3">Réponses proposées, bonne réponse cochée</legend>
                            <RadioGroup
                              value={q.bonne}
                              onValueChange={(bonne) => {
                                modifier(q.cle, (avant) => ({ ...avant, bonne }));
                              }}
                              aria-label={`Bonne réponse de la question ${i + 1}`}
                              className="gap-1"
                            >
                              {q.options.map((o, j) => (
                                <div key={o.cle} className="grid grid-cols-[minmax(0,1fr)_32px] items-start gap-x-2">
                                  <div className="flex min-w-0 items-start gap-2">
                                    <Radio value={o.cle} aria-label={`La réponse ${j + 1} est la bonne`} className="mt-3 ml-1" />
                                    {/* Sans bord au repos (la liste se lit comme un texte), cerné au survol et au focus ; zone
                                    de texte qui grandit : au téléphone, une longue réponse passe à la ligne au lieu d'être
                                    coupée. */}
                                    <Textarea
                                      id={`reponse-${o.cle}`}
                                      rows={1}
                                      maxLength={300}
                                      value={o.texte}
                                      placeholder={`Réponse ${j + 1}`}
                                      aria-label={`Réponse ${j + 1} de la question ${i + 1}`}
                                      onKeyDown={(e) => {
                                        garderLesFleches(e);
                                        if (e.key === "Enter") e.preventDefault();
                                      }}
                                      onFocus={garderLaSelection}
                                      onChange={(e) =>
                                        modifier(q.cle, (avant) => ({
                                          ...avant,
                                          options: avant.options.map((r) => (r.cle === o.cle ? { ...r, texte: e.target.value.replace(/\n/g, " ") } : r)),
                                        }))
                                      }
                                      onBlur={() => enregistrer()}
                                      className="resize-none border-transparent bg-transparent not-focus:shadow-none hover:border-control-line"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="mt-1 text-ink-3"
                                    aria-label={`Retirer la réponse ${j + 1}`}
                                    disabled={q.options.length <= 2}
                                    onClick={() => retirerReponse(q, j)}
                                  >
                                    <X strokeWidth={1.75} aria-hidden="true" />
                                  </Button>
                                </div>
                              ))}
                            </RadioGroup>
                            {q.options.length < MAX_OPTIONS ? (
                              <Button type="button" variant="ghost" size="sm" className="w-fit text-ink-2" onClick={() => ajouterReponse(q)}>
                                <Plus strokeWidth={1.75} aria-hidden="true" />
                                Ajouter une réponse
                              </Button>
                            ) : null}
                          </fieldset>

                          <div className="col-start-1 grid gap-1.5">
                            <label htmlFor={`explication-${q.cle}`} className="texte-meta text-ink-3">
                              Explication montrée après la réponse (facultative)
                            </label>
                            <Textarea
                              id={`explication-${q.cle}`}
                              rows={2}
                              maxLength={1000}
                              value={q.explication}
                              onChange={(e) => modifier(q.cle, (avant) => ({ ...avant, explication: e.target.value }))}
                              onBlur={() => enregistrer()}
                            />
                          </div>

                          {manque && commencee(q) ? (
                            <p className="texte-meta col-start-1 text-warn-text">
                              À compléter{FINE}: {manque}.
                            </p>
                          ) : null}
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
          <Button
            id={`ajouter-question-${leconId}`}
            type="button"
            variant="outline"
            size="sm"
            disabled={questions.length >= MAX_QUESTIONS}
            onClick={ajouterQuestion}
          >
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Ajouter une question
          </Button>
          {probleme ? (
            <p className="texte-meta min-w-0 text-ink-2">
              {questions.some(commencee)
                ? `Pas encore enregistré${FINE}: ${probleme}`
                : enLigne
                  ? `Un quiz vide ne s’enregistre pas${FINE}: la version précédente reste en ligne.`
                  : "Écrivez une première question complète pour pouvoir publier ce quiz."}
            </p>
          ) : null}
        </footer>
      </div>
    </section>
  );
}
