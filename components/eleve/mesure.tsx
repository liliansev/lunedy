import { Fragment } from "react";

// Un nombre, une durée ou une heure (« 16 », « 45 min », « 2:04 », « 71 % », « 1 h ») ; le mot qui suit reste du texte.
const COMPTE = /\d+(?:[:,.]\d+)*(?:[   ]?(?:min|h|s|%))?(?!\p{L})/gu;

// Une mesure en texte (« 9 leçons · 45 min de vidéo », « Texte · 1 min de lecture ») : seuls les nombres et les durées
// passent en chiffres tabulaires, sans retour à la ligne au milieu d'une mesure (Inter partout depuis le 2026-12-05 : la
// mono reste au code et aux raccourcis). La taille et la couleur viennent du parent.
export function Mesure({ texte }: { texte: string }) {
  const morceaux: { texte: string; compte: boolean }[] = [];
  let depuis = 0;
  for (const m of texte.matchAll(COMPTE)) {
    if (m.index > depuis) morceaux.push({ texte: texte.slice(depuis, m.index), compte: false });
    morceaux.push({ texte: m[0], compte: true });
    depuis = m.index + m[0].length;
  }
  if (depuis < texte.length) morceaux.push({ texte: texte.slice(depuis), compte: false });
  return morceaux.map((m, i) =>
    m.compte ? (
      <span key={i} className="font-medium tabular-nums">
        {m.texte}
      </span>
    ) : (
      <Fragment key={i}>{m.texte}</Fragment>
    ),
  );
}
