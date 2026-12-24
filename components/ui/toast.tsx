"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/toast";
import { toast, type ToastData, type ToastOptions } from "@ui-sdk/react/toast";
import { CircleCheckIcon, InfoIcon, OctagonXIcon, TriangleAlertIcon, XIcon } from "lucide-react";

// Région des toasts de l'app. Les écrans appellent `toast` de @ui-sdk/react/toast (file partagée) ; ce fichier la rend
// aux couleurs du projet et ajoute deux aides : toastAnnulable et useEcarterToasts. Toast : sombre dans les deux
// thèmes, filet, coins de 14 px, ombre flottante, icône de 18 px en jaune (erreur en corail clair), action en encre
// claire soulignée, entrée en 0,22 s depuis 8 px. 356 px de large, 24 px du bord (16 px et toute la largeur sous 600
// px), pile repliée qui s'ouvre au survol ou au focus. Les toasts ne recouvrent jamais le pied d'un panneau ouvert («
// Enregistrer », « Annuler ») : - un panneau collé au bord droit (feuille de droite, panneau de la toile) les pousse à
// sa gauche ; - une feuille du bas, ou une fenêtre ancrée en bas au téléphone, les fait passer en haut de l'écran. Les
// feuilles et les fenêtres de components/ui s'annoncent seules ; un panneau maison s'annonce par useEcarterToasts. Un
// toast affiché ne saute pas quand un panneau se ferme ; il ne bouge que pour laisser la place à un panneau qui s'ouvre
// pendant qu'il est là.

// Ce que la région lit dans `data` : `icone` remplace l'icône du type, `fermeture` ajoute une croix dans le coin
// (toast long, ou qui demande une décision). Ex. : toast.warning("…", { duration: Infinity, data: { fermeture: true } }).
export type DonneesToast = { icone?: React.ReactNode; fermeture?: boolean };

function lireDonnees(data: unknown): DonneesToast {
  return typeof data === "object" && data !== null ? (data as DonneesToast) : {};
}

// ——— Écart des panneaux

type Cote = "droite" | "bas";
type Ecart = { cote: Cote; element: () => HTMLElement | null; seulementEtroit: boolean };
type Side = "top" | "bottom";
type Align = "start" | "center" | "end";

// Largeur sous laquelle les fenêtres s'ancrent en bas (max-sm de Tailwind)
const ETROIT = "(max-width: 639px)";
const MARGE = 16;

const ecarts = new Set<Ecart>();
const abonnes = new Set<() => void>();
let version = 0;
const prevenir = () => {
  version += 1;
  abonnes.forEach((f) => f());
};
const sAbonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

// Un panneau ouvert annonce sa place aux toasts. `ref` : le panneau (sa bordure gauche pour « droite »). `actif` : faux
// quand le panneau n'est pas affiché. Un panneau monté mais fermé (data-closed, hidden, sans boîte) ne compte pas, et
// son ouverture ou sa fermeture (attributs) relance le placement. `seulementEtroit` : ne compte qu'au téléphone (fenêtre
// centrée sur ordinateur, ancrée en bas au téléphone).
// Ex. : const panneau = useRef<HTMLElement>(null); useEcarterToasts(panneau, { actif: Boolean(selection) });
export function useEcarterToasts(
  ref: React.RefObject<HTMLElement | null>,
  { cote = "droite", actif = true, seulementEtroit = false }: { cote?: Cote; actif?: boolean; seulementEtroit?: boolean } = {},
) {
  React.useEffect(() => {
    if (!actif) return;
    const ecart: Ecart = { cote, element: () => ref.current, seulementEtroit };
    ecarts.add(ecart);
    prevenir();
    const observateur = ref.current ? new MutationObserver(prevenir) : null;
    if (ref.current) observateur?.observe(ref.current, { attributes: true, attributeFilter: ["data-open", "data-closed", "hidden"] });
    return () => {
      observateur?.disconnect();
      ecarts.delete(ecart);
      prevenir();
    };
  }, [ref, cote, actif, seulementEtroit]);
}

const affiche = (el: HTMLElement | null): el is HTMLElement =>
  el !== null && el.isConnected && !el.hidden && !el.hasAttribute("data-closed") && el.getClientRects().length > 0;

type Placement = { side: Side; align: Align; droite: number | null };

