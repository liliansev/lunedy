import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { type OngletPage, RangeeOnglets } from "@/components/onglets-pages";

// Tu pourrais ranger dans des sous tabs (à gauche) ou dans des tabs (en haut) après avoir cliqué sur un menu ? », et «
// Mes attestations, déplace-le plutôt dans Mon compte ») : une page par sujet, chacune à son adresse, sous la même
// rangée d'onglets que les sections de l'administration (components/onglets-pages.tsx). Onglets en haut plutôt qu'à
// gauche : la barre latérale tient déjà la gauche, et la rangée défile seule au téléphone. Colonne de réglages
// (page-formulaire), calée sur le bord gauche des autres pages (main en page-fiche). Le titre et les onglets ne lisent
// rien : ils s'affichent tout de suite, chaque onglet a son squelette (loading.tsx). Les anciennes ancres («
// /compte#factures », lien de désabonnement « #preferences » des e-mails déjà partis) mènent à leur onglet
// (components/eleve/compte/anciennes-ancres.tsx, sur l'onglet Profil). « Accès » et « Attestations » suivent l'aperçu
// de « Voir en tant que », les autres restent le compte de l'admin (lib/apercu.ts, cheminHorsApercu).
const ONGLETS: OngletPage[] = [
  { href: "/compte", libelle: "Profil" },
  { href: "/compte/acces", libelle: "Accès" },
  { href: "/compte/attestations", libelle: "Attestations" },
  { href: "/compte/factures", libelle: "Factures" },
  { href: "/compte/preferences", libelle: "Préférences" },
  { href: "/compte/donnees", libelle: "Données" },
];

export default function LayoutCompte({ children }: LayoutProps<"/compte">) {
  return (
    <main className="mx-auto grid w-full max-w-page-fiche grid-cols-1 content-start px-page py-page">
      {/* grid-cols-1 (minmax(0, 1fr)) à chaque niveau : sans lui, la rangée d'onglets élargirait la colonne au téléphone au
          lieu de défiler */}
      <div className="grid w-full max-w-page-formulaire grid-cols-1 content-start gap-carte">
        <div className="grid grid-cols-1 gap-3">
          <EntetePageEleve titre="Mon compte" />
          <nav aria-label="Rubriques de Mon compte" className="border-b border-line">
            <RangeeOnglets onglets={ONGLETS} />
          </nav>
        </div>
        {children}
      </div>
    </main>
  );
}
