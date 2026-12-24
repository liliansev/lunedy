// « Chapitre 7 : Les APIs », « 🏗️ Module 1 - Fondations », « 3. Les webhooks » : le titre porte déjà son numéro. Le
// constructeur n'écrit alors pas « Module N » à côté. Même motif que numeroDuTitre (lib/formation.ts, côté serveur),
// plus un numéro nu en tête (« 3. », « 03 - »).
const NUMERO = /^[^\p{L}\p{N}]*(?:(?:module|chapitre|partie|semaine|étape)\s*\d{1,3}\b|\d{1,3}\s*[.)\-–:])/iu;

export function titreNumerote(titre: string) {
  return NUMERO.test(titre);
}

// Numéro de chaque module du programme, tel que l'élève le lit (numeroDuModule de lib/formation.ts, côté serveur) : celui
// que porte son titre (« Module 3 - … »), sinon celui du module précédent plus un ; un bonus ne fait pas avancer la
// suite. Avant le 2026-12-16 le constructeur comptait les rangs : « Module 12 · Code JavaScript » devant
// « Module 11 - … », et « leçon 2 du module 3 » pour une leçon de « Module 1 - Fondations ».
const NUMERO_TITRE = /^[^\p{L}\p{N}]*(?:module|chapitre|partie|semaine|étape)\s*(\d{1,3})\b/iu;
export function numerosDesModules(modules: readonly { titre: string; optionnel?: boolean }[]) {
  let precedent = 0;
  return modules.map((m, i) => {
    const duTitre = m.titre.match(NUMERO_TITRE);
    const numero = duTitre ? Number(duTitre[1]) : i === 0 ? 1 : precedent + 1;
    if (!m.optionnel) precedent = numero;
    return numero;
  });
}

// « module 3 », ou « bonus » pour un module facultatif, qui n'a pas de numéro : « Ouverture du module 3 », « Actions du
// bonus ».
export function designationModule(numero: number, optionnel?: boolean) {
  return optionnel ? "bonus" : `module ${numero}`;
}

// Nom d'un module dans une liste (fenêtres, plan) : son titre s'il se numérote, sinon « Module N · Titre » ; « Bonus ·
// Titre » pour un module facultatif, comme chez l'élève (libelleModule, lib/lecon-noms.ts).
export function nomModule(titre: string, numero: number, optionnel?: boolean) {
  if (optionnel) return `Bonus · ${titre}`;
  return titreNumerote(titre) ? titre : `Module ${numero} · ${titre}`;
}
