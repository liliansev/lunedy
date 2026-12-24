"use client";

import { ChevronsDownUp, ChevronsUpDown, Plus, Send } from "lucide-react";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "@ui-sdk/react/toast";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  ajouterModule,
  annulerPublicationLot,
  deplacerLeconVers,
  deplacerModule,
  deplacerModuleVers,
  publierLeconsPretes,
} from "@/app/(admin)/admin/formations/actions";
import { type Destination, FenetreDeplacer, type ObjetDeplace, type PlanModule } from "@/components/admin/constructeur/deplacer-vers";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { FeuilleChapitrage } from "@/components/admin/constructeur/feuille-chapitrage";
import { InspecteurLecon } from "@/components/admin/constructeur/inspecteur-lecon";
import { elementDeplace, type ModuleConstruit, ModuleConstructeur, useOrdreOptimiste } from "@/components/admin/constructeur/module-constructeur";
import { nomModule, numerosDesModules, titreNumerote } from "@/components/admin/constructeur/numero";
import { useRequeteMedia } from "@/components/admin/constructeur/use-requete-media";
import { Etat } from "@/components/etat";
import { Button } from "@/components/admin/controles";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Accordion } from "@/components/ui/accordion";
import { SortableList, SortableListItem } from "@/components/ui/sortable-list";
import { toastAnnulable, useEcarterToasts } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";
import { FINE, formaterNombre } from "@/lib/typographie";

// ——— Contexte du programme : le plan (pour « Déplacer vers… »), la publication groupée, le focus d'une ligne

type PorteeLot = { moduleId: string; nom: string } | { formationId: string; nom: null };
type ContexteProgramme = {
  plan: PlanModule[];
  ouvrirDeplacer: (objet: ObjetDeplace) => void;
  // Leçon déplacée d'un cran au bord de son module : elle passe dans le module voisin (fin du précédent, tête du suivant).
  changerDeModule: (leconId: string, moduleId: string, sens: -1 | 1) => void;
  demanderPublication: (portee: PorteeLot, nombre: number) => void;
  focaliserLigne: (cle: string) => void;
  // Panneau de la leçon (piste C, dès 1 280 px d'écran) : la leçon choisie, et si le panneau est là
  inspecteur: boolean;
  selection: string | null;
  choisir: (leconId: string | null) => void;
  // Feuille de chapitrage d'une leçon vidéo (à toute largeur)
  ouvrirChapitrage: (leconId: string) => void;
};
const Programme = createContext<ContexteProgramme | null>(null);
export function useProgramme() {
  const contexte = use(Programme);
  if (!contexte) throw new Error("useProgramme doit être utilisé dans <ListeModules>.");
  return contexte;
}

// Une leçon prête à publier : en brouillon, et rien ne lui manque (vidéo, questions, étapes, consigne).
export const prete = (l: { statut: string; aFaire: string | null }) => l.statut === "BROUILLON" && l.aFaire === null;

const FOCALISABLES = "a[href], button, textarea, input";
const visible = (el: HTMLElement) => el.getClientRects().length > 0;
// Touche du pied de programme, au dessin des touches de la palette de recherche (components/admin/recherche/recherche-admin.tsx)
const TOUCHE = "rounded-chip border border-line bg-surface-2 px-1.5 py-px font-mono text-xs text-ink-2";

function trouverLecon(modules: ModuleConstruit[], numeros: number[], id: string | null) {
  if (!id) return null;
  for (const [i, m] of modules.entries()) {
    const j = m.lecons.findIndex((l) => l.id === id);
    if (j >= 0) return { lecon: m.lecons[j]!, module: m, numeroModule: numeros[i] ?? i + 1, rang: j + 1 };
  }
  return null;
}

