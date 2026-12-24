import { FonctionRequise } from "@/components/fonction-requise";

// Signature d'un créneau par lien ou QR code (Qualiopi) : introuvable quand Qualiopi est coupé dans les réglages.
export default function LayoutEmargement({ children }: LayoutProps<"/emargement">) {
  return <FonctionRequise cle="qualiopi">{children}</FonctionRequise>;
}
