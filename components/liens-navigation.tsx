"use client";

import { toast } from "@ui-sdk/react/toast";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { Spinner } from "@/components/ui/spinner";
import { echecAction } from "@/lib/action-echouee";
import { type Matiere, styleMatiere } from "@/lib/matiere";
import { raccourciDuLien } from "@/lib/raccourcis-navigation";
import { pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Ce que le serveur sait du prochain live de l'élève au rendu (lib/liens.ts, liveDuMenu) : le live en cours ou à venir
// dans les 24 h qu'il voit (ou aucun), et l'heure de cette lecture. La pastille « en direct » de Lives en part, puis se
// tient à jour seule (voir « Pastille en direct » plus bas) : le layout n'est pas re-rendu d'une page à l'autre.
export type LiveLien = { live: { debut: Date; fin: Date } | null; lu: Date };

// `exact` : seulement cette adresse ; `aussi` : autres sections qui rendent le lien actif.
// `compteur` : travail en attente (admin) ; `compteurEtiquette` dit ce qu'il compte aux lecteurs d'écran (« à traiter »
// par défaut). `progression` : avancée d'une formation de l'élève, en pourcentage (0 à 100).
// `externe` : lien réglé dans /admin/reglages (jamais actif), `nouvelOnglet` pour une page (pas pour un e-mail).
// `cle` : identifiant de la ligne quand deux liens peuvent avoir la même adresse. `live` : le lien porte la pastille
// « en direct » (Lives de l'élève), avec la lecture du serveur, ou null si elle a échoué (relue dès l'affichage).
// `action` : action serveur lancée au clic avant d'aller à l'adresse (elle reçoit la page quittée), puis chargement
// complet de l'adresse qu'elle rend (`donnees.adresse`), sinon de `href` (« Espace élève » de l'administration :
// components/apercu/actions.ts, ouvrirEspaceEleve).
export type LienBarre = {
  href: string;
  libelle: string;
  exact?: boolean;
  aussi?: string[];
  icone?: ReactNode;
  // Teinte de la rubrique : l'icône se pose à l'encre sur un carré de cette couleur
  matiere?: Matiere;
  compteur?: number;
  compteurEtiquette?: string;
  progression?: number;
  cle?: string;
  externe?: boolean;
  nouvelOnglet?: boolean;
  live?: LiveLien | null;
  action?: (depuis: string) => Promise<{ ok: true; donnees?: { adresse?: string } } | { ok: false; erreur: string }>;
};
// `indisponible` : la lecture du groupe a échoué ; une ligne discrète le dit à la place des liens.
export type GroupeLiens = { titre?: string; liens: LienBarre[]; indisponible?: string };
export type VarianteBarre = "eleve" | "admin";

// La page courante se déduit de l'adresse (exacte, ou par préfixe pour une section). Un lien qui porte une requête
// (par exemple /admin/reglages?section=…) n'est actif que si l'adresse a cette requête ; il prend alors la place du
// lien de la même page sans requête (« Réglages »), pour qu'une seule entrée soit allumée
// (2026-11-13 : les deux l'étaient). L'ancre (#…) ne sert qu'au défilement : le navigateur ne la signale pas à Next.
function useEstActif(groupes: GroupeLiens[]) {
  const chemin = usePathname();
  const requete = useSearchParams();
  const dans = (prefixe: string) => chemin === prefixe || chemin.startsWith(`${prefixe}/`);
  const parties = (href: string) => {
    const [avant] = href.split("#");
    const [page, recherche = ""] = avant.split("?");
    return { page, recherche: new URLSearchParams(recherche) };
  };
  const requeteVaut = (attendue: URLSearchParams) => attendue.size > 0 && [...attendue].every(([cle, valeur]) => requete.get(cle) === valeur);
  const actifSansRequete = (lien: LienBarre) => {
    const { page } = parties(lien.href);
    return (lien.exact ? chemin === page : dans(page)) || (lien.aussi ?? []).some(dans);
  };
  // Liens à requête de la page affichée dont la requête est dans l'adresse
  const prioritaires = groupes
    .flatMap((groupe) => groupe.liens)
    .filter(
      (lien) => !lien.externe && parties(lien.href).recherche.size > 0 && chemin === parties(lien.href).page && requeteVaut(parties(lien.href).recherche),
    );
  return (lien: LienBarre) => {
    if (lien.externe) return false;
    const { page, recherche } = parties(lien.href);
    if (recherche.size > 0) return prioritaires.includes(lien);
    return actifSansRequete(lien) && !(prioritaires.length > 0 && chemin === page);
  };
}

// Compteur de travail en attente (questions sans réponse, dépôts à corriger) : pastille jaune de 20 px, texte noir,
// mono 11,5 px 600.
export function Compteur({ valeur, etiquette = "à traiter" }: { valeur?: number; etiquette?: string }) {
  if (!valeur) return null;
  return (
    <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-jaune px-1.5 text-[0.71875rem] leading-none font-semibold text-on-jaune tabular-nums">
      <span aria-hidden="true">{valeur}</span>
      <span className="sr-only">{`${valeur} ${etiquette}`}</span>
    </span>
  );
}

// ——— Pastille « en direct »
//
// Un live en cours, ou qui commence dans moins de 15 minutes (son lien de visio est alors ouvert). Le layout de l'élève
// n'est pas re-rendu à la navigation : ce que le serveur a lu au chargement vieillit (live annulé ou déplacé, second
// live le même soir, live créé depuis). Une petite mémoire commune à la page tient le prochain live à jour :
// - l'état (rien, bientôt, en direct) est recalculé au montage, puis à chaque changement prévu (ouverture, début, fin) ;
// - le prochain live est relu (GET /api/evenements/prochain) toutes les 5 minutes, à la fin du live connu, et juste
//   avant l'ouverture de sa fenêtre (un live annulé ne s'allume pas) ;
// - une seule relecture pour toutes les pastilles de l'onglet (barre latérale, tiroir), et aucune quand l'onglet est
//   caché : elle reprend à son retour si l'échéance est passée.

const AVANT_MS = 15 * 60_000;
const RELECTURE_MS = 5 * 60_000;
// Relecture juste avant l'ouverture de la fenêtre, et juste après la fin du live
const MARGE_OUVERTURE_MS = 30_000;
const MARGE_FIN_MS = 1_000;

type Live = { debut: number; fin: number } | null;
type EtatLive = "direct" | "bientot" | null;

function etatLive(live: Live, maintenant: number): EtatLive {
  if (!live || maintenant > live.fin || maintenant < live.debut - AVANT_MS) return null;
  return maintenant >= live.debut ? "direct" : "bientot";
}

// Réponse de /api/evenements/prochain (dates en ISO), lue sans Zod : ce fichier est sur toutes les pages, et Zod y pèserait
// 35 Ko pour trois dates. Une date absente ou illisible lève une erreur, comme une réponse en échec.
function instant(valeur: unknown) {
  const ms = typeof valeur === "string" ? Date.parse(valeur) : Number.NaN;
  if (Number.isNaN(ms)) throw new Error("date illisible");
  return ms;
}

function lireProchainLive(reponse: unknown): { live: Live; lu: number } {
  const { live, lu } = reponse as { live: { debut: unknown; fin: unknown } | null; lu: unknown };
  return { live: live === null ? null : { debut: instant(live.debut), fin: instant(live.fin) }, lu: instant(lu) };
}

const suivi = {
  live: null as Live,
  // Heure (serveur) de la lecture gardée : une lecture plus ancienne (rendu d'une autre pastille) ne la remplace pas.
  lu: Number.NEGATIVE_INFINITY,
  // Heure (navigateur) de la prochaine relecture : 0, tout de suite (aucune lecture du serveur reçue).
  prochaineLecture: 0,
  enLecture: false,
  abonnes: new Set<() => void>(),
  minuteurEtat: undefined as ReturnType<typeof setTimeout> | undefined,
  minuteurLecture: undefined as ReturnType<typeof setTimeout> | undefined,
};

// setTimeout ne tient pas plus de 24,8 jours
const delai = (ms: number) => Math.min(Math.max(ms, 0), 2_147_483_647);

function prevenir() {
  for (const abonne of suivi.abonnes) abonne();
}

function planifier() {
  clearTimeout(suivi.minuteurEtat);
  clearTimeout(suivi.minuteurLecture);
  if (!suivi.abonnes.size) return;
  const maintenant = Date.now();
  const { live } = suivi;
  const changement = live ? [live.debut - AVANT_MS, live.debut, live.fin + 1].find((t) => t > maintenant) : undefined;
  if (changement !== undefined) {
    suivi.minuteurEtat = setTimeout(
      () => {
        prevenir();
        planifier();
      },
      delai(changement - maintenant),
    );
  }
  if (document.visibilityState !== "visible") return;
  const echeances = [suivi.prochaineLecture];
  if (live) echeances.push(...[live.debut - AVANT_MS - MARGE_OUVERTURE_MS, live.fin + MARGE_FIN_MS].filter((t) => t > maintenant));
  suivi.minuteurLecture = setTimeout(() => void relire(), delai(Math.min(...echeances) - maintenant));
}

// Garde la lecture si elle est plus récente que celle gardée.
function retenir(live: Live, lu: number) {
  if (lu <= suivi.lu) return false;
  suivi.live = live;
  suivi.lu = lu;
  return true;
}

async function relire() {
  if (suivi.enLecture) return;
  suivi.enLecture = true;
  try {
    const reponse = await fetch("/api/evenements/prochain", { cache: "no-store", headers: { accept: "application/json" } });
    if (!reponse.ok) throw new Error(`réponse ${reponse.status}`);
    const { live, lu } = lireProchainLive(await reponse.json());
    retenir(live, lu);
  } catch (erreur) {
    // Un confort : la pastille garde le dernier live connu, et la relecture suivante réessaie.
    console.warn("[navigation] prochain live non relu", erreur);
  } finally {
    suivi.enLecture = false;
    suivi.prochaineLecture = Date.now() + RELECTURE_MS;
  }
  prevenir();
  planifier();
}

function surVisibilite() {
  prevenir();
  planifier();
}

function abonner(abonne: () => void) {
  suivi.abonnes.add(abonne);
  if (suivi.abonnes.size === 1) {
    document.addEventListener("visibilitychange", surVisibilite);
    planifier();
  }
  return () => {
    suivi.abonnes.delete(abonne);
    if (suivi.abonnes.size) return;
    document.removeEventListener("visibilitychange", surVisibilite);
    clearTimeout(suivi.minuteurEtat);
    clearTimeout(suivi.minuteurLecture);
  };
}

// Le point corail à onde ; le texte, pour les lecteurs d'écran seulement. `donnee` : la lecture du serveur au rendu
// (null : en échec). Au rendu serveur et à l'hydratation, l'état se calcule à l'heure de cette lecture (même résultat
// des deux côtés) ; ensuite, à l'heure du navigateur, d'après la lecture la plus récente (celle du rendu ou une
// relecture).
export function PastilleLive({ donnee }: { donnee: LiveLien | null }) {
  const debut = donnee?.live?.debut.getTime() ?? null;
  const fin = donnee?.live?.fin.getTime() ?? null;
  const lu = donnee?.lu.getTime() ?? Number.NEGATIVE_INFINITY;
  const live: Live = debut !== null && fin !== null ? { debut, fin } : null;

  // Avant l'abonnement (ordre des effets) : la relecture se planifie à partir de cette lecture.
  useEffect(() => {
    if (!retenir(debut !== null && fin !== null ? { debut, fin } : null, lu)) return;
    suivi.prochaineLecture = Date.now() + RELECTURE_MS;
    prevenir();
    planifier();
  }, [debut, fin, lu]);

  const etat = useSyncExternalStore(
    abonner,
    () => etatLive(suivi.lu >= lu ? suivi.live : live, Date.now()),
    () => etatLive(live, lu),
  );
  if (!etat) return null;
  return (
    <>
      <span className="point-onde" aria-hidden="true" />
      <span className="sr-only">{etat === "direct" ? ", un live est en cours" : ", un live commence dans quelques minutes"}</span>
    </>
  );
}

// Liens de la barre latérale : 30 px, 13 px 500, icône de 16 px, groupes resserrés, dans les deux espaces depuis le
// 2026-12-10 ; avant, l'élève avait 40 px, 15 px et 18 px. 44 px au doigt (tiroir). Compteur en pastille, avancée en
// mono.
export function NavigationLaterale({ groupes, variante }: { groupes: GroupeLiens[]; variante: VarianteBarre }) {
  return <GroupesLateraux groupes={groupes} variante={variante} estActif={useEstActif(groupes)} />;
}

// Liens du pied de la barre, au-dessus du compte : l'autre espace, et l'aide chez l'élève (2026-12-10), allumée sur sa page.
export function LiensPied({ liens, variante }: { liens: LienBarre[]; variante: VarianteBarre }) {
  return <ListePied liens={liens} variante={variante} estActif={useEstActif([{ liens }])} />;
}

// Les mêmes liens sans lecture de l'adresse : l'attente de la session (`fallback` de la barre) est hors de tout <Suspense>,
// où `useSearchParams` bloque la construction (« /parcours », 2026-12-10). Même rôle que `GroupesLateraux` sans `estActif`.
export function ListePied({
  liens,
  variante,
  estActif = () => false,
}: {
  liens: LienBarre[];
  variante: VarianteBarre;
  estActif?: (lien: LienBarre) => boolean;
}) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
      {liens.map((lien) => (
        <li key={lien.cle ?? lien.href}>
          <LienLateral lien={lien} actif={estActif(lien)} variante={variante} />
        </li>
      ))}
    </ul>
  );
}

