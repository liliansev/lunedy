// Texte de la page d'aide tant que l'administration n'en a pas écrit (Reglages.aideMd vide). En Markdown, rendu comme
// une leçon (components/lecon/contenu-markdown.tsx, qui pose les espaces fines). Repris par « Partir du texte par
// défaut » dans /admin/reglages (texte complet). Aucun délai de réponse promis : rien ne le garantit. Le contact n'y est
// pas : la carte « Nous écrire », à côté du texte, le donne (une seule fois sur la page). `contact` reste pour les
// appelants. `espace` (page d'aide d'un élève, 2026-11-13) : faux pour un élève qui n'a aucun espace de participant, la
// section qui en parle ne s'affiche pas. `lives` (2026-12-16) : faux quand les lives sont coupés dans Réglages, Fonctions ;
// le texte n'envoie plus vers une entrée « Lives » que l'élève n'a pas.
export function aideParDefaut(_contact?: string, { espace = true, lives = true }: { espace?: boolean; lives?: boolean } = {}) {
  const questions = `## Où poser une question ?

Sous la leçon concernée, dans l’onglet **Questions**. Votre question reste à côté de la vidéo, et les élèves qui bloquent au même endroit trouvent la réponse. Joignez une capture d’écran de votre scénario ou de votre workflow : nous comprenons tout de suite où vous en êtes.
`;
  const texte = lives
    ? `${questions}
## Les lives

Les lives ont lieu en visio. Vous les trouvez dans **Lives** : la date, l’heure, et le lien de la visio un quart d’heure avant le début. « Me rappeler » vous envoie un e-mail une heure avant. Après le live, la rediffusion est indiquée sur sa fiche.
`
    : questions;
  if (!espace) return texte;
  return lives
    ? `${texte}
## Votre espace de participant

Si votre offre comprend des lives ou un bootcamp, elle a son espace, listé dans la barre de navigation : ses lives et votre présence, ses formations, vos livrables et leur correction, et votre sujet de projet quand il y en a un.
`
    : `${texte}
## Votre espace de participant

Si votre offre comprend un bootcamp, elle a son espace, listé dans la barre de navigation : ses formations, vos livrables et leur correction, et votre sujet de projet quand il y en a un.
`;
}
