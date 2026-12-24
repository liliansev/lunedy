import * as React from "react";

// Bêta UI SDK : un élément créé dans un composant serveur (un <Link> passé à `render`) arrive en nœud paresseux
// (react.lazy), que `render` ne sait pas cloner (« Element type is invalid »). Children.toArray le résout, comme React
// au rendu. Même type en entrée et en sortie : la prop reste celle de UI SDK.
export function renduClonable<R>(rendu: R): R {
  const noeud: unknown = rendu;
  if (noeud && typeof noeud === "object" && !React.isValidElement(noeud)) {
    const [resolu] = React.Children.toArray(noeud as React.ReactNode);
    if (React.isValidElement(resolu)) return resolu as R;
  }
  return rendu;
}
