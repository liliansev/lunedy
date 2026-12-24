"use client";

import "@xyflow/react/dist/base.css";
import {
  Background,
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
  Handle,
  MiniMap,
  type Node,
  type NodeProps,
  type OnNodeDrag,
  type OnNodesChange,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { CircleAlert, CircleCheck, CirclePause, Flag, Hourglass, LayoutList, LocateFixed, Minus, Play, Plus, Split } from "lucide-react";
import {
  createContext,
  type Dispatch,
  type RefObject,
  type SetStateAction,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerDispositionAction } from "@/app/(admin)/admin/automatisations/actions";
import { Button } from "@/components/admin/controles";
import { ACTION_CHOIX, ERREUR_RESEAU, PastilleEtape, useRequeteMedia } from "@/components/admin/workflow/commun";
import {
  centrePastille,
  coude,
  type DonneesAjout,
  type DonneesBloc,
  type DonneesFin,
  type DonneesObjectif,
  type DonneesTrait,
  disposer,
  etendue,
  type Insertion,
  type Parcours,
  type Taille,
} from "@/components/admin/workflow/disposition";
import { sceneClasses } from "@/components/scene";
import { useConteneurFenetre } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIcon, MenuTrigger } from "@/components/ui/menu";
import { toastAnnulable } from "@/components/ui/toast";
import type { WorkflowEditeur } from "@/lib/automatisations-admin";
import { FINE, formaterNombre, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { Disposition, TypeEtape } from "@/lib/validations/automatisations";

// Toile d'une automatisation (/admin/automatisations/<id>), sur React Flow (@xyflow/react, depuis le 2026-12-18, à la
// place de l'arbre posé en flex), à la manière de Circle : un parcours est une exécution
// qui avance. Blocs empilés de haut en bas (déclencheur, puis étapes), reliés par un trait fin,
// une condition qui se divise en deux colonnes « Oui » / « Non ». Le chemin déjà parcouru par des membres s'allume en
// couleur d'accent (trait et nœud de l'étape), et un bloc où des membres sont en route le dit dans une pastille (neutre quand
// l'automatisation est en pause). Un « + » sur chaque trait et en bas de chaque suite insère une étape.
//
// La disposition (components/admin/workflow/disposition.ts) reste celle de l'arbre du moteur ; React Flow apporte le
// déplacement et le zoom (glisser, Ctrl ou ⌘ + molette, pincement ; molette seule : défilement), la mini-carte, et les
// blocs déplaçables à la souris : un bloc lâché garde sa place (Automatisation.disposition), « Ranger » les remet tous à
// leur place automatique. Au doigt, les blocs ne se déplacent pas : glisser déplace la toile. Pas de connexion tirée à la
// main ni de sélection : l'arbre se modifie par les « + » et les panneaux. L'édition (panneau, feuille, menu « + ») reste
// claire.

type NoeudBloc = Node<DonneesBloc, "bloc">;
type NoeudObjectif = Node<DonneesObjectif, "objectif">;
type NoeudAjout = Node<DonneesAjout, "ajout">;
type NoeudFin = Node<DonneesFin, "fin">;
type NoeudToile = NoeudBloc | NoeudObjectif | NoeudAjout | NoeudFin;
type AreteToile = Edge<DonneesTrait, "trait">;

const ZOOM_MIN = 0.4;
// Au téléphone (toile de moins de 640 px), « Recentrer » ne descend pas sous 85 % : le texte des blocs reste lisible et
// les « + » touchables ; les branches qui débordent se découvrent en glissant.
const ZOOM_PLANCHER_ETROIT = 0.85;
const ETROIT = 640;
const ZOOM_MAX = 1.6;
// La mini-carte ne vient qu'à partir de 720 px de toile (elle cacherait sinon les branches de droite)
const LARGEUR_MINI_CARTE = 720;
// Un bloc lâché il y a moins de 250 ms : le clic qui suit le lâcher n'ouvre pas son panneau
const APRES_GLISSER = 250;
// Boutons de la barre de zoom, posés sur la scène : texte de scène, survol en voile d'encre
const BOUTON_SCENE =
  "text-on-canvas-2 hover:bg-on-canvas/8 dark:hover:bg-on-canvas/13 hover:text-on-canvas active:bg-on-canvas/8 dark:active:bg-on-canvas/13 active:text-on-canvas";
const borne = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
// Décalage d'un bloc posé en `position` par rapport à sa place automatique (borné comme en base)
function decalageDe(autos: ReadonlyMap<string, { x: number; y: number }>, id: string, position: { x: number; y: number }) {
  const auto = autos.get(id);
  if (!auto) return null;
  const b = (v: number) => Math.max(-20_000, Math.min(20_000, Math.round(v)));
  return { dx: b(position.x - auto.x), dy: b(position.y - auto.y) };
}
const sansAnimation = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const duree = (ms: number) => (sansAnimation() ? 0 : ms);

// Ce que les nœuds lisent de la toile (sélection, actions) : hors de leurs données, pour que React Flow ne les redessine
// pas tous à chaque choix
type ContexteToile = {
  selection: string | null;
  choisir: (id: string) => void;
  ajouter: (i: Insertion, type: TypeEtape) => void;
  ajoutEnCours: boolean;
  enPause: boolean;
};
const Contexte = createContext<ContexteToile | null>(null);
const useToile = () => use(Contexte)!;

// Ce que React Flow annonce aux lecteurs d'écran (jamais lu ici : ni nœud ni trait ne prend le focus), en français
const LIBELLES_ARIA = {
  "node.a11yDescription.default": "Bloc de l’automatisation.",
  "node.a11yDescription.keyboardDisabled": "Bloc de l’automatisation.",
  "node.a11yDescription.ariaLiveMessage": () => "",
  "edge.a11yDescription.default": "Trait entre deux blocs.",
  "minimap.ariaLabel": "Mini-carte de l’automatisation",
  "handle.ariaLabel": "",
};

// Ce que dit l'accent de la toile (jamais la couleur seule) : posé au-dessus de la barre de zoom, décrit aussi la région.
function LegendeParcours() {
  return (
    <p
      id="toile-legende"
      // Toile étroite : elle couvrirait un bloc, le trait et les pastilles « en cours » suffisent à l'œil
      className="legende sr-only pointer-events-none items-center gap-2 rounded-full border border-canvas-line bg-canvas-2 px-3 py-1.5 text-on-canvas-2 shadow-flottant @min-[880px]/toile:not-sr-only @min-[880px]/toile:inline-flex @min-[880px]/toile:border @min-[880px]/toile:px-3 @min-[880px]/toile:py-1.5"
    >
      <span className="h-0.5 w-5 flex-none rounded-full bg-canvas-accent" aria-hidden="true" />
      Chemin déjà parcouru par des membres
    </p>
  );
}

type ProprietesToile = {
  workflow: WorkflowEditeur;
  parcours: Parcours;
  // Le bloc choisi (« declencheur », « objectif » ou l'identifiant d'une étape), amené dans la vue s'il en sort
  selection: string | null;
  choisir: (id: string) => void;
  ajouter: (i: Insertion, type: TypeEtape) => void;
  ajoutEnCours: boolean;
  // Décalages des blocs déplacés à la main (Automatisation.disposition), tenus par l'éditeur : ils survivent à la toile
  // redessinée quand la page change de mise en page (panneau en colonne ou en feuille)
  decalages: Disposition;
  setDecalages: Dispatch<SetStateAction<Disposition>>;
};

export function Toile(p: ProprietesToile) {
  return (
    <ReactFlowProvider>
      <ToileInterne {...p} />
    </ReactFlowProvider>
  );
}

function ToileInterne({ workflow, parcours, selection, choisir, ajouter, ajoutEnCours, decalages, setDecalages }: ProprietesToile) {
  const rf = useReactFlow<NoeudToile, AreteToile>();
  const cadre = useRef<HTMLDivElement>(null);
  // Blocs déplaçables à la souris seulement : au doigt, glisser sur un bloc déplace la toile
  const souris = useRequeteMedia("(pointer: fine)");
  const [tailles, setTailles] = useState<ReadonlyMap<string, Taille>>(() => new Map());
  const [visible, setVisible] = useState(false);
  const [largeur, setLargeur] = useState(0);

  const dispose = useMemo(() => disposer({ workflow, parcours, tailles, decalages, titres: ACTION_CHOIX }), [workflow, parcours, tailles, decalages]);
  // Toute la toile est mesurée : la disposition tient compte de la vraie hauteur de chaque bloc
  const mesuree = dispose.noeuds.every((n) => tailles.has(n.id));

  // Lus par les rappels de React Flow et de la toile sans les recréer à chaque rendu
  const etat = useRef({ dispose, decalages });
  useLayoutEffect(() => {
    etat.current = { dispose, decalages };
  });

  // `measured` redonné à chaque nœud : React Flow tient la taille d'un nœud de ce qu'on lui passe, et cacherait sinon
  // chaque nœud redisposé jusqu'à une nouvelle mesure. `pointerEvents` : React Flow coupe les événements d'un nœud ni
  // déplaçable ni sélectionnable (un « + », un bloc au doigt) ; les nôtres portent leurs propres boutons
  const nodes = useMemo(
    () =>
      dispose.noeuds.map(
        (n) =>
          ({
            ...n,
            measured: tailles.get(n.id),
            style: { pointerEvents: "all" },
            draggable: souris && n.type === "bloc",
            selectable: false,
            deletable: false,
            connectable: false,
            focusable: false,
          }) as NoeudToile,
      ),
    [dispose, tailles, souris],
  );
  const edges = useMemo(
    () =>
      dispose.aretes.map(
        // Décoratif pour un lecteur d'écran : sans cela, React Flow le lit en anglais (« Edge from … »)
        (a): AreteToile => ({ ...a, type: "trait", selectable: false, deletable: false, focusable: false, domAttributes: { "aria-hidden": true } }),
      ),
    [dispose],
  );

  // ---------- Place des blocs ----------

  // Une seule écriture à la fois, dans l'ordre : la dernière place gagne
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const enregistrer = useCallback(
    (d: Disposition) => {
      file.current = file.current.then(async () => {
        try {
          const r = await enregistrerDispositionAction({ id: workflow.id, decalages: d });
          if (!r.ok) toast.error(r.erreur);
        } catch (e) {
          console.error(e);
          toast.error(ERREUR_RESEAU);
        }
      });
    },
    [workflow.id],
  );

  const surChangements: OnNodesChange<NoeudToile> = useCallback(
    (changements) => {
      const mesures = changements.getByType("dimensions");
      if (mesures.length) {
        setTailles((avant) => {
          let apres: Map<string, Taille> | null = null;
          for (const c of mesures) {
            if (!c.dimensions) continue;
            const t = avant.get(c.id);
            if (t && t.width === c.dimensions.width && t.height === c.dimensions.height) continue;
            apres ??= new Map(avant);
            apres.set(c.id, { width: c.dimensions.width, height: c.dimensions.height });
          }
          return apres ?? avant;
        });
      }
      const places = changements.getByType("position").filter((c) => c.position);
      if (places.length) {
        setDecalages((avant) => {
          const apres = { ...avant };
          for (const c of places) {
            const d = decalageDe(etat.current.dispose.autos, c.id, c.position!);
            if (d) apres[c.id] = d;
          }
          return apres;
        });
      }
    },
    [setDecalages],
  );

  // Place du bloc au début du glisser : pendant le glisser, surChangements tient déjà la place à jour, le lâcher compare
  // donc à celle-ci pour savoir s'il y a quelque chose à enregistrer
  const auDepart = useRef<{ dx: number; dy: number } | null>(null);
  const surPrise: OnNodeDrag<NoeudToile> = useCallback((_e, noeud) => {
    auDepart.current = etat.current.decalages[noeud.id] ?? { dx: 0, dy: 0 };
  }, []);
  const lacheLe = useRef(0);
  const surLacher: OnNodeDrag<NoeudToile> = useCallback(
    (_e, noeud) => {
      const d = decalageDe(etat.current.dispose.autos, noeud.id, noeud.position);
      const avant = auDepart.current ?? { dx: 0, dy: 0 };
      auDepart.current = null;
      if (!d) return;
      lacheLe.current = Date.now();
      const apres = Object.fromEntries(Object.entries({ ...etat.current.decalages, [noeud.id]: d }).filter(([, v]) => v.dx || v.dy));
      setDecalages(apres);
      if (avant.dx !== d.dx || avant.dy !== d.dy) enregistrer(apres);
    },
    [enregistrer, setDecalages],
  );

  const deplaces = Object.values(decalages).some((d) => d.dx || d.dy);
  function ranger() {
    const avant = etat.current.decalages;
    setDecalages({});
    enregistrer({});
    toastAnnulable("Blocs remis à leur place automatique.", () => {
      setDecalages(avant);
      enregistrer(avant);
    });
  }

  // ---------- Vue ----------

  // Recentrer : le haut de l'automatisation en vue, la colonne du déclencheur au centre ; réduit pour tenir en largeur.
  // Au téléphone, jamais sous 85 % : si les blocs des branches ne tiennent pas à côté de la colonne du déclencheur, elle
  // reste au centre, entière (c'est elle qu'on lit d'abord), et les branches se découvrent en glissant de chaque côté.
  const recentrer = useCallback(
    (anime = true) => {
      const c = cadre.current;
      if (!c) return;
      const { centre, haut, demi } = etendue(etat.current.dispose.rects);
      const l = c.clientWidth;
      let vue: { x: number; y: number; zoom: number };
      if (l >= ETROIT) {
        const z = borne(Math.min(1, (l - 32) / (2 * demi + 64)));
        vue = { zoom: z, x: l / 2 - centre * z, y: 28 - haut * z };
      } else {
        // Même bord que la barre de zoom (12 px)
        const marge = 12;
        const z = borne(Math.max(ZOOM_PLANCHER_ETROIT, Math.min(1, (l - 2 * marge) / (2 * demi))));
        vue = { zoom: z, x: l / 2 - centre * z, y: 28 - haut * z };
      }
      void rf.setViewport(vue, { duration: anime ? duree(220) : 0 });
    },
    [rf],
  );

  // Première vue, une fois toute la toile mesurée : rien ne se montre avant (ni saut, ni bloc à moitié posé)
  useLayoutEffect(() => {
    if (!mesuree || visible) return;
    recentrer(false);
    // Une seule fois, avant la première peinture : la toile apparaît déjà cadrée
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(true);
  }, [mesuree, visible, recentrer]);

  // Amène un élément de la toile dans la vue (bloc choisi, élément atteint au clavier), au-dessus des boutons de zoom
  const montrer = useCallback(
    (el: Element) => {
      const c = cadre.current;
      if (!c) return;
      const rc = c.getBoundingClientRect();
      const re = el.getBoundingClientRect();
      const marge = 24;
      // En bas, la barre de zoom (à gauche) et la mini-carte (à droite, sur une toile large) : l'élément s'arrête au-dessus
      // de celle qu'il croiserait
      const carte = c.querySelector(".react-flow__minimap")?.getBoundingClientRect();
      const bas = carte && re.right > carte.left - marge ? Math.max(72, rc.bottom - carte.top + marge) : 72;
      let dx = 0;
      let dy = 0;
      if (re.height + marge + bas > rc.height || re.top < rc.top + marge) dy = rc.top + marge - re.top;
      else if (re.bottom > rc.bottom - bas) dy = rc.bottom - bas - re.bottom;
      if (re.width + 2 * marge > rc.width || re.left < rc.left + marge) dx = rc.left + marge - re.left;
      else if (re.right > rc.right - marge) dx = rc.right - marge - re.right;
      if (!dx && !dy) return;
      const v = rf.getViewport();
      void rf.setViewport({ ...v, x: v.x + dx, y: v.y + dy }, { duration: duree(160) });
    },
    [rf],
  );

  // Le bloc choisi entre dans la vue, une fois posé et mesuré (un bloc tout juste ajouté n'existe qu'après la relecture
  // du workflow, et ne se montre qu'à sa place définitive)
  const aMontrer = useRef<string | null>(null);
  const cleContenu = workflow.etapes.map((e) => e.id).join();
  useEffect(() => {
    aMontrer.current = selection;
  }, [selection, cleContenu]);
  useEffect(() => {
    const cible = aMontrer.current;
    if (!cible || !visible || !tailles.has(cible)) return;
    aMontrer.current = null;
    const el = cadre.current?.querySelector(`[data-bloc="${CSS.escape(cible)}"]`);
    if (el) requestAnimationFrame(() => montrer(el));
  }, [dispose, visible, tailles, montrer]);

  // La toile change de largeur (panneau ouvert ou fermé, fenêtre) : l'automatisation garde sa place au centre
  useEffect(() => {
    const c = cadre.current;
    if (!c) return;
    let avant = c.clientWidth;
    setLargeur(avant);
    const observateur = new ResizeObserver(() => {
      const delta = c.clientWidth - avant;
      avant = c.clientWidth;
      setLargeur(avant);
      if (!delta) return;
      const v = rf.getViewport();
      void rf.setViewport({ ...v, x: v.x + delta / 2 });
    });
    observateur.observe(c);
    return () => observateur.disconnect();
  }, [rf]);

  // Au clavier : flèches pour déplacer, + et − pour zoomer, 0 pour recentrer (quand la toile elle-même a le focus)
  function surTouche(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    const pas = 60;
    const deplacements: Record<string, [number, number]> = { ArrowLeft: [pas, 0], ArrowRight: [-pas, 0], ArrowUp: [0, pas], ArrowDown: [0, -pas] };
    const d = deplacements[e.key];
    if (d) {
      e.preventDefault();
      const v = rf.getViewport();
      void rf.setViewport({ ...v, x: v.x + d[0], y: v.y + d[1] }, { duration: duree(120) });
    } else if (e.key === "+" || e.key === "=") void rf.zoomIn({ duration: duree(160) });
    else if (e.key === "-") void rf.zoomOut({ duration: duree(160) });
    else if (e.key === "0") recentrer();
  }

  const contexte = useMemo<ContexteToile>(
    () => ({
      selection,
      // Le clic qui suit le lâcher d'un bloc déplacé n'ouvre pas son panneau
      choisir: (id) => {
        if (Date.now() - lacheLe.current < APRES_GLISSER) return;
        choisir(id);
      },
      ajouter,
      ajoutEnCours,
      enPause: !workflow.active,
    }),
    [selection, choisir, ajouter, ajoutEnCours, workflow.active],
  );

  const legende = parcours.atteintes.size > 0;
  return (
    // La toile suit le thème de la page : blocs, « + », barre de zoom et mini-carte y sont des cartes posées sur le canevas
    <div className="@container/toile relative [--canvas-2:var(--surface)] min-h-0 min-w-0 flex-1 overflow-clip">
      <div
        ref={cadre}
        tabIndex={0}
        role="region"
        aria-label="Toile de l’automatisation (glisser pour déplacer, Ctrl et molette pour zoomer)"
        aria-describedby={legende ? "toile-aide toile-legende" : "toile-aide"}
        // Focus au clavier : l'anneau de la scène, rentré (la toile occupe tout le cadre)
        className={cn(sceneClasses({ coins: "aucun" }), "absolute inset-0 anneau-dedans overflow-clip", !visible && "invisible")}
        onKeyDown={surTouche}
        // Seuls les éléments de l'automatisation (blocs, « + ») se ramènent dans la vue : les boutons de zoom et la mini-carte
        // restent fixes, les y montrer déplacerait la toile pour rien
        onFocus={(e) => {
          if (e.target.closest(".react-flow__viewport")) montrer(e.target);
        }}
      >
        <p id="toile-aide" className="sr-only">
          Flèches pour déplacer la toile, plus et moins pour zoomer, zéro pour recentrer. Les blocs et les boutons d’ajout se parcourent avec Tab.
        </p>
        <ZoomEnCss cadre={cadre} />
        <Contexte value={contexte}>
          <ReactFlow<NoeudToile, AreteToile>
            nodes={nodes}
            edges={edges}
            nodeTypes={TYPES_NOEUDS}
            edgeTypes={TYPES_ARETES}
            onNodesChange={surChangements}
            onNodeDragStart={surPrise}
            onNodeDragStop={surLacher}
            defaultViewport={{ x: 0, y: 32, zoom: 1 }}
            minZoom={ZOOM_MIN}
            maxZoom={ZOOM_MAX}
            // Rien à choisir, relier ni supprimer sur la toile : l'arbre se modifie par les « + » et les panneaux
            elementsSelectable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            panActivationKeyCode={null}
            disableKeyboardA11y
            selectNodesOnDrag={false}
            nodeDragThreshold={4}
            // Molette : défilement ; Ctrl ou ⌘ + molette et pincement : zoom ; double-clic : rien (il ouvre un bloc)
            panOnScroll
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            zoomActivationKeyCode={["Meta", "Control"]}
            ariaLabelConfig={LIBELLES_ARIA}
            attributionPosition="top-right"
            // Fond de la scène sous la toile (dégradé de sceneClasses), anneaux de focus des blocs et des « + » à l'extérieur
            className="bg-transparent [--anneau-decalage:2px] [&_.react-flow\_\_attribution]:px-2 [&_.react-flow\_\_attribution_a]:text-on-canvas-2"
          >
            <Background gap={24} size={2} color="var(--canvas-buffer)" />
            <Panel position="bottom-left" className="pointer-events-none m-3 grid justify-items-start gap-2">
              {legende ? <LegendeParcours /> : null}
              <BarreZoom recentrer={recentrer} ranger={deplaces ? ranger : null} />
            </Panel>
            {largeur >= LARGEUR_MINI_CARTE ? (
              <MiniMap<NoeudToile>
                position="bottom-right"
                pannable
                width={160}
                height={112}
                nodeBorderRadius={6}
                nodeClassName={classeMiniCarte}
                ariaLabel="Mini-carte de l’automatisation"
                className="m-3 overflow-clip rounded-lg border border-canvas-line shadow-flottant [--xy-minimap-background-color:var(--canvas-2)] [--xy-minimap-mask-background-color:color-mix(in_srgb,var(--canvas)_72%,transparent)] [--xy-minimap-mask-stroke-color:var(--canvas-buffer)] [--xy-minimap-node-background-color:var(--canvas-buffer)]"
              />
            ) : null}
          </ReactFlow>
        </Contexte>
      </div>
    </div>
  );
}

// Les blocs sur la mini-carte : gris, à l'accent sur le chemin parcouru ; ni « + », ni fins de suite
function classeMiniCarte(n: NoeudToile) {
  if (n.type === "bloc") return n.data.allume ? "fill-canvas-accent" : "";
  return n.type === "objectif" ? "" : "hidden";
}

// Le zoom de la toile, en variable CSS sur le cadre (--zoom-toile) : la zone au doigt des « + » garde 44 px à l'écran
function ZoomEnCss({ cadre }: { cadre: RefObject<HTMLDivElement | null> }) {
  const { zoom } = useViewport();
  useEffect(() => {
    cadre.current?.style.setProperty("--zoom-toile", String(zoom));
  }, [cadre, zoom]);
  return null;
}

// Au doigt, le pincement zoome : restent « Recentrer » et « Ranger »
function BarreZoom({ recentrer, ranger }: { recentrer: () => void; ranger: (() => void) | null }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-canvas-line bg-canvas-2 p-1 shadow-flottant">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => void rf.zoomOut({ duration: duree(160) })}
        disabled={zoom <= ZOOM_MIN + 0.001}
        aria-label="Dézoomer"
        className={cn(BOUTON_SCENE, "pointer-coarse:hidden")}
      >
        <Minus strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <span className="donnee w-11 text-center text-xs text-on-canvas-2 pointer-coarse:hidden" aria-live="polite">
        {Math.round(zoom * 100)}
        {FINE}%
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => void rf.zoomIn({ duration: duree(160) })}
        disabled={zoom >= ZOOM_MAX - 0.001}
        aria-label="Zoomer"
        className={cn(BOUTON_SCENE, "pointer-coarse:hidden")}
      >
        <Plus strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <span className="mx-0.5 h-5 w-px bg-on-canvas/10 pointer-coarse:hidden" aria-hidden="true" />
      <Button type="button" variant="ghost" size="sm" onClick={() => recentrer()} className={cn(BOUTON_SCENE, "gap-1.5 px-2")}>
        <LocateFixed strokeWidth={1.75} aria-hidden="true" />
        Recentrer
      </Button>
      {ranger ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={ranger}
          aria-label="Ranger les blocs (remettre chaque bloc déplacé à sa place automatique)"
          className={cn(BOUTON_SCENE, "gap-1.5 px-2")}
        >
          <LayoutList strokeWidth={1.75} aria-hidden="true" />
          Ranger
        </Button>
      ) : null}
    </div>
  );
}