// Pose le focus sur la cible d'une ligne (`data-cle`) dès qu'elle est à l'écran : après un déplacement, la ligne est
// rendue de nouveau (même module) ou arrive avec la page rechargée (autre module, `dans` : « #module-<id> »), quelques
// images plus tard ; dans un autre module, on attend qu'elle y soit (l'ancienne ligne est encore là un instant).
function poserFocus(cle: string, dans = "", essais = 240) {
  requestAnimationFrame(() => {
    const cible = document.querySelector<HTMLElement>(`${dans} [data-ligne][data-cle="${cle}"] [data-cible]`);
    if (cible && visible(cible)) cible.focus();
    else if (essais > 0) poserFocus(cle, dans, essais - 1);
  });
}

// Programme du constructeur : modules repliables (une formation de 17 modules se parcourt par ses bandes), ordre et
// ajouts optimistes (le module bouge ou apparaît tout de suite, le serveur suit). `ouverts` : modules dépliés à
// l'arrivée (tous pour une petite formation, sinon celui d'où l'on revient). Modules en accordéon (plusieurs ouverts),
// modules et leçons en listes réordonnables (poignée : glisser, ou Espace puis flèches). Clavier : un seul arrêt de
// tabulation pour tout le programme (la ligne active : sa bande ou sa leçon, et ses boutons) ; ↑ et ↓ passent d'une
// ligne à l'autre, Début et Fin vont aux extrémités, Alt+↑ et Alt+↓ déplacent la ligne (une leçon au bord de son module
// passe dans le voisin), Maj+F10 ou la touche Menu ouvrent son menu. Ce parcours reste écrit ici : chaque ligne porte
// plusieurs contrôles (titre, poignée, menu), ce que ni Tree ni createRovingFocus (un élément focalisable par ligne) ni
// createGridFocus (colonnes fixes) ne couvrent. Dès 1 280 px d'écran (2026-12-13, piste B avec le panneau de la piste
// C) : la liste à gauche, le panneau de la leçon choisie à droite, collé pendant le défilement ; un clic sur une leçon
// la choisit, un second ouvre l'éditeur.
export function ListeModules({
  formationId,
  formationSlug,
  modules,
  ouverts: ouvertsInitiaux,
  formationPubliee,
}: {
  formationId: string;
  formationSlug: string;
  modules: ModuleConstruit[];
  ouverts: string[];
  formationPubliee: boolean;
}) {
  const { suivre } = useEnregistrement();
  const { affiches, deplacer, poser, revenir } = useOrdreOptimiste(modules);
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(() => new Set(ouvertsInitiaux));
  // Un module qui vient d'être ajouté s'ouvre : on y ajoute aussitôt des leçons.
  const [connus, setConnus] = useState<ReadonlySet<string>>(() => new Set(modules.map((m) => m.id)));
  const nouveaux = modules.filter((m) => !connus.has(m.id));
  if (nouveaux.length) {
    setConnus(new Set(modules.map((m) => m.id)));
    setOuverts((o) => new Set([...o, ...nouveaux.map((m) => m.id)]));
  }
  // Ajout d'un module : une bande en attente jusqu'à ce que la page rechargée montre le nouveau module.
  const [attendu, setAttendu] = useState<number | null>(null);
  // Module tout juste ajouté : son titre prend le focus, sélectionné, prêt à être remplacé.
  const [nouveau, setNouveau] = useState<string | null>(null);
  if (attendu !== null && modules.length > attendu) setAttendu(null);
  const ajoutEnCours = attendu !== null;
  const [deplace, setDeplace] = useState<ObjetDeplace | null>(null);
  const [lot, setLot] = useState<{ portee: PorteeLot; nombre: number } | null>(null);
  const [publication, setPublication] = useState(false);
  const inspecteur = useRequeteMedia("(min-width: 1280px)");
  const [selection, setSelection] = useState<string | null>(null);
  const [chapitrage, setChapitrage] = useState<string | null>(null);
  const panneau = useRef<HTMLElement>(null);
  useEcarterToasts(panneau, { cote: "droite", actif: inspecteur });

  // Retour de l'éditeur de leçon (#module-…) : le module arrive en streaming, après le défilement natif vers l'ancre.
  useEffect(() => {
    if (!window.location.hash.startsWith("#module-")) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, []);

  const lecons = modules.flatMap((m) => m.lecons);
  // Leçon du panneau, avec son module et son rang (une leçon supprimée entre-temps vide le panneau)
  // Numéros des modules, ceux que l'élève lit (numero.ts) : la bande, le panneau, les fenêtres et les messages disent le même.
  const numeros = useMemo(() => numerosDesModules(affiches), [affiches]);
  const choisie = trouverLecon(affiches, numeros, selection);

  // Échap vide le panneau ; jamais depuis un menu, une liste ou une fenêtre ouverts.
  useShortcut(inspecteur && selection ? "escape" : null, (e) => {
    if (e.target instanceof Element && e.target.closest("[role=menu], [role=listbox], [role=dialog]")) return;
    setSelection(null);
  });
  const videos = lecons.filter((l) => l.type === "VIDEO" && l.aFaire).length;
  const autres = lecons.filter((l) => l.type !== "VIDEO" && l.aFaire).length;
  const pretes = lecons.filter(prete).length;
  const toutOuvert = modules.length > 0 && modules.every((m) => ouverts.has(m.id));
  const plan = useMemo<PlanModule[]>(
    () =>
      affiches.map((m, i) => ({
        id: m.id,
        titre: m.titre,
        optionnel: m.optionnel,
        numero: numeros[i] ?? i + 1,
        lecons: m.lecons.map((l) => ({ id: l.id, titre: l.titre })),
      })),
    [affiches, numeros],
  );

  function basculer(id: string, ouvert: boolean) {
    setOuverts((o) => {
      const copie = new Set(o);
      if (ouvert) copie.add(id);
      else copie.delete(id);
      return copie;
    });
  }

  async function deplacerModuleOptimiste(id: string, sens: -1 | 1) {
    if (!deplacer(id, sens)) return;
    poserFocus(`module:${id}`);
    const r = await suivre(() => deplacerModule({ id, sens }));
    if (!r?.ok) revenir();
  }

  // Ordre posé par la poignée d'un module (glisser, ou Espace puis flèches) : le module va à sa nouvelle place, d'un coup.
  async function poserModules(ordre: string[]) {
    const deplace = elementDeplace(
      affiches.map((m) => m.id),
      ordre,
    );
    if (!deplace) return;
    poser(ordre);
    const r = await suivre(() => deplacerModuleVers({ id: deplace.id, position: deplace.position }));
    if (!r?.ok) revenir();
  }

  async function ajouter() {
    setAttendu(modules.length);
    const r = await suivre(() => ajouterModule({ formationId }));
    if (r?.ok) setNouveau(r.donnees.id);
    else setAttendu(null);
  }

  // ——— Déplacer vers…

  async function choisirDestination(destination: Destination) {
    const objet = deplace;
    setDeplace(null);
    if (!objet) return;
    if (objet.genre === "lecon" && destination.moduleId) {
      // Le module d'arrivée se déplie : la leçon y est visible, et son focus l'y suit.
      basculer(destination.moduleId, true);
      const r = await suivre(() => deplacerLeconVers({ id: objet.id, moduleId: destination.moduleId!, position: destination.position }));
      if (r?.ok) {
        const arrivee = plan.find((m) => m.id === destination.moduleId);
        toast.success(arrivee ? `Leçon déplacée dans ${nomModule(arrivee.titre, arrivee.numero, arrivee.optionnel)}.` : "Leçon déplacée.");
        poserFocus(`lecon:${objet.id}`, `#module-${destination.moduleId}`);
      }
    } else if (objet.genre === "module") {
      const r = await suivre(() => deplacerModuleVers({ id: objet.id, position: destination.position }));
      if (r?.ok) poserFocus(`module:${objet.id}`);
    }
  }

  const changerDeModule = useCallback(
    async (leconId: string, moduleId: string, sens: -1 | 1) => {
      const i = plan.findIndex((m) => m.id === moduleId);
      const voisin = plan[i + sens];
      if (!voisin) return;
      basculer(voisin.id, true);
      // Au-dessus : en dernier dans le module précédent ; au-dessous : en tête du suivant.
      const r = await suivre(() => deplacerLeconVers({ id: leconId, moduleId: voisin.id, position: sens < 0 ? voisin.lecons.length + 1 : 1 }));
      if (r?.ok) poserFocus(`lecon:${leconId}`, `#module-${voisin.id}`);
    },
    [plan, suivre],
  );

  // ——— Publication groupée

  async function confirmerPublication() {
    if (!lot) return;
    setPublication(true);
    const r = await suivre(() => publierLeconsPretes("moduleId" in lot.portee ? { moduleId: lot.portee.moduleId } : { formationId: lot.portee.formationId }));
    setPublication(false);
    setLot(null);
    if (!r?.ok) return;
    const n = r.donnees.ids.length;
    toastAnnulable(`${formaterNombre(n)} leçon${n > 1 ? "s" : ""} publiée${n > 1 ? "s" : ""}.`, () => {
      suivre(() => annulerPublicationLot(r.donnees))
        .then((retour) => {
          if (!retour?.ok) return;
          const { remises, demandees } = retour.donnees;
          if (remises === demandees) toast(`Publication annulée${FINE}: ${n > 1 ? "les leçons sont" : "la leçon est"} de nouveau en brouillon.`);
          // Une leçon supprimée ou déjà repassée en brouillon entre-temps : l'écart est dit, pas caché.
          else
            toast.warning(
              `${formaterNombre(remises)} leçon${remises > 1 ? "s" : ""} sur ${formaterNombre(demandees)} remise${remises > 1 ? "s" : ""} en brouillon.`,
              {
                description:
                  demandees - remises > 1
                    ? "Les autres avaient été supprimées ou déjà repassées en brouillon."
                    : "L’autre avait été supprimée ou déjà repassée en brouillon.",
              },
            );
        })
        .catch(console.error);
    });
  }

  // ——— Clavier : ligne active (un seul arrêt de tabulation), flèches, menu

  const racine = useRef<HTMLDivElement>(null);
  const active = useRef<string | null>(null);
  const appliquerActive = useCallback(() => {
    const lignes = [...(racine.current?.querySelectorAll<HTMLElement>("[data-ligne]") ?? [])];
    const courante = lignes.find((l) => l.dataset.cle === active.current) ?? lignes[0];
    for (const ligne of lignes) for (const el of ligne.querySelectorAll<HTMLElement>(FOCALISABLES)) el.tabIndex = ligne === courante ? 0 : -1;
  }, []);

  // Après chaque rendu, et quand une ligne apparaît (module déplié, leçon ajoutée, renommage) : un seul arrêt.
  useLayoutEffect(() => appliquerActive());
  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    let image = 0;
    const observateur = new MutationObserver(() => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(appliquerActive);
    });
    observateur.observe(el, { childList: true, subtree: true });
    return () => {
      observateur.disconnect();
      cancelAnimationFrame(image);
    };
  }, [appliquerActive]);

  function surFocus(e: React.FocusEvent<HTMLDivElement>) {
    const ligne = (e.target as HTMLElement).closest<HTMLElement>("[data-ligne]");
    if (!ligne || ligne.dataset.cle === active.current) return;
    active.current = ligne.dataset.cle ?? null;
    appliquerActive();
  }

  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    const cible = e.target as HTMLElement;
    // Un titre en cours de saisie garde ses flèches ; les fenêtres et menus sont rendus ailleurs (portails).
    if (e.defaultPrevented || cible instanceof HTMLTextAreaElement || cible instanceof HTMLInputElement) return;
    const ligne = cible.closest<HTMLElement>("[data-ligne]");
    if (!ligne) return;
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      const menu = ligne.querySelector<HTMLElement>("[data-menu]");
      if (!menu) return;
      e.preventDefault();
      menu.focus();
      menu.click();
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || !["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    const lignes = [...(racine.current?.querySelectorAll<HTMLElement>("[data-ligne]") ?? [])].filter(visible);
    const i = lignes.indexOf(ligne);
    const suivante = e.key === "Home" ? lignes[0] : e.key === "End" ? lignes.at(-1) : lignes[i + (e.key === "ArrowUp" ? -1 : 1)];
    if (!suivante) return;
    e.preventDefault();
    suivante.querySelector<HTMLElement>("[data-cible]")?.focus();
  }

  const contexte = useMemo<ContexteProgramme>(
    () => ({
      plan,
      ouvrirDeplacer: setDeplace,
      changerDeModule,
      demanderPublication: (portee, nombre) => setLot({ portee, nombre }),
      focaliserLigne: poserFocus,
      inspecteur,
      selection: inspecteur ? selection : null,
      choisir: setSelection,
      ouvrirChapitrage: setChapitrage,
    }),
    [plan, changerDeModule, inspecteur, selection],
  );

  // Un numéro (« 01 ») ne s'affiche que devant un titre qui ne se numérote pas lui-même, hors bonus. Il n'a sa colonne que
  // si tous les modules en affichent un : pour un seul titre sans numéro parmi treize (Formation n8n, 2026-12-16), elle
  // restait vide devant les douze autres.
  const numerotes = affiches.filter((m) => !m.optionnel);
  const colonneNumero = numerotes.length > 0 && numerotes.every((m) => !titreNumerote(m.titre));

  const liste = (
    <div ref={racine} onFocus={surFocus} onKeyDown={surTouche}>
      <Accordion multiple value={[...ouverts]} onValueChange={(valeurs) => setOuverts(new Set(valeurs))}>
        {/* Un bloc par module, de l'air entre deux (2026-12-06) : on voit les groupes avant de lire. */}
        <SortableList
          value={affiches.map((m) => m.id)}
          onValueChange={(ordre) => void poserModules(ordre)}
          label={(id) => affiches.find((m) => m.id === id)?.titre}
          aria-label="Modules"
          className="gap-3"
        >
          {({ order }) =>
            order.map((id) => {
              const i = affiches.findIndex((m) => m.id === id);
              const m = affiches[i];
              return m ? (
                <SortableListItem key={m.id} value={m.id} className="rounded-panneau data-moving:rounded-panneau">
                  <ModuleConstructeur
                    formationId={formationId}
                    module={m}
                    numero={numeros[i] ?? i + 1}
                    colonneNumero={colonneNumero}
                    premier={i === 0}
                    dernier={i === affiches.length - 1}
                    ouvert={ouverts.has(m.id)}
                    onOuvertChange={(ouvert) => basculer(m.id, ouvert)}
                    onDeplacer={(sens) => deplacerModuleOptimiste(m.id, sens)}
                    nouveau={nouveau === m.id}
                    onNomme={() => setNouveau(null)}
                  />
                </SortableListItem>
              ) : null;
            })
          }
        </SortableList>
      </Accordion>
    </div>
  );

  return (
    <Programme value={contexte}>
      {/* Résumé du programme, publication groupée et repli de tous les modules : posé sur la page, au-dessus des blocs */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {/* Au téléphone, le compte sur sa ligne, puis ce qui reste à faire ensemble sur la suivante. */}
        <p className="texte-meta flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-3">
          <span className="@max-[560px]:basis-full">
            <span className="donnee text-ink-2">{formaterNombre(modules.length)}</span> module{modules.length > 1 ? "s" : ""} ·{" "}
            <span className="donnee text-ink-2">{formaterNombre(lecons.length)}</span> leçon{lecons.length > 1 ? "s" : ""}
          </span>
          {videos ? (
            <Etat ton="attention">
              <span className="donnee">{formaterNombre(videos)}</span> vidéo{videos > 1 ? "s" : ""} à préparer
            </Etat>
          ) : null}
          {autres ? (
            <Etat ton="attention">
              <span className="donnee">{formaterNombre(autres)}</span> contenu{autres > 1 ? "s" : ""} à écrire
            </Etat>
          ) : null}
        </p>
        <div className="-ml-3.5 flex flex-wrap items-center gap-1">
          {pretes ? (
            <Button variant="ghost" size="sm" onClick={() => setLot({ portee: { formationId, nom: null }, nombre: pretes })}>
              <Send strokeWidth={1.75} aria-hidden="true" />
              Publier les leçons prêtes <span className="donnee">({formaterNombre(pretes)})</span>
            </Button>
          ) : null}
          {modules.length > 1 ? (
            <Button variant="ghost" size="sm" onClick={() => setOuverts(toutOuvert ? new Set() : new Set(modules.map((m) => m.id)))}>
              {toutOuvert ? <ChevronsDownUp strokeWidth={1.75} aria-hidden="true" /> : <ChevronsUpDown strokeWidth={1.75} aria-hidden="true" />}
              {toutOuvert ? "Tout replier" : "Tout déplier"}
            </Button>
          ) : null}
        </div>
      </div>

      {inspecteur ? (
        // Liste et panneau : la liste garde sa propre largeur de conteneur (grille dense dès 600 px), le panneau 360 px.
        <div className="grid grid-cols-[minmax(0,1fr)_360px] items-start gap-5">
          <div className="@container min-w-0">{liste}</div>
          <aside
            ref={panneau}
            aria-label="Leçon choisie"
            className="sticky top-[68px] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-panneau border border-line bg-surface dark:border-line-strong"
          >
            {choisie ? (
              <InspecteurLecon
                key={choisie.lecon.id}
                formationId={formationId}
                formationSlug={formationSlug}
                lecon={choisie.lecon}
                module={choisie.module}
                numeroModule={choisie.numeroModule}
                rang={choisie.rang}
                onFermer={() => {
                  setSelection(null);
                  poserFocus(`lecon:${choisie.lecon.id}`);
                }}
                onChapitrer={() => setChapitrage(choisie.lecon.id)}
              />
            ) : (
              <div className="grid gap-1.5 px-5 py-8 text-center">
                <p className="text-sm font-medium text-ink-2">Choisissez une leçon</p>
                <p className="texte-meta text-ink-3">Sa vidéo, sa publication et ses chapitres s’affichent ici. Un second clic ouvre l’éditeur.</p>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="@container">{liste}</div>
      )}

      {ajoutEnCours ? (
        <div
          className="flex animate-entree items-center gap-2.5 rounded-panneau border border-dashed border-line-strong px-bloc py-4 text-sm text-ink-3"
          aria-busy="true"
        >
          <Spinner />
          Module {affiches.length + 1}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Button variant="outline" chargement={ajoutEnCours} onClick={ajouter}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter un module
        </Button>
        {/* Raccourcis en touches (comme la palette de recherche), au pointeur fin seulement */}
        <p className="texte-meta hidden items-center gap-x-1.5 text-ink-3 pointer-fine:flex" aria-hidden="true">
          <kbd className={TOUCHE}>↑ ↓</kbd> parcourir · <kbd className={TOUCHE}>Alt ↑ ↓</kbd> déplacer · <kbd className={TOUCHE}>Maj F10</kbd> menu
        </p>
      </div>

      <FenetreDeplacer objet={deplace} plan={plan} onChoisir={(d) => void choisirDestination(d)} onFermer={() => setDeplace(null)} />

      <FeuilleChapitrage modules={affiches} leconId={chapitrage} onChanger={setChapitrage} />

      <AlertDialog open={lot !== null} onOpenChange={(ouverte) => (ouverte ? undefined : setLot(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia ton="neutre">
              <Send strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Publier {lot ? formaterNombre(lot.nombre) : ""} leçon{(lot?.nombre ?? 0) > 1 ? "s" : ""}
              {lot?.portee.nom ? ` ${lot.portee.nom}` : ""}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {formationPubliee
                ? "Les élèves qui ont accès à la formation les voient aussitôt."
                : `La formation reste en brouillon${FINE}: les élèves ne les verront qu’à sa publication.`}{" "}
              Celles à qui il manque une vidéo, des questions, des étapes ou une consigne restent en brouillon. Vous pourrez annuler juste après.
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
            <AlertDialogClose value="confirm" action={confirmerPublication} render={<Button chargement={publication} />}>
              <Send strokeWidth={1.75} aria-hidden="true" />
              Publier
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Programme>
  );
}
