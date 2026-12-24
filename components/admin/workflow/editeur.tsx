"use client";

import { ArrowLeft, Check, ChevronRight, CircleAlert, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { toast } from "@ui-sdk/react/toast";
import { ajouterEtapeAction, renommerAutomatisationAction } from "@/app/(admin)/admin/automatisations/actions";
import { Input } from "@/components/admin/controles";
import { ERREUR_RESEAU, FenetreSecret, InterrupteurAutomatisation, SanteAutomatisation, useRequeteMedia } from "@/components/admin/workflow/commun";
import { ExecutionsWorkflowListe } from "@/components/admin/workflow/executions";
import { citer } from "@/components/admin/workflow/format";
import { MenuAutomatisation } from "@/components/admin/workflow/liste";
import { ContenuPanneau, type Selection } from "@/components/admin/workflow/panneaux";
import { type Insertion, lireParcours, type Passage } from "@/components/admin/workflow/disposition";
import { Toile } from "@/components/admin/workflow/toile";
import { Etat } from "@/components/etat";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Resizable, ResizableHandle, ResizablePanel } from "@/components/ui/resizable";
import { useEcarterToasts } from "@/components/ui/toast";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import type { ChoixAutomatisations, WorkflowEditeur } from "@/lib/automatisations-admin";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { TypeEtape } from "@/lib/validations/automatisations";

// Éditeur d'une automatisation (/admin/automatisations/<id>) : barre du haut (fil « Automatisations / Nom », nom
// modifiable sur place, état, interrupteur refusé tant qu'elle est incomplète, menu Dupliquer et Supprimer), onglets
// « Étapes » (la toile et le panneau du bloc choisi) et « Exécutions ». Panneau : colonne à droite dès 1 100 px (les
// toasts passent à sa gauche), feuille ailleurs (par le bas au téléphone). Après chaque enregistrement, la page relit
// l'automatisation (router.refresh) : résumés et états viennent du serveur. `passages` : les exécutions groupées par étape
// atteinte, d'où la toile tire le chemin déjà parcouru (à l'accent) et les membres en route sur chaque bloc.

