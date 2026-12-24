import { FonctionRequise } from "@/components/fonction-requise";

// Réclamation (indicateur 31 de Qualiopi) : introuvable quand Qualiopi est coupé dans les réglages (Fonctions).
export default function LayoutReclamation({ children }: LayoutProps<"/reclamation">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
