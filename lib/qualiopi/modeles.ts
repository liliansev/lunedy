import { FINE } from "@/lib/typographie";
import type { QuestionQuestionnaire } from "@/lib/validations/qualiopi";

type TypeModele = "BESOINS" | "EVALUATION" | "SATISFACTION_CHAUD" | "SATISFACTION_FROID";

export type ModeleQuestionnaire = {
  type: TypeModele;
  titre: string;
  introduction: string;
  // Ce que l'admin lit en choisissant le modèle (jamais montré au stagiaire)
  note: string;
  questions: QuestionQuestionnaire[];
};

// Identifiant de la question du recueil des besoins recopiée dans l'inscription (Inscription.besoinsAdaptation) : convention
// avec la partie Sessions du pack, qui la lit sous ce nom.
export const QUESTION_ADAPTATION = "adaptation";

const SATISFAIT = { libelleMin: "Pas du tout satisfait", libelleMax: "Très satisfait" };

const echelle = (id: string, intitule: string, bornes: { libelleMin: string; libelleMax: string } = SATISFAIT): QuestionQuestionnaire => ({
  id,
  type: "echelle",
  intitule,
  obligatoire: true,
  ...bornes,
});
const texte = (id: string, intitule: string, obligatoire = false): QuestionQuestionnaire => ({ id, type: "texte", intitule, obligatoire });
const choix = (
  id: string,
  intitule: string,
  options: string[],
  { multiple = false, bonnes = [] as number[], obligatoire = true } = {},
): QuestionQuestionnaire => ({
  id,
  type: "choix",
  intitule,
  options,
  multiple,
  bonnes,
  obligatoire,
});