function placementVoulu(side: Side, align: Align): Placement {
  const etroit = window.matchMedia(ETROIT).matches;
  const presents = [...ecarts].filter((e) => (!e.seulementEtroit || etroit) && affiche(e.element()));
  const enBas = presents.some((e) => e.cote === "bas");
  const aDroite = presents
    .filter((e) => e.cote === "droite")
    .map((e) => e.element())
    .filter(affiche);
  if (enBas || (etroit && aDroite.length)) return { side: "top", align: etroit ? "center" : "end", droite: null };
  if (aDroite.length) {
    const bord = Math.min(...aDroite.map((el) => el.getBoundingClientRect().left));
    return { side, align, droite: Math.max(MARGE, Math.round(window.innerWidth - bord + MARGE)) };
  }
  return { side, align, droite: null };
}

// ——— Rendu

const ICONES = {
  success: <CircleCheckIcon className="size-[18px]" strokeWidth={1.75} />,
  info: <InfoIcon className="size-[18px]" strokeWidth={1.75} />,
  warning: <TriangleAlertIcon className="size-[18px]" strokeWidth={1.75} />,
  error: <OctagonXIcon className="size-[18px]" strokeWidth={1.75} />,
  loading: <span className="anneau-chargement" aria-hidden="true" />,
  default: null,
} as const;

const vide: ReturnType<typeof toast.toasts> = [];

// Région : collée au bord voulu. --sens vaut -1 en bas (la pile monte), 1 en haut (elle descend).
const classesRegion = [
  "group/toasts fixed inset-auto m-0 w-[356px] overflow-visible border-0 bg-transparent p-0 text-on-toast",
  "font-[family-name:var(--font-texte)] h-(--toast-front-height) data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*14px)]",
  "data-[side=bottom]:bottom-6 data-[side=bottom]:[--sens:-1] data-[side=top]:top-6 data-[side=top]:[--sens:1]",
  "data-[align=end]:right-6 data-[align=start]:left-6 data-[align=center]:left-1/2 data-[align=center]:-translate-x-1/2",
  "max-[600px]:data-[side=bottom]:bottom-4 max-[600px]:data-[side=top]:top-4 max-[600px]:left-4! max-[600px]:right-4! max-[600px]:w-auto max-[600px]:translate-x-0!",
].join(" ");

// Toast : pile (14 px d'écart, 5 % plus petit à chaque rang, contenu des toasts de derrière masqué), déplacé par --y,
// par le balayage et, à la sortie balayée, dans le sens du geste.
const classesToast = [
  "group/toast absolute inset-x-0 flex w-full touch-none items-center gap-3 rounded-[14px] border border-toast-line bg-toast px-4 py-3 select-none",
  "text-sm leading-[1.4] text-on-toast shadow-(--elev-flottant) z-[calc(100-var(--toast-index))] h-(--toast-height)",
  "group-data-[side=bottom]/toasts:bottom-0 group-data-[side=top]/toasts:top-0",
  "[--y:calc(var(--toast-index)*14px*var(--sens))] data-expanded:[--y:calc((var(--toast-offset)+var(--toast-index)*14px)*var(--sens))]",
  "[translate:calc(var(--toast-swipe-x,0px)+var(--sortie-x,0px))_calc(var(--y)+var(--toast-swipe-y,0px)+var(--sortie-y,0px))]",
  "[scale:calc(1-var(--toast-index)*0.05)] data-expanded:[scale:1]",
  "transition-[translate,scale,opacity,height] duration-[220ms] ease-(--ease-fil) motion-reduce:transition-opacity",
  "not-data-front:not-data-expanded:h-(--toast-front-height) not-data-front:not-data-expanded:overflow-hidden",
  "*:transition-opacity *:duration-[220ms] not-data-front:not-data-expanded:*:opacity-0",
  "data-starting-style:transition-none data-starting-style:opacity-0 data-starting-style:[--y:calc(-8px*var(--sens))]",
  "data-ending-style:opacity-0 data-ending-style:data-front:not-data-swipe-direction:[--y:calc(-100%*var(--sens))]",
  "data-[swipe-direction=right]:[--sortie-x:100%] data-[swipe-direction=left]:[--sortie-x:-100%]",
  "data-[swipe-direction=down]:[--sortie-y:100%] data-[swipe-direction=up]:[--sortie-y:-100%] data-swiping:transition-none",
  "focus-clavier:outline-2 focus-clavier:outline-offset-1 focus-clavier:outline-marque-trait",
].join(" ");

const classesBouton =
  "shrink-0 cursor-pointer rounded-[6px] px-1 py-1.5 text-[0.8125rem] leading-none font-semibold text-on-toast underline decoration-on-toast/40 underline-offset-[3px] hover:decoration-on-toast focus-visible:shadow-(--elev-flottant) focus-clavier:outline-2 focus-clavier:outline-offset-1 focus-clavier:outline-marque-trait data-pending:opacity-70";

