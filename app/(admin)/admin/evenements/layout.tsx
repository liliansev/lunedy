import { GardeFonction } from "@/components/admin/garde-fonction";

// Lives coupés dans les réglages (Fonctions) : la page le dit et mène à l’interrupteur.
export default function LayoutLives({ children }: LayoutProps<"/admin/evenements">) {
  return <GardeFonction cle="lives">{children}</GardeFonction>;
}
