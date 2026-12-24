import { Figtree, Gabarito, JetBrains_Mono } from "next/font/google";

// Polices de l'application : Gabarito pour les titres, Figtree pour le texte, JetBrains Mono pour le code. Chargées une
// seule fois : le layout racine et la page d'erreur globale, qui remplace tout le document, posent les mêmes variables
// sur <html>.
const gabarito = Gabarito({
  variable: "--font-titre",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
const figtree = Figtree({
  variable: "--font-texte",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const classesPolices = `${gabarito.variable} ${figtree.variable} ${jetbrains.variable}`;
