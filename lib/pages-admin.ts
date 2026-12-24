import type { Fonctions } from "@/lib/fonctions-base";
import { plier } from "@/lib/plier";
import { SECTIONS_ADMIN, type SectionAdmin } from "@/lib/sections-admin";

// Pages de l'administration, pour la recherche (⌘K) : chaque onglet des sections (lib/sections-admin.ts) et les pages
// qui n'en ont pas. `mots` : ce que l'on tape quand on ne connaît pas le nom de la page. COURANTES : proposées d'emblée,
// champ vide. Partagé avec le navigateur : la palette filtre sans attendre le serveur.
export type PageAdmin = { href: string; titre: string; section: string | null; cherche: string };

type Declaration = { href: string; titre: string; mots?: string; section?: string; fonction?: keyof Fonctions };

const SEULES: Declaration[] = [
  { href: "/admin", titre: "Accueil", mots: "tableau de bord" },
  { href: "/admin/formations", titre: "Formations", mots: "cours modules leçons catalogue" },
  { href: "/admin/evenements", titre: "Lives", mots: "événements visio réunion agenda", fonction: "lives" },
  { href: "/admin/offres", titre: "Offres", mots: "vente prix paiement" },
  { href: "/admin/automatisations", titre: "Automatisations", mots: "workflow e-mail relance" },
  { href: "/admin/statistiques", titre: "Statistiques", mots: "activité décrochage chiffres" },
  { href: "/admin/qualiopi/bpf", titre: "Bilan pédagogique et financier", section: "Qualiopi", mots: "bpf cerfa", fonction: "qualiopi" },
];

const MOTS: Record<string, string> = {
  "/admin/eleves": "stagiaires apprenants inscrits membres",
  "/admin/groupes": "droits",
  "/admin/tags": "étiquettes",
  "/admin/commentaires": "commentaires messages",
  "/admin/ateliers": "ateliers corrections devoirs",
  "/admin/qualiopi": "référentiel indicateurs audit certification",
  "/admin/sessions": "émargement signature convention jury dates",
  "/admin/questionnaires": "satisfaction évaluation enquête",
  "/admin/grilles": "jury barème compétences",
  "/admin/amelioration": "actions correctives",
  "/admin/reglages": "liens contact paiements",
  "/admin/reglages/organisme": "siret adresse règlement intérieur livret",
  "/admin/reglages/facturation": "factures qonto",
  "/admin/equipe": "formateurs jurés administrateurs",
};

const COURANTES = ["/admin/sessions", "/admin/eleves", "/admin/formations", "/admin/qualiopi", "/admin/equipe", "/admin/reglages"];

export function pagesAdmin(fonctions: Fonctions): PageAdmin[] {
  const sections = Object.entries(SECTIONS_ADMIN) as [string, SectionAdmin][];
  const declarations: Declaration[] = [
    ...SEULES,
    ...sections.flatMap(([cle, s]) =>
      s.onglets.map((o): Declaration => ({
        href: o.href,
        titre: o.libelle,
        section: s.libelle,
        mots: MOTS[o.href],
        fonction: cle === "qualiopi" ? "qualiopi" : undefined,
      })),
    ),
  ];
  return declarations
    .filter((d) => !d.fonction || fonctions[d.fonction])
    .map((d) => ({
      href: d.href,
      titre: d.titre,
      section: d.section ?? null,
      cherche: plier(`${d.titre} ${d.section ?? ""} ${d.mots ?? ""}`),
    }));
}

export const pagesCourantes = (pages: PageAdmin[]) => COURANTES.flatMap((href) => pages.find((p) => p.href === href) ?? []);

const AU_PLUS = 4;
export function chercherPages(pages: PageAdmin[], requete: string): PageAdmin[] {
  const q = plier(requete.trim());
  const mots = q.split(" ").filter(Boolean);
  if (!mots.length) return [];
  // Le début d'un mot suffit (« réclam ») ; une page dont le titre commence par la requête passe devant
  return pages
    .filter((p) => mots.every((m) => ` ${p.cherche}`.includes(` ${m}`)))
    .sort((a, b) => Number(b.cherche.startsWith(q)) - Number(a.cherche.startsWith(q)))
    .slice(0, AU_PLUS);
}
