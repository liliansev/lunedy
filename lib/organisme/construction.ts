// Construction pour plusieurs organismes (NEXT_PUBLIC_MULTI_ORGANISMES=1 au build, inscrit dans le code par Next) : le
// layout racine rend alors tout à la requête, puisque la marque et les réglages dépendent de l'hôte. Une image construite
// pour un seul organisme refuse de démarrer avec un registre (instrumentation.ts) : ses pages prérendues portent la
// marque de la construction.
export const multiConstruit = () => process.env.NEXT_PUBLIC_MULTI_ORGANISMES === "1";
