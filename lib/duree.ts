// Durées. Partagé entre serveur et navigateur. Le texte rendu se pose en chiffres tabulaires par l'appelant
// (classe donnee) : ce qui se compte est en Inter à chiffres alignés depuis le 2026-12-05, la mono reste au code.

const INSECABLE = " ";

// Durée d'une vidéo en mm:ss, ou h:mm:ss au-delà d'une heure (lecteur, timecodes).
export function formaterDuree(secondes: number | null) {
  if (!secondes) return null;
  const h = Math.floor(secondes / 3600);
  const m = Math.floor((secondes % 3600) / 60);
  const s = secondes % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

// Durée lue dans une phrase ou une méta : « 58 min », « 1 h 05 », « 2 h », jamais ambiguë comme « 0:40 ».
// Arrondie à la minute supérieure (une vidéo de 40 s fait « 1 min »). Espaces insécables entre nombre et unité.
export function formaterMinutes(secondes: number | null) {
  if (!secondes || secondes <= 0) return null;
  const minutes = Math.ceil(secondes / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}${INSECABLE}min`;
  return m ? `${h}${INSECABLE}h${INSECABLE}${String(m).padStart(2, "0")}` : `${h}${INSECABLE}h`;
}

// Temps de lecture estimé d'un texte (Markdown compris) à 200 mots par minute, une minute au moins.
export function estimerLecture(texte: string) {
  const mots = texte
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`~\-[\]()!|]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(mots / 200)) * 60;
}

// Temps estimé d'un quiz : une minute par question.
export function estimerQuiz(questions: number) {
  return Math.max(1, questions) * 60;
}
