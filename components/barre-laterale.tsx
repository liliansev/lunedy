import { type ReactNode, Suspense } from "react";
import { VoirEnTantQue } from "@/components/apercu/voir-en-tant-que";
import { classesBarre } from "@/components/fond-barre";
import { GroupesLateraux, type GroupeLiens, type LienBarre, LiensPied, ListePied, type VarianteBarre } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { MenuCompte } from "@/components/menu-compte";
import { Skeleton } from "@/components/ui/skeleton";
import { utilisateurNavigation, utilisateurReel } from "@/lib/session";
import { cn } from "@/lib/utils";

export type ProprietesBarre = {
  variante: VarianteBarre;
  // Les liens affichés sans état actif pendant le chargement
  attente: GroupeLiens[];
  navigation: ReactNode;
  // Liens au-dessus du compte : l'autre espace, et l'aide chez l'élève (2026-12-10)
  pied?: (role: "ADMIN" | "ELEVE") => LienBarre | LienBarre[] | null;
  // Point d'entrée de la recherche (⌘K) sous le logo, sur ordinateur seulement : l'élève y a sa palette
  // (components/eleve/recherche-laterale.tsx), l'administration la sienne. Au téléphone, la recherche n'est pas dans le
  // tiroir (une navigation depuis la palette ne le refermerait pas) : onglet « Rechercher » de la barre d'onglets chez
  // l'élève (components/eleve/barre-onglets-client.tsx), bouton icône de la barre haute dans l'admin.
  recherche?: ReactNode;
};

// Barre latérale de 232 px (fond : components/fond-barre.ts), à partir de 880 px de large ; en dessous, le même contenu
// s'ouvre en tiroir : par l'onglet « Menu » de la barre d'onglets chez l'élève, par le bouton de la barre haute dans l'admin.
// La recherche (⌘K), quand l'espace en a une, sous le logo. Filet à droite côté élève seulement : dans l'admin, le
// contenu est un panneau en retrait posé sur le fond de la barre (app/(admin)/admin/layout.tsx), sans trait.
export function BarreLaterale(proprietes: ProprietesBarre) {
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh flex-col min-[880px]:flex",
        proprietes.variante === "eleve" && "border-r border-line",
        classesBarre(proprietes.variante),
      )}
    >
      <ContenuBarre {...proprietes} sousEntete={proprietes.recherche ? <div className="shrink-0 px-3 pb-3">{proprietes.recherche}</div> : null} />
    </aside>
  );
}

export function EnteteBarre({ variante }: { variante: VarianteBarre }) {
  return (
    <div data-entete-barre="" className="grid shrink-0 grid-cols-1 content-center justify-items-start gap-0.5 px-5 pt-4 pb-3">
      <Logo href={variante === "admin" ? "/admin" : "/"} deuxLignes className="text-lg/tight" />
      {variante === "admin" ? <p className="texte-meta pl-[38px] text-ink-3">Administration</p> : null}
    </div>
  );
}

// Logo, navigation et compte : le corps de la barre latérale comme du tiroir.
// `navigation` est rendu sous <Suspense> : il lit la session ou des compteurs, et la page s'affiche sans l'attendre.
export function ContenuBarre({ variante, attente, navigation, pied, sousEntete }: Omit<ProprietesBarre, "recherche"> & { sousEntete?: ReactNode }) {
  const communs = [pied?.("ELEVE") ?? []].flat();
  return (
    <>
      <EnteteBarre variante={variante} />
      {sousEntete}
      {/* Bas de la liste estompé : quand la navigation défile (admin au téléphone, petit écran), un surtitre posé au bord
          ne semble plus un groupe vide (« Qualiopi » sans ses liens, 2026-11-28). La marge du bas garde le dernier lien net. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 [mask-image:linear-gradient(to_bottom,#000_calc(100%-1.75rem),transparent)]">
        <Suspense fallback={<GroupesLateraux groupes={attente} variante={variante} />}>{navigation}</Suspense>
      </div>
      {/* Mêmes marges que la navigation : « Espace élève » et le compte s'alignent sur les liens. Sans filet au-dessus,
          comme dans l'admin (2026-12-10) : le compte en carte suffit à fermer la barre. */}
      <div className="grid gap-1 px-3 py-3">
        {/* En attendant la session : les liens que tout compte a (l'aide de l'élève), puis la place du compte */}
        <Suspense
          fallback={
            <>
              {communs.length > 0 ? <ListePied liens={communs} variante={variante} /> : null}
              <Skeleton className="h-[52px] rounded-lg" />
            </>
          }
        >
          <Pied variante={variante} pied={pied} />
        </Suspense>
      </div>
    </>
  );
}

// « Voir en tant que » (components/apercu/voir-en-tant-que.tsx) pour l'admin réellement connecté, aperçu en cours ou non
// (en aperçu, utilisateurNavigation() est le compte d'aperçu, un élève, « Mon compte » compris). Sur ordinateur seulement : sous 880 px, le bouton
// icône de la barre haute le remplace (une fenêtre ouverte depuis le tiroir s'empilerait sur lui).
async function Pied({ variante, pied }: Pick<ProprietesBarre, "variante" | "pied">) {
  const [utilisateur, reel] = await Promise.all([utilisateurNavigation(), utilisateurReel()]);
  if (!utilisateur) return null;
  const autres = [pied?.(utilisateur.role) ?? []].flat();
  return (
    <>
      {reel?.role === "ADMIN" ? <VoirEnTantQue apparence="lateral" className="max-[879px]:hidden" /> : null}
      {autres.length > 0 ? <LiensPied liens={autres} variante={variante} /> : null}
      <MenuCompte nom={utilisateur.nom} email={utilisateur.apercu ? "Aperçu" : utilisateur.email} variante={variante} />
    </>
  );
}

// Lien d'évitement (premier élément du clavier) : composant client, il vise le #contenu affiché (R-ELE-C).
export { AllerAuContenu } from "@/components/eleve/aller-au-contenu";
