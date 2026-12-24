// Le lecteur de la page qui contient l'élément : Next garde les pages quittées dans le DOM, masquées (Activity),
// donc chercher dans tout le document pourrait trouver la vidéo d'une autre leçon.
export const lecteurDeLaPage = (depuis: HTMLElement | null) => depuis?.closest("main")?.querySelector<HTMLVideoElement>("video[data-lecteur]") ?? null;
