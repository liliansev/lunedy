import { FonctionRequise } from "@/components/fonction-requise";

// Indicateurs publics (Qualiopi) : introuvables quand Qualiopi est coupé dans les réglages (Fonctions).
export default function LayoutIndicateurs({ children }: LayoutProps<"/indicateurs">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