// ---------- Nœuds ----------

// Points d'attache des traits, invisibles et sans taille : en haut au centre (arrivée), en bas au centre (départ)
const POIGNEE = "size-0 min-h-0 min-w-0 border-0 bg-transparent opacity-0";
function Poignees({ entree = true, sortie = true }: { entree?: boolean; sortie?: boolean }) {
  return (
    <>
      {entree ? <Handle type="target" position={Position.Top} isConnectable={false} className={POIGNEE} /> : null}
      {sortie ? <Handle type="source" position={Position.Bottom} isConnectable={false} className={POIGNEE} /> : null}
    </>
  );
}

function NoeudBlocVue({ data }: NodeProps<NoeudBloc>) {
  const t = useToile();
  return (
    <>
      <Poignees entree={data.type !== "DECLENCHEUR"} />
      <Bloc {...data} choisi={t.selection === data.cle} choisir={() => t.choisir(data.cle)} enPause={t.enPause} />
    </>
  );
}

// L'objectif sous le déclencheur : une pastille posée sur le trait, comme « Oui » et « Non » (ce n'est pas une étape du
// parcours) ; un clic ouvre son panneau. Incomplet : filet en tirets d'attention.
function NoeudObjectifVue({ data }: NodeProps<NoeudObjectif>) {
  const t = useToile();
  const choisi = t.selection === "objectif";
  return (
    <>
      <Poignees />
      <button
        type="button"
        data-bloc="objectif"
        onClick={() => t.choisir("objectif")}
        aria-pressed={choisi}
        aria-label={`${data.resume}${data.complet ? "" : ", à compléter"}. Atteint, le membre termine son parcours.`}
        className={cn(
          "inline-flex h-7 max-w-[292px] items-center gap-1.5 rounded-full border bg-canvas-2 px-3 text-xs font-medium text-on-canvas-2 shadow-pose transition-[border-color,color] hover:border-on-canvas hover:text-on-canvas",
          choisi
            ? "border-on-canvas text-on-canvas ring-2 ring-on-canvas/20"
            : data.complet
              ? "border-on-canvas/40 dark:border-on-canvas/24"
              : "border-dashed border-warn",
        )}
      >
        {data.complet ? (
          <Flag className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <CircleAlert className="size-3.5 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span className="truncate">{data.resume}</span>
      </button>
    </>
  );
}

// « + » posé sur un trait, entre deux blocs
function NoeudAjoutVue({ data }: NodeProps<NoeudAjout>) {
  return <MenuAjout ajout={data.insertion} precedent={data.precedent} />;
}

// Fin d'une suite : le « + » pour ajouter en bas (seul « + » d'une branche vide), et « Fin » sous une branche vide
function NoeudFinVue({ data }: NodeProps<NoeudFin>) {
  return (
    <div className="flex flex-col items-center">
      <Poignees sortie={false} />
      <MenuAjout ajout={data.insertion} precedent={data.precedent} fin />
      {data.etiquette ? <span className="texte-meta mt-2 text-on-canvas-2">Fin</span> : null}
    </div>
  );
}

const TYPES_NOEUDS = { bloc: NoeudBlocVue, objectif: NoeudObjectifVue, ajout: NoeudAjoutVue, fin: NoeudFinVue };

// ---------- Traits ----------

// Trait de la toile, coudé : neutre (3:1 sur le canevas, contour utile), parcouru à l'accent et plus épais. Une
// branche porte sa pastille « Oui » ou « Non » sous la barre de sa condition : deux pastilles neutres identiques, même sur
// le chemin parcouru (« Non » n'est pas un état désactivé, ni « Oui » une réussite).
function Trait({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps<AreteToile>) {
  const genre = data?.genre ?? "suite";
  const [chemin] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition: Position.Bottom,
    targetX,
    targetY,
    targetPosition: Position.Top,
    borderRadius: 10,
    centerY: coude(genre, sourceY, targetY),
    offset: 0,
  });
  return (
    <>
      <BaseEdge
        id={id}
        path={chemin}
        interactionWidth={0}
        className={cn("fill-none", data?.parcouru ? "stroke-canvas-accent stroke-2" : "stroke-on-canvas/55 stroke-1 dark:stroke-on-canvas/36")}
      />
      {data?.pastille ? (
        <EdgeLabelRenderer>
          <span
            aria-hidden="true"
            style={{ transform: `translate(-50%, -50%) translate(${targetX}px, ${centrePastille(sourceY)}px)` }}
            className="pointer-events-none absolute top-0 left-0 inline-flex h-6 items-center rounded-full border border-on-canvas/40 dark:border-on-canvas/24 bg-canvas-2 px-2.5 text-xs font-semibold text-on-canvas-2"
          >
            {data.pastille}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const TYPES_ARETES = { trait: Trait };

// ---------- Contenu des nœuds ----------

function MenuAjout({ ajout, precedent, fin = false }: { ajout: Insertion; precedent: string | null; fin?: boolean }) {
  const { ajouter, ajoutEnCours } = useToile();
  // Le menu se rend dans <body>, hors du canevas et de son zoom.
  const conteneur = useConteneurFenetre(undefined);
  const ou = precedent
    ? `après ${guillemets(precedent)}`
    : ajout.parentId
      ? `en tête de la branche ${ajout.branche === "OUI" ? "Oui" : "Non"}`
      : "après le déclencheur";
  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            disabled={ajoutEnCours}
            aria-label={`Ajouter une étape ${ou}`}
            // Sur la scène : carte cernée d'encre adoucie, « + » en texte de scène ; survol et menu ouvert à l'encre
            // pleine. L'accent reste au chemin parcouru.
            className={cn(
              "relative inline-flex size-7 items-center justify-center rounded-full border border-on-canvas/40 dark:border-on-canvas/24 bg-canvas-2 text-on-canvas-2 shadow-pose transition-[color,border-color] hover:border-on-canvas hover:text-on-canvas disabled:opacity-60 data-[open]:border-on-canvas data-[open]:text-on-canvas",
              // 44 px au doigt à l'écran, quel que soit le zoom de la toile (la zone est dans la vue mise à l'échelle), sans
              // dépasser le trait entre deux blocs (64 px)
              "pointer-coarse:before:absolute pointer-coarse:before:content-[''] pointer-coarse:before:[inset:min(0px,calc(50%_-_min(32px,22px_/_var(--zoom-toile,1))))]",
              fin && "size-8",
            )}
          />
        }
      >
        <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent container={conteneur} align="center" className="w-72">
        <MenuGroup>
          <MenuGroupLabel>Ajouter une étape</MenuGroupLabel>
          <MenuItem onSelect={() => ajouter(ajout, "ACTION")}>
            <MenuItemIcon>
              <Play strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            <span className="grid gap-0.5">
              <span>Action</span>
              <span className="texte-meta text-ink-3">Accès, tags, e‑mails, notes, rappels</span>
            </span>
          </MenuItem>
          <MenuItem onSelect={() => ajouter(ajout, "ATTENTE")}>
            <MenuItemIcon>
              <Hourglass strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            <span className="grid gap-0.5">
              <span>Attendre</span>
              <span className="texte-meta text-ink-3">Des heures ou des jours</span>
            </span>
          </MenuItem>
          <MenuItem onSelect={() => ajouter(ajout, "CONDITION")}>
            <MenuItemIcon>
              <Split strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            <span className="grid gap-0.5">
              <span>Condition</span>
              <span className="texte-meta text-ink-3">
                {ajout.avant ? `Si, sinon${FINE}: la suite dans ${guillemets("Oui")}` : `Si, sinon${FINE}: deux branches`}
              </span>
            </span>
          </MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}

// Un bloc : carte de scène (icône, titre, état complet ou à compléter, résumé en une phrase) ; un clic ouvre son panneau.
// Atteint par un membre : son contour prend l'accent, comme le trait qui y mène. Des membres en route sur l'étape : pastille à l'accent « 3 en cours »
// (neutre « 3 en pause » quand l'automatisation est inactive). Le bloc choisi est cerné d'encre : l'accent ne dit que
// le parcours.
function Bloc({
  cle,
  type,
  action,
  titre,
  resume,
  detail,
  complet,
  allume,
  presents,
  contexte,
  choisi,
  choisir,
  enPause,
}: DonneesBloc & { choisi: boolean; choisir: () => void; enPause: boolean }) {
  const parcours = presents
    ? `, ${formaterNombre(presents)} membre${presents > 1 ? "s" : ""} ${enPause ? "en pause" : "en cours"} sur cette étape`
    : allume
      ? type === "DECLENCHEUR"
        ? ", déjà déclenché"
        : ", déjà atteinte par des membres"
      : "";
  // « Noter sur la fiche : « … » » reprend le titre du bloc : seul ce qui suit s'écrit sous lui
  const suite = resume.startsWith(`${titre}${FINE}: `) ? resume.slice(titre.length + FINE.length + 2) : resume;
  return (
    <button
      type="button"
      data-bloc={cle}
      onClick={choisir}
      aria-pressed={choisi}
      aria-label={`${titre}${FINE}: ${suite}${complet ? "" : ", à compléter"}${parcours}${contexte ? `, ${contexte}` : ""}`}
      className={cn(
        "grid w-[292px] gap-2 rounded-lg border bg-canvas-2 px-3.5 py-3 text-left text-on-canvas shadow-repos transition-[border-color,box-shadow] hover:shadow-survol",
        choisi
          ? "border-on-canvas ring-2 ring-on-canvas/20"
          : !complet
            ? "border-dashed border-warn"
            : allume
              ? "border-canvas-accent"
              : "border-on-canvas/14 hover:border-on-canvas/30",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <PastilleEtape type={type} action={action} taille="petite" />
        <span className="surtitre min-w-0 flex-1 truncate text-on-canvas-2">{titre}</span>
        {complet ? (
          <CircleCheck className="size-4 flex-none text-success" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <span className="inline-flex flex-none items-center gap-1 text-xs font-medium text-warn-text">
            <CircleAlert className="size-3.5" strokeWidth={1.75} aria-hidden="true" />À compléter
          </span>
        )}
      </span>
      <span className="text-sm leading-snug font-medium text-pretty text-on-canvas">{suite}</span>
      {detail ? <span className="texte-meta truncate text-on-canvas-2">{detail}</span> : null}
      {presents ? (
        <span
          className={cn(
            "legende inline-flex h-6 w-fit items-center gap-1.5 rounded-full px-2.5",
            enPause ? "bg-on-canvas/10 text-on-canvas" : "bg-canvas-accent text-on-canvas-accent",
          )}
          aria-hidden="true"
        >
          {enPause ? <CirclePause className="size-3.5" strokeWidth={1.75} /> : <span className="size-1.5 rounded-full bg-current" />}
          <span>
            <span className="font-mono tabular-nums">{formaterNombre(presents)}</span> {enPause ? "en pause" : "en cours"}
          </span>
        </span>
      ) : null}
    </button>
  );
}
