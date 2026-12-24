import { FonctionRequise } from "@/components/fonction-requise";

// Programmes publics (Qualiopi) : introuvables quand Qualiopi est coupé dans les réglages (Fonctions).
export default function LayoutProgramme({ children }: LayoutProps<"/programme">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
