import { FonctionRequise } from "@/components/fonction-requise";

// Signature d’une convention ou d’un contrat par lien (Qualiopi) : introuvable quand Qualiopi est coupé dans les réglages.
export default function LayoutConvention({ children }: LayoutProps<"/convention">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
