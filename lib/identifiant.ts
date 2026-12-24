// Identifiant court créé dans le navigateur (étape de check-list, ligne d'un éditeur) : 12 caractères hexadécimaux.
export const identifiantCourt = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);