export function GroupesLateraux({
  groupes,
  variante,
  estActif = () => false,
}: {
  groupes: GroupeLiens[];
  variante: VarianteBarre;
  estActif?: (lien: LienBarre) => boolean;
}) {
  return (
    <nav aria-label="Navigation principale" className="grid grid-cols-[minmax(0,1fr)] content-start gap-3">
      {groupes.map((groupe, i) =>
        groupe.liens.length || groupe.indisponible ? (
          <div key={groupe.titre ?? i} className="grid grid-cols-[minmax(0,1fr)]">
            {/* Surtitre aligné sur l'icône des liens (8 px de marge) */}
            {groupe.titre ? <p className="surtitre px-2 pt-1.5 pb-1 pointer-coarse:pt-2">{groupe.titre}</p> : null}
            {groupe.liens.length ? (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-px">
                {groupe.liens.map((lien) => (
                  <li key={lien.cle ?? lien.href}>
                    <LienLateral lien={lien} actif={estActif(lien)} variante={variante} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="texte-meta px-2 text-ink-3">{groupe.indisponible}</p>
            )}
          </div>
        ) : null,
      )}
    </nav>
  );
}

// Lien vers une section d'une page (adresse à ancre, par exemple /admin/reglages/organisme#reglages-qualiopi-textes).
// Next ne défile vers l'ancre qu'au moment de la navigation, souvent avant que la section, lue sous <Suspense>,
// n'existe : on attend qu'elle soit là et que sa place ne bouge plus (dix images de suite, les sections du dessus
// arrivent aussi), puis on y va. Plusieurs pages peuvent coexister dans le DOM (Activity) : seule l'ancre affichée compte. 4 s au plus.
function defilerVersAncre(href: string) {
  const id = href.split("#")[1];
  if (!id) return;
  const debut = performance.now();
  let precedent = Number.NaN;
  let stables = 0;
  const tour = () => {
    const cible = [...document.querySelectorAll<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(id))}"]`)].find(
      (el) => el.checkVisibility?.() ?? el.offsetParent !== null,
    );
    if (cible) {
      const haut = cible.getBoundingClientRect().top + window.scrollY;
      stables = haut === precedent ? stables + 1 : 0;
      precedent = haut;
      if (stables >= 10 || performance.now() - debut > 4000) {
        cible.scrollIntoView({ block: "start" });
        return;
      }
    }
    if (performance.now() - debut <= 4000) requestAnimationFrame(tour);
  };
  requestAnimationFrame(tour);
}

// Au-delà de cette longueur, un libellé de l'élève (formation, espace, lien réglé) peut dépasser ses deux lignes : il
// garde alors une infobulle. Les libellés de l'administration, courts et fixes, n'en ont pas (redite du texte visible).
const LIBELLE_LONG = 30;

export function LienLateral({ lien, actif = false, variante }: { lien: LienBarre; actif?: boolean; variante: VarianteBarre }) {
  const terminee = lien.progression !== undefined && lien.progression >= 100;
  const infobulle = variante === "eleve" && lien.libelle.length > LIBELLE_LONG ? lien.libelle : undefined;
  // Page courante : voile de l'accent chez l'élève, pilule blanche sur la barre plus soutenue de l'administration ;
  // libellé en encre (600). Survol : `survol-barre`, toujours en dessous de la page courante. Élève : un nom long passe sur deux lignes, coupé au-delà
  // (points de suspension, nom entier en infobulle). Pas de césure : avec la coupe, elle donnait « ver-… »
  // (2026-11-13).
  const classes =
    "group anneau-dedans flex min-h-8 items-center gap-2.5 rounded-md px-2 py-1 text-[0.8125rem] font-medium text-ink-2 transition-colors hover:bg-survol-barre hover:text-ink active:bg-survol-barre active:text-ink active:duration-0 aria-[current=page]:font-semibold aria-[current=page]:text-ink pointer-coarse:min-h-11";
  const courante =
    variante === "admin"
      ? "aria-[current=page]:bg-barre-admin-actif aria-[current=page]:hover:bg-barre-admin-actif"
      : "aria-[current=page]:bg-marque-voile aria-[current=page]:hover:bg-marque-voile";
  const contenu = (
    <>
      <span
        className={cn(
          "grid size-[22px] shrink-0 place-items-center",
          lien.matiere
            ? "rounded-noeud bg-(--matiere) text-encre-matiere [&_svg]:size-3.5"
            : "text-ink-3 group-hover:text-ink-2 group-aria-[current=page]:text-accent-text [&_svg]:size-4",
        )}
        style={lien.matiere ? styleMatiere(lien.matiere) : undefined}
        aria-hidden="true"
      >
        {/* Sans icône (une formation), un carré : cerclé d'accent avec un point quand on y est, plein d'accent quand elle est
            terminée, cerclé de filet sinon. */}
        {lien.icone ?? (
          <span
            className={cn(
              "size-[9px] rounded-[3px] border-2 border-control",
              terminee && "border-marque-trait bg-marque-trait",
              actif && "border-marque-trait bg-[radial-gradient(circle,var(--marque-trait)_1.5px,transparent_2px)]",
            )}
          />
        )}
      </span>
      <span className={cn("min-w-0 flex-1", variante === "eleve" ? "line-clamp-2 leading-[1.3] break-words" : "truncate")}>{lien.libelle}</span>
      {lien.live !== undefined ? <PastilleLive donnee={lien.live} /> : null}
      {lien.progression !== undefined ? (
        <span className="text-xs font-medium text-ink-3 tabular-nums">
          <span className="sr-only">, </span>
          {pourcentage(lien.progression)}
        </span>
      ) : null}
      <Compteur valeur={lien.compteur} etiquette={lien.compteurEtiquette} />
      {/* Lien réglé qui ouvre une autre page : la flèche le dit avant le clic, comme le texte caché aux lecteurs
          d'écran. */}
      {lien.externe && lien.nouvelOnglet ? (
        <>
          <ArrowUpRight className="size-3.5 shrink-0 text-ink-3 transition-colors group-hover:text-ink-2" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only"> (nouvel onglet)</span>
        </>
      ) : null}
    </>
  );

  if (lien.action) {
    return (
      <LienAvecAction lien={lien} action={lien.action} title={infobulle} className={cn(classes, courante)}>
        {contenu}
      </LienAvecAction>
    );
  }
  // Lien réglé par l'administration : une page dans un nouvel onglet, ou la messagerie pour un e-mail.
  if (lien.externe) {
    return (
      <a
        href={lien.href}
        target={lien.nouvelOnglet ? "_blank" : undefined}
        rel={lien.nouvelOnglet ? "noopener noreferrer" : undefined}
        title={infobulle}
        className={cn(classes, courante)}
      >
        {contenu}
      </a>
    );
  }
  // Un titre coupé reste lisible au survol. Un lien qui a un raccourci (« G puis A ») le montre en infobulle, à droite.
  const raccourci = raccourciDuLien(variante, lien.href);
  const interne = (
    <Link
      href={lien.href}
      aria-current={actif ? "page" : undefined}
      title={infobulle}
      onClick={lien.href.includes("#") ? () => defilerVersAncre(lien.href) : undefined}
      className={cn(classes, courante)}
    >
      {contenu}
    </Link>
  );
  return raccourci ? (
    <AvecRaccourci libelle={lien.libelle} touches={raccourci} side="right">
      {interne}
    </AvecRaccourci>
  ) : (
    interne
  );
}

// Lien qui prépare sa page avant d'y aller (`action`) : « Espace élève » de l'administration ouvre l'aperçu de l'élève de
// test (components/apercu/actions.ts). Pendant l'action, l'anneau de chargement ; ensuite, chargement complet de
// l'adresse (la mise en page de l'autre espace repart de l'aperçu ouvert), l'anneau tourne jusqu'au départ de la page.
// Refus ou échec : un toast, on reste. Un clic avec Ctrl, ⌘, Maj ou Alt, ou la molette, reste celui d'un lien (nouvel
// onglet, sans action).
function LienAvecAction({
  lien,
  action,
  title,
  className,
  children,
}: {
  lien: LienBarre;
  action: NonNullable<LienBarre["action"]>;
  title?: string;
  className: string;
  children: ReactNode;
}) {
  const [enCours, setEnCours] = useState(false);
  async function suivre(evenement: MouseEvent<HTMLAnchorElement>) {
    if (evenement.button !== 0 || evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
    evenement.preventDefault();
    if (enCours) return;
    setEnCours(true);
    try {
      const r = await action(window.location.pathname + window.location.search);
      if (!r.ok) {
        setEnCours(false);
        return void toast.error(r.erreur);
      }
      window.location.assign(r.donnees?.adresse ?? lien.href);
    } catch (erreur) {
      setEnCours(false);
      toast.error(echecAction(`barre latérale, ${lien.libelle}`, erreur));
    }
  }
  return (
    <a href={lien.href} title={title} aria-busy={enCours || undefined} onClick={suivre} className={className}>
      {children}
      {enCours ? <Spinner className="shrink-0 text-ink-3" /> : null}
    </a>
  );
}