// Quatre modèles prêts à l'emploi pour un organisme certifié Qualiopi, copiés dans un nouveau questionnaire puis modifiables :
// recueil des besoins (indicateurs 4 et 26), évaluation des acquis à l'entrée et à la sortie (8 et 11), satisfaction à chaud
// et à froid (30). Identifiants de questions stables, en lettres et tirets : les réponses passées les désignent.
export function modelesQuestionnaires(): ModeleQuestionnaire[] {
  return [
    {
      type: "BESOINS",
      titre: "Recueil de vos besoins",
      introduction: `Ces quelques questions nous aident à adapter la formation à votre situation. Vos réponses restent confidentielles${FINE}: seule l’équipe pédagogique les lit.`,
      note: "Objectifs, contexte, niveau, disponibilités et besoins d’adaptation",
      questions: [
        texte("objectifs", `Qu’attendez-vous de cette formation${FINE}? Quels objectifs vous fixez-vous${FINE}?`, true),
        texte("contexte", `Décrivez votre contexte professionnel${FINE}: votre poste, votre secteur, ce que vous voulez mettre en pratique.`, true),
        echelle("niveau", `Comment évaluez-vous votre niveau actuel sur le sujet de la formation${FINE}?`, {
          libelleMin: "Grand débutant",
          libelleMax: "Très à l’aise",
        }),
        choix("disponibilite", `Combien de temps pouvez-vous consacrer à la formation chaque semaine${FINE}?`, [
          "Moins de 2 heures",
          "De 2 à 4 heures",
          "De 4 à 8 heures",
          "Plus de 8 heures",
        ]),
        choix("creneaux", `À quels moments préférez-vous vous former${FINE}?`, ["Le matin", "À midi", "L’après-midi", "Le soir", "Le week-end"], {
          multiple: true,
          obligatoire: false,
        }),
        texte(QUESTION_ADAPTATION, `Avez-vous des besoins d’adaptation (situation de handicap, contraintes particulières)${FINE}?`),
      ],
    },
    {
      type: "EVALUATION",
      titre: "Évaluation de vos acquis",
      introduction: `Répondez seul et sans chercher les réponses${FINE}: ce questionnaire mesure ce que vous savez à l’entrée, puis à la sortie de la formation. Il ne compte pas dans votre réussite.`,
      note: "Cinq questions d’exemple, à remplacer par les vôtres",
      questions: [
        choix(
          "declencheur",
          `Qu’est-ce qu’un déclencheur dans une automatisation${FINE}?`,
          ["L’événement qui lance le scénario", "La dernière étape du scénario", "Un message d’erreur"],
          {
            bonnes: [0],
          },
        ),
        choix(
          "filtre",
          `À quoi sert un filtre entre deux étapes${FINE}?`,
          ["À ne laisser passer que les éléments qui remplissent une condition", "À accélérer le scénario", "À changer le format des dates"],
          { bonnes: [0] },
        ),
        choix(
          "secrets",
          `Que faut-il retirer avant de partager une automatisation${FINE}?`,
          ["Les clés d’API et les mots de passe", "Le nom du scénario", "Les notes de chaque étape"],
          {
            bonnes: [0],
          },
        ),
        choix(
          "erreur",
          `Un scénario échoue sur une donnée manquante. Que faites-vous d’abord${FINE}?`,
          ["Je lis le détail de l’exécution qui a échoué", "Je supprime le scénario et je recommence", "Je le relance sans rien changer"],
          { bonnes: [0] },
        ),
        choix(
          "taches",
          `Parmi ces tâches, lesquelles se prêtent bien à l’automatisation${FINE}?`,
          ["Recopier des données d’un outil à un autre", "Envoyer un rappel à date fixe", "Mener un entretien annuel"],
          { multiple: true, bonnes: [0, 1] },
        ),
      ],
    },
    {
      type: "SATISFACTION_CHAUD",
      titre: "Votre avis sur la formation",
      introduction: `Votre avis nous sert à améliorer la formation. Comptez trois minutes${FINE}; une note de 1 à 5 par question, puis deux questions ouvertes.`,
      note: "Sept notes de 1 à 5 et deux questions ouvertes, en fin de formation",
      questions: [
        echelle("contenus", `Les contenus de la formation vous ont-ils satisfait${FINE}?`),
        echelle("formateur", `Le formateur a-t-il répondu à vos attentes (clarté, disponibilité, réponses à vos questions)${FINE}?`),
        echelle("rythme", `Le rythme de la formation vous a-t-il convenu${FINE}?`, { libelleMin: "Pas du tout", libelleMax: "Tout à fait" }),
        echelle("supports", `Les supports (vidéos, documents, exercices) vous ont-ils été utiles${FINE}?`, {
          libelleMin: "Pas du tout utiles",
          libelleMax: "Très utiles",
        }),
        echelle("plateforme", `La plateforme de formation a-t-elle été simple à utiliser${FINE}?`, { libelleMin: "Pas du tout", libelleMax: "Tout à fait" }),
        echelle("objectifs", `La formation vous a-t-elle permis d’atteindre vos objectifs${FINE}?`, { libelleMin: "Pas du tout", libelleMax: "Tout à fait" }),
        echelle("recommandation", `Recommanderiez-vous cette formation à un collègue${FINE}?`, { libelleMin: "Certainement pas", libelleMax: "Certainement" }),
        texte("points-forts", `Qu’avez-vous le plus apprécié${FINE}?`),
        texte("ameliorations", `Que pourrions-nous améliorer${FINE}?`),
      ],
    },
    {
      type: "SATISFACTION_FROID",
      titre: "Quelques mois après la formation",
      introduction: `Quelques mois ont passé depuis votre formation. Ces questions nous disent ce qu’elle a changé dans votre travail${FINE}: comptez deux minutes.`,
      note: "Mise en pratique, impact sur le travail et besoins complémentaires",
      questions: [
        echelle("mise-en-pratique", `Mettez-vous en pratique ce que vous avez appris pendant la formation${FINE}?`, {
          libelleMin: "Jamais",
          libelleMax: "Très souvent",
        }),
        echelle("impact", `Quel impact la formation a-t-elle eu sur votre travail${FINE}?`, { libelleMin: "Aucun impact", libelleMax: "Un impact très fort" }),
        echelle("objectifs-atteints", `Avec le recul, la formation a-t-elle répondu à vos objectifs${FINE}?`, {
          libelleMin: "Pas du tout",
          libelleMax: "Tout à fait",
        }),
        texte("exemple", "Donnez un exemple de ce que vous faites autrement grâce à la formation."),
        choix(
          "freins",
          `Qu’est-ce qui vous a freiné pour mettre en pratique${FINE}?`,
          ["Rien, j’ai pu tout appliquer", "Le manque de temps", "Les outils de mon entreprise", "Un besoin de compléments"],
          { multiple: true, obligatoire: false },
        ),
        texte("besoins-complementaires", `Avez-vous des besoins complémentaires (approfondissement, autre sujet, accompagnement)${FINE}?`),
      ],
    },
  ];
}

export function modeleDe(type: TypeModele) {
  return modelesQuestionnaires().find((m) => m.type === type) ?? null;
}
