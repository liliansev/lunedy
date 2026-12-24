import { Bulle, Enveloppe, Site } from "@/components/icones";
import { genreLien } from "@/lib/validations/reglages";

// Icône d'un lien réglé dans /admin/reglages, déduite de son adresse (jamais de logo de marque) : bulle pour une
// discussion (WhatsApp, Discord), enveloppe pour un e-mail, globe pour un site. Barre latérale, tiroir, page d'aide. Dans
// la barre, une flèche ↗ au bout de la ligne dit qu'il s'ouvre dans un nouvel onglet (components/liens-navigation.tsx) ;
// avant le 2026-12-10, l'icône d'un site était déjà une flèche sortante, et la ligne se lisait comme un lien perdu.
export function IconeLien({ url, className }: { url: string; className?: string }) {
  const genre = genreLien(url);
  const Icone = genre === "discussion" ? Bulle : genre === "email" ? Enveloppe : Site;
  return <Icone className={className} />;
}

// Un lien e-mail ouvre la messagerie ; les autres, un nouvel onglet.
export const ouvreUnOnglet = (url: string) => genreLien(url) !== "email";
