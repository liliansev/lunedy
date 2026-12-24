import { FonctionRequise } from "@/components/fonction-requise";

// Mon parcours (Qualiopi) : introuvable quand Qualiopi est coupé dans les réglages (Fonctions).
export default function LayoutParcours({ children }: LayoutProps<"/parcours">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