function rendreToast(t: ToastData<React.ReactNode>) {
  const { icone, fermeture } = lireDonnees(t.data);
  const symbole = icone ?? ICONES[t.type];
  return (
    <Base.Toast
      className={classesToast}
      // Les toasts cachés derrière la pile repliée, ou qui partent, ne prennent pas le focus
      render={(props, etat) => <li {...props} inert={etat.leaving || (!etat.expanded && etat.index > 0) || undefined} />}
    >
      {symbole ? (
        <span
          aria-hidden="true"
          className="flex size-[18px] shrink-0 items-center justify-center text-marque-trait group-data-[type=error]/toast:text-error group-data-[type=success]/toast:text-success-text group-data-[type=warning]/toast:text-warn-text"
        >
          {symbole}
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Base.ToastTitle className="leading-[1.4] font-medium" />
        <Base.ToastDescription className="text-[0.8125rem] leading-[1.4] text-(--on-toast-2)" />
      </div>
      {t.cancel ? (
        <Base.ToastClose action={t.cancel.onCancel} className={classesBouton}>
          {t.cancel.label}
        </Base.ToastClose>
      ) : null}
      <Base.ToastAction className={classesBouton} />
      {fermeture ? (
        <Base.ToastClose
          aria-label="Fermer la notification"
          className="absolute top-0 left-0 flex size-5 -translate-x-[35%] -translate-y-[35%] cursor-pointer items-center justify-center rounded-full border border-toast-line bg-toast text-on-toast focus-clavier:outline-2 focus-clavier:outline-offset-1 focus-clavier:outline-marque-trait"
        >
          <XIcon className="size-3" strokeWidth={1.75} aria-hidden="true" />
        </Base.ToastClose>
      ) : null}
    </Base.Toast>
  );
}

// Région de la file partagée, posée une fois dans le layout racine. `side` et `align` : la place par défaut (en bas à
// droite) ; l'écart des panneaux la change au besoin. `className` : une chaîne seulement (ajoutée au style du projet).
function ToastRegion({
  side = "bottom",
  align = "end",
  className,
  style,
  children,
  ...props
}: Omit<Base.ToastRegionProps, "className"> & { className?: string }) {
  const toasts = React.useSyncExternalStore(
    (f) => toast.subscribe(f),
    () => toast.toasts(),
    () => vide,
  );
  const changement = React.useSyncExternalStore(
    sAbonner,
    () => version,
    () => 0,
  );
  const [placement, setPlacement] = React.useState<Placement>({ side, align, droite: null });
  const visibles = toasts.length > 0;

  React.useEffect(() => {
    const appliquer = () => {
      const voulu = placementVoulu(side, align);
      // Un toast affiché garde sa place quand plus rien ne le gêne ; le retour au placement par défaut attend qu'il parte.
      if (visibles && voulu.side === side && voulu.align === align && voulu.droite === null) return;
      setPlacement((avant) => (avant.side === voulu.side && avant.align === voulu.align && avant.droite === voulu.droite ? avant : voulu));
    };
    appliquer();
    window.addEventListener("resize", appliquer);
    return () => window.removeEventListener("resize", appliquer);
  }, [changement, side, align, visibles]);

  return (
    <Base.ToastRegion
      shortcut="alt+t"
      aria-label="Notifications"
      pendingAnnouncement="Action en cours"
      {...props}
      side={placement.side}
      align={placement.align}
      className={[classesRegion, className].filter(Boolean).join(" ")}
      style={placement.droite !== null ? { ...(typeof style === "object" ? style : null), right: placement.droite } : style}
    >
      {children ?? rendreToast}
    </Base.ToastRegion>
  );
}

// Toast qui porte une action de rattrapage (« Annuler ») : 10 s au lieu de 5 et une croix de fermeture, pour que
// l'action reste atteignable au clavier et au lecteur d'écran (WCAG 2.2.1). À utiliser à la place de toast(…, { action })
// pour toute action qui se défait : suppression, retrait, et bascule à effet (activer un workflow, publier, mettre en
// pause). Le message dit ce qui vient de se passer, en une proposition (« Workflow activé. »). Rend l'id du toast.
function toastAnnulable(message: React.ReactNode, annuler: () => void, options: ToastOptions<React.ReactNode> & { libelle?: string } = {}) {
  const { libelle = "Annuler", data, ...reste } = options;
  return toast(message, {
    duration: 10_000,
    ...reste,
    data: { fermeture: true, ...lireDonnees(data) } satisfies DonneesToast,
    action: { label: libelle, onAction: () => annuler() },
  });
}

export { ToastRegion, toastAnnulable };
