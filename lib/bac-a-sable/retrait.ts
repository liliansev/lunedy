// Fonction « Bacs à sable » coupée (Réglages, Fonctions) : les blocs ```bac-a-sable restent dans le texte de la leçon
// et dans l'éditeur, mais ni l'élève, ni la recherche, ni l'assistant ne les lisent.
const BLOC = /^[ \t]*(`{3,}|~{3,})bac-a-sable[^\n]*\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm;

export const sansBacsASable = (md: string) => md.replace(BLOC, "");
