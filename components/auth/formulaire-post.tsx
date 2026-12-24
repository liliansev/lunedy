"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

// Formulaire HTML classique (POST vers une route, puis redirection 303) réduit à un bouton : pages publiques sans
// session, où une action serveur n'a pas d'utilisateur à vérifier. Au premier envoi, l'anneau de chargement remplace
// l'icône et tout nouvel envoi est ignoré (double toucher) ; un retour arrière depuis le cache du navigateur (bfcache)
// rend le bouton. `champs` : les valeurs cachées envoyées avec le formulaire.
export function FormulairePost({
  action,
  champs,
  variant = "default",
  children,
}: {
  action: string;
  champs: Record<string, string>;
  variant?: "default" | "outline";
  children: ReactNode;
}) {
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    const auRetour = (evenement: PageTransitionEvent) => {
      if (evenement.persisted) setEnvoi(false);
    };
    window.addEventListener("pageshow", auRetour);
    return () => window.removeEventListener("pageshow", auRetour);
  }, []);

  return (
    <form
      method="post"
      action={action}
      onSubmit={(evenement) => {
        if (envoi) evenement.preventDefault();
        else setEnvoi(true);
      }}
    >
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      <Button type="submit" size="lg" variant={variant} chargement={envoi} className="w-full">
        {children}
      </Button>
    </form>
  );
}
