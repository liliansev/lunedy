"use client";

import dynamic from "next/dynamic";

// Formulaire du profil sur l'accueil : rendu par le serveur avec la page, mais son code (React Hook Form, Zod) n'est envoyé
// qu'aux élèves à qui la carte de bienvenue se montre. L'accueil le chargeait pour tous, à chaque première visite. Le
// découpage doit partir d'un composant client : demandé par une page serveur, il ne sépare rien.
export const FormulaireProfilDiffere = dynamic(() => import("@/components/eleve/compte/formulaire-profil").then((m) => m.FormulaireProfil));
