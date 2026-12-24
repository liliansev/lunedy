import { Inter, JetBrains_Mono } from "next/font/google";

// Polices de l'application : Inter pour tout le texte, JetBrains Mono pour ce qui se compte. Chargées une seule fois :
// le layout racine et la page d'erreur globale, qui remplace tout le document, posent les mêmes variables sur <html>.
const inter = Inter({
  variable: "--font-texte",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const classesPolices = `${inter.variable} ${jetbrains.variable}`;