export function EditeurWorkflow({ workflow, choix, passages }: { workflow: WorkflowEditeur; choix: ChoixAutomatisations; passages: Passage[] }) {
  const router = useRouter();
  // Un brouillon tout neuf s'ouvre sur son déclencheur
  const [selection, setSelection] = useState<Selection | null>(workflow.declencheur.declencheur ? null : { genre: "declencheur" });
  const [secret, setSecret] = useState<string | null>(null);
  const [onglet, setOnglet] = useState("toile");
  const [ajoutEnCours, demarrerAjout] = useTransition();
  const large = useRequeteMedia("(min-width: 1100px)");
  const telephone = useRequeteMedia("(max-width: 639px)");
  const fermer = () => setSelection(null);
  const ouvert = selection !== null;
  // Panneau en ligne (colonne de droite) : les toasts passent à sa gauche, son « Enregistrer » reste visible
  const colonne = useRef<HTMLElement>(null);
  useEcarterToasts(colonne, { cote: "droite", actif: large && ouvert && onglet === "toile" });

  // Échap ferme la colonne du panneau (la feuille gère la sienne). Jamais depuis un champ (UI SDK s'en charge : Échap y
  // ferme d'abord une liste de choix), ni depuis un menu ouvert.
  useShortcut(large && ouvert ? "escape" : null, (e) => {
    if (e.target instanceof Element && e.target.closest("[role=menu], [role=listbox], [role=dialog]")) return;
    setSelection(null);
  });

  function ajouter(i: Insertion, type: TypeEtape) {
    demarrerAjout(async () => {
      try {
        const r = await ajouterEtapeAction({ automatisationId: workflow.id, parentId: i.parentId, branche: i.branche, position: i.position, type });
        if (!r.ok) return void toast.error(r.erreur);
        setSelection({ genre: "etape", id: r.donnees.id });
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const choisir = (id: string) =>
    setSelection(id === "declencheur" ? { genre: "declencheur" } : id === "objectif" ? { genre: "objectif" } : { genre: "etape", id });
  // Le premier bloc à compléter : l'avertissement de la barre y mène
  const aCompleter = workflow.etapes.find((e) => e.problemes.length)?.id ?? (workflow.objectif?.problemes.length ? "objectif" : null);
  const idChoisi = selection ? (selection.genre === "etape" ? selection.id : selection.genre) : null;
  const panneau = selection ? (
    <ContenuPanneau
      selection={selection}
      workflow={workflow}
      choix={choix}
      fermer={fermer}
      onSecret={setSecret}
      ouvrirObjectif={() => setSelection({ genre: "objectif" })}
    />
  ) : null;
  const parcours = useMemo(() => lireParcours(workflow.etapes, passages), [workflow.etapes, passages]);
  // Une seule toile pour les deux mises en page. Les blocs déplacés à la main sont tenus ici : la toile, redessinée quand la
  // page passe d'une mise en page à l'autre, les retrouve (ils ne se relisent pas du serveur après chaque déplacement).
  const [decalages, setDecalages] = useState(workflow.disposition);
  const toile = (
    <Toile
      key={workflow.id}
      workflow={workflow}
      parcours={parcours}
      selection={idChoisi}
      choisir={choisir}
      ajouter={ajouter}
      ajoutEnCours={ajoutEnCours}
      decalages={decalages}
      setDecalages={setDecalages}
    />
  );

  return (
    <main className="flex h-[calc(100dvh-60px)] min-h-[480px] flex-col min-[880px]:h-panneau">
      <BarreWorkflow
        workflow={workflow}
        completer={
          aCompleter
            ? () => {
                setOnglet("toile");
                choisir(aCompleter);
              }
            : null
        }
      />
      <Tabs value={onglet} onValueChange={(v) => v && setOnglet(v)} className="min-h-0 flex-1">
        <TabsList aria-label="Vues de l’automatisation" alignement="cadre" className="bg-surface px-2 sm:px-3">
          <TabsTab value="toile">Étapes</TabsTab>
          <TabsTab value="executions">
            Exécutions
            {/* Pas de chiffre à côté du libellé (2026-12-10, « Pas de chiffres à côté des titres ») : lecteurs d'écran seulement */}
            {workflow.executions.total ? <span className="sr-only"> ({formaterNombre(workflow.executions.total)})</span> : null}
          </TabsTab>
        </TabsList>
        <TabsPanel value="toile" className="flex min-h-0 flex-1">
          {large ? (
            // Grand écran : la toile et le panneau du bloc choisi, séparés par une poignée (largeur gardée d'une visite à l'autre)
            <Resizable autoSaveId="toile-automatisations" className="flex-1">
              <ResizablePanel id="toile" minSize="360px" className="flex">
                {toile}
              </ResizablePanel>
              {panneau ? (
                <>
                  <ResizableHandle aria-label="Redimensionner le panneau des réglages" />
                  <ResizablePanel id="reglages" defaultSize="400px" minSize="340px" maxSize="640px">
                    <aside ref={colonne} aria-label="Réglages du bloc" className="flex h-full min-h-0 flex-col bg-surface">
                      {panneau}
                    </aside>
                  </ResizablePanel>
                </>
              ) : null}
            </Resizable>
          ) : (
            toile
          )}
        </TabsPanel>
        <TabsPanel value="executions" className="min-h-0 flex-1 overflow-y-auto">
          <ExecutionsWorkflowListe id={workflow.id} compteurs={workflow.executions} />
        </TabsPanel>
      </Tabs>
      {!large ? (
        // Entre 640 et 1 100 px, feuille à droite ; au téléphone, par le bas (le côté suit la largeur en direct)
        <Drawer side={telephone ? "bottom" : "right"} open={ouvert} onOpenChange={(o) => (o ? null : fermer())}>
          <DrawerContent className="gap-0 data-[side=bottom]:max-h-[88dvh] data-[side=right]:w-[min(420px,85vw)]">
            <DrawerTitle className="sr-only">Réglages du bloc</DrawerTitle>
            <DrawerDescription className="sr-only">Le formulaire du bloc choisi sur la toile, enregistré par le bouton Enregistrer.</DrawerDescription>
            {panneau}
          </DrawerContent>
        </Drawer>
      ) : null}
      <FenetreSecret secret={secret} onFermer={() => setSecret(null)} />
    </main>
  );
}

// ---------- Barre du haut ----------

function BarreWorkflow({ workflow, completer }: { workflow: WorkflowEditeur; completer: (() => void) | null }) {
  // L'interrupteur dit seul « active » ou non (nom accessible) : plus de mot d'état à côté qui redit la même chose
  // (2026-11-13). Reste « Brouillon », qui ajoute une information ; « en pause » est dit une fois, avec le nombre de
  // membres, par SanteAutomatisation sous la barre.
  const brouillon = !workflow.active && !workflow.executions.enCours && !workflow.declencheur.declencheur && !workflow.etapes.length;
  const cite = citer(workflow);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 border-b border-line bg-surface px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <nav aria-label="Fil d’Ariane" className="flex min-w-[min(100%,15rem)] flex-1 items-center gap-1.5 text-sm">
          <Link
            href="/admin/automatisations"
            className="relative cible-tactile flex-none text-ink-3 hover:text-ink hover:underline hover:decoration-primary/35 hover:underline-offset-3"
          >
            {/* Au téléphone, une flèche : le nom de l'automatisation prend la largeur */}
            <ArrowLeft className="size-5 sm:hidden" strokeWidth={1.75} aria-hidden="true" />
            <span className="max-sm:sr-only">Automatisations</span>
          </Link>
          <ChevronRight className="size-4 flex-none text-ink-4 max-sm:hidden" strokeWidth={1.75} aria-hidden="true" />
          <h1 className="sr-only">{workflow.nom ?? workflow.libelle}</h1>
          <NomModifiable workflow={workflow} />
        </nav>
        <div className="flex flex-none items-center gap-3">
          {brouillon ? <Etat ton="creux">Brouillon</Etat> : null}
          <InterrupteurAutomatisation id={workflow.id} active={workflow.active} libelle={cite} />
          <MenuAutomatisation id={workflow.id} cite={cite} membresEnCours={workflow.executions.enCours} apres="liste" />
        </div>
      </div>
      {workflow.problemes.length ? <PourquoiInactif problemes={workflow.problemes} active={workflow.active} completer={completer} /> : null}
      <SanteAutomatisation a={workflow} />
    </div>
  );
}

// Ce qui empêche d'activer le workflow, en une ligne, détaillé dans une bulle.
// Actif mais incomplet (étape ajoutée depuis) : un membre qui atteint une étape incomplète s'arrête là.
function PourquoiInactif({ problemes, active, completer }: { problemes: string[]; active: boolean; completer: (() => void) | null }) {
  const sansAction = problemes.some((p) => /au moins une action/.test(p));
  return (
    <p className={cn("texte-meta flex min-w-0 items-start gap-x-2", active ? "text-warn-text" : "text-ink-3")}>
      <CircleAlert className="mt-0.5 size-3.5 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />
      <span>
        {active
          ? sansAction
            ? `Active mais sans action${FINE}: rien ne se passe. Ajoutez une action ou désactivez-la.`
            : `Incomplète${FINE}: `
          : `Pas encore activable${FINE}: `}
        {active && sansAction ? null : problemes[0]!.charAt(0).toLowerCase() + problemes[0]!.slice(1)}
        {completer ? (
          <>
            {" "}
            <button type="button" onClick={completer} className="lien relative inline-block cible-tactile font-medium">
              Y aller
            </button>
          </>
        ) : null}
      </span>
      {problemes.length > 1 ? (
        <Popover>
          <PopoverTrigger render={<button type="button" className="font-medium text-accent-text underline decoration-primary/35 underline-offset-3" />}>
            {problemes.length - 1} autre{problemes.length > 2 ? "s" : ""} point{problemes.length > 2 ? "s" : ""}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80">
            <ul className="grid list-disc gap-1 pl-4 text-sm text-ink-2">
              {problemes.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      ) : null}
    </p>
  );
}

// Le nom, modifiable sur place : un clic l'ouvre en champ ; Entrée ou sortie du champ enregistre, Échap annule. Vide : le
// workflow se décrit par son déclencheur.
function NomModifiable({ workflow }: { workflow: WorkflowEditeur }) {
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [valeur, setValeur] = useState(workflow.nom ?? "");
  const [enCours, demarrer] = useTransition();
  const champ = useRef<HTMLInputElement>(null);
  const annule = useRef(false);

  useEffect(() => {
    if (edition) champ.current?.select();
  }, [edition]);

  function enregistrer() {
    if (annule.current) {
      annule.current = false;
      return;
    }
    const nom = valeur.trim();
    setEdition(false);
    if (nom === (workflow.nom ?? "")) return;
    demarrer(async () => {
      try {
        const r = await renommerAutomatisationAction({ id: workflow.id, nom: nom || null });
        if (!r.ok) {
          setValeur(workflow.nom ?? "");
          return void toast.error(r.erreur);
        }
        router.refresh();
      } catch (e) {
        console.error(e);
        setValeur(workflow.nom ?? "");
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  if (edition) {
    return (
      <Input
        ref={champ}
        value={valeur}
        maxLength={80}
        onChange={(e) => setValeur(e.target.value)}
        onBlur={enregistrer}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            champ.current?.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            annule.current = true;
            setValeur(workflow.nom ?? "");
            setEdition(false);
          }
        }}
        aria-label="Nom de l’automatisation"
        placeholder={workflow.libelle}
        className="h-9 max-w-[420px] min-w-0 flex-1 text-base font-semibold"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEdition(true)}
      aria-busy={enCours || undefined}
      className="group relative cible-tactile flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-base font-semibold text-ink hover:bg-hover"
      aria-label={`Renommer l’automatisation (${workflow.nom ?? "sans nom"})`}
    >
      <span className={cn("truncate", !workflow.nom && "font-medium text-ink-3")}>{workflow.nom ?? workflow.libelle}</span>
      {enCours ? (
        <Check className="size-3.5 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Pencil className="size-3.5 flex-none text-ink-3 opacity-60 group-hover:opacity-100" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
