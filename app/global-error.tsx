"use client";

import { useSyncExternalStore } from "react";
import { ErreurPage } from "@/components/erreur-page";
import { useMarque } from "@/components/marque";
import { classesPolices } from "@/lib/polices";
import { cn } from "@/lib/utils";
import "./globals.css";

// Thème choisi par l'élève (next-themes le range dans localStorage, clé « theme »), sinon celui du système. Le
// fournisseur de thème n'est pas repris ici : son script ne s'exécute pas quand cette page se rend dans le navigateur.
function lireSombre() {
  let choix: string | null = null;
  try {
    choix = localStorage.getItem("theme");
  } catch {
    // Stockage fermé (navigation privée stricte) : thème du système
  }
  return choix === "dark" || (choix !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
}

function suivreSysteme(rappel: () => void) {
  const requete = matchMedia("(prefers-color-scheme: dark)");
  requete.addEventListener("change", rappel);
  return () => requete.removeEventListener("change", rappel);
}

// Erreur du layout racine (E-73) : ce fichier remplace tout le document, sans layout, styles ni thème. Même carte que
// les autres pages d'erreur, en français, avec le logo et le pied ; polices et thème sont reposés ici.
export default function ErreurGlobale({ error, retry }: { error: unknown; retry: () => void }) {
  const sombre = useSyncExternalStore(suivreSysteme, lireSombre, () => false);
  // Hors du layout racine : la marque figée à la construction (components/marque.tsx)
  const { nomCourt } = useMarque();
  return (
    <html lang="fr" suppressHydrationWarning className={cn(classesPolices, sombre && "dark")} style={{ colorScheme: sombre ? "dark" : "light" }}>
      <body className="min-h-dvh">
        <title>{`Page indisponible · ${nomCourt}`}</title>
        <ErreurPage error={error} retry={retry} pleinePage />
      </body>
    </html>
  );
}
