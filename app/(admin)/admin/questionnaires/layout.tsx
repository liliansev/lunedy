import { GardeFonction } from "@/components/admin/garde-fonction";

// Qualiopi coupé dans les réglages (Fonctions) : la page le dit et mène à l’interrupteur.
export default function LayoutQualiopi({ children }: LayoutProps<"/admin/questionnaires">) {
  return <GardeFonction cle="qualiopi">{children}</GardeFonction>;
}
