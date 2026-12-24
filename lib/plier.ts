// Texte sans accent ni casse, pour comparer une recherche à un titre ou à un nom
export const plier = (texte: string) =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[’‘ʼ]/g, "'").replace(/\s+/g, " ");
