"use client";

import { ArrowRight, FileText, Link2, Lock, MessageSquareText, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  startTransition,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { toast } from "@ui-sdk/react/toast";
import { useApercuActif } from "@/components/apercu/etat-client";
import { REFUS_APERCU } from "@/components/apercu/messages";
import { CelebrationDansCarte, useCelebrationDeFin } from "@/components/lecon/fin-de-module";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { Etat, type TonEtat } from "@/components/etat";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import type { DepotAffiche } from "@/lib/atelier";
import { EMAIL, FINE as NB, INSECABLE, pourcentage, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { EXTENSIONS_DEPOT, TAILLE_MAX_DEPOT } from "@/lib/lecon-bornes";
import type { DonneesAtelier } from "@/lib/validations/atelier";

type ReponseDepot = { ok: true; depot: DepotAffiche } | { ok: false; erreur: string } | null;

// Envoi du formulaire avec son avancement (un fichier de 20 Mo prend du temps) : XMLHttpRequest, seul à le donner.
function envoyerDepot(url: string, donnees: FormData, avancer: (part: number) => void) {
  return new Promise<ReponseDepot>((resoudre, rejeter) => {
    const requete = new XMLHttpRequest();
    requete.open("POST", url);
    requete.responseType = "json";
    requete.upload.onprogress = (e) => {
      if (e.lengthComputable) avancer(e.loaded / e.total);
    };
    requete.onload = () => resoudre(requete.response as ReponseDepot);
    requete.onerror = () => rejeter(new Error("Envoi interrompu"));
    requete.send(donnees);
  });
}

// « 28 octobre à 02:20 » (lib/atelier.ts) : le jour reste avec son mois et l'heure avec « à », au téléphone la ligne ne
// coupe qu'entre les deux (REGRESSION-eleve-3).
const dateDuDepot = (date: string) => date.replace(/^(\d{1,2}) /, `$1${INSECABLE}`).replace(/ à /, ` à${INSECABLE}`);

// Ce qui distingue un dépôt reçu du serveur d'un autre (nouveau dépôt, retour arrivé).
const cleDepot = (d: DepotAffiche | null) => (d ? `${d.id}:${d.statut}:${d.corrigeLe ?? ""}` : "");

// Cases « Avant de déposer » cochées, gardées pour la session de l'onglet (E-34) : un rechargement ne les perd plus.
// Indices des vérifications, en JSON ; stockage indisponible (navigation privée stricte) : gardées en mémoire tant que
// la page vit. Lu comme une source extérieure : le rendu du serveur part de rien, le navigateur reprend ensuite.
const memoire = new Map<string, string>();
const auditeurs = new Set<() => void>();
const cleVerifications = (leconId: string) => `atelier:${leconId}:verifications`;
function lireVerifications(leconId: string) {
  const cle = cleVerifications(leconId);
  try {
    return sessionStorage.getItem(cle) ?? memoire.get(cle) ?? "[]";
  } catch {
    return memoire.get(cle) ?? "[]";
  }
}
function ecrireVerifications(leconId: string, indices: ReadonlySet<number>) {
  const cle = cleVerifications(leconId);
  const valeur = JSON.stringify([...indices]);
  memoire.set(cle, valeur);
  try {
    sessionStorage.setItem(cle, valeur);
  } catch {
    // Stockage indisponible : la mémoire de la page suffit.
  }
  for (const prevenir of auditeurs) prevenir();
}
function suivreVerifications(prevenir: () => void) {
  auditeurs.add(prevenir);
  return () => {
    auditeurs.delete(prevenir);
  };
}
function useVerifications(leconId: string) {
  const brut = useSyncExternalStore(
    suivreVerifications,
    () => lireVerifications(leconId),
    () => "[]",
  );
  return useMemo((): ReadonlySet<number> => {
    try {
      const lu: unknown = JSON.parse(brut);
      return new Set(Array.isArray(lu) ? lu.filter((i): i is number => Number.isInteger(i)) : []);
    } catch {
      return new Set();
    }
  }, [brut]);
}

// Atelier, en trois parties qui partagent le dépôt de l'élève : - ConsigneAtelier (colonne du contenu) : objectif,
// étapes, vérifications ; - CarteLivrable (colonne de droite dès 1 000 px, collante sous le programme ; dans le fil du
// contenu au-dessous) : état du dépôt, formats et limite, dépôt du livrable qui valide la leçon, puis la leçon suivante
// ; - RetoursAtelier (sous la consigne) : retour de l'équipe et corrigé type, qui n'arrive dans la page qu'après un
// dépôt. Vocabulaire : « retour » pour l'avis de l'équipe, « corrigé type » pour la solution (E-32). Le dépôt suit
// celui du serveur quand la page en reçoit un autre (page gardée par Next puis rafraîchie, R-ELE-B).
type Partage = {
  leconId: string;
  depot: DepotAffiche | null;
  setDepot: Dispatch<SetStateAction<DepotAffiche | null>>;
  // L'élève remplace un dépôt existant : le formulaire revient, les vérifications se rouvrent.
  remplacer: boolean;
  setRemplacer: Dispatch<SetStateAction<boolean>>;
};

const Contexte = createContext<Partage | null>(null);

function usePartage() {
  const partage = use(Contexte);
  if (!partage) throw new Error("Les parties de l’atelier vivent dans <AtelierLecon>.");
  return partage;
}

export function AtelierLecon({ leconId, depot: depotInitial, children }: { leconId: string; depot: DepotAffiche | null; children: ReactNode }) {
  const [depot, setDepot] = useState(depotInitial);
  const [depotServeur, setDepotServeur] = useState(depotInitial);
  if (cleDepot(depotInitial) !== cleDepot(depotServeur)) {
    setDepotServeur(depotInitial);
    setDepot(depotInitial);
  }
  const [remplacer, setRemplacer] = useState(false);
  const valeur = useMemo(() => ({ leconId, depot, setDepot, remplacer, setRemplacer }), [leconId, depot, remplacer]);
  return <Contexte value={valeur}>{children}</Contexte>;
}

// Objectif, étapes et vérifications « Avant de déposer » (cochées et figées une fois le livrable déposé). L'objectif ouvre
// la consigne en une phrase (« Objectif : … ») : plus de surtitre au-dessus, ni de durée, que la scène et le programme
// disent déjà (2026-11-13).
export function ConsigneAtelier({ atelier }: { atelier: Pick<DonneesAtelier, "objectif" | "etapes" | "verifications"> }) {
  const { leconId, depot, remplacer } = usePartage();
  const ids = useId();
  const verifiees = useVerifications(leconId);
  const verifie = Boolean(depot) && !remplacer;

  return (
    <div className="grid max-w-lecon gap-6">
      <p className="rounded-lg border border-line bg-surface-2 px-[18px] py-4 text-ink">
        <b className="font-semibold">Objectif{NB}:</b> {typographie(atelier.objectif)}
      </p>

      <section aria-labelledby={`${ids}-etapes`} className="grid gap-2.5">
        <h2 id={`${ids}-etapes`} className="titre-carte">
          Étapes
        </h2>
        <ol className="grid list-decimal gap-2 pl-[1.4em] text-ink-2">
          {atelier.etapes.map((e, i) => (
            <li key={i}>{typographie(e)}</li>
          ))}
        </ol>
      </section>

      {atelier.verifications.length ? (
        <section aria-labelledby={`${ids}-verif`} className="grid gap-1">
          <h2 id={`${ids}-verif`} className="titre-carte mb-1.5">
            Avant de déposer, vérifiez
          </h2>
          {atelier.verifications.map((v, i) => (
            <label
              key={i}
              className={cn("grid grid-cols-[18px_minmax(0,1fr)] items-start gap-3 border-t border-line py-2.5 text-[0.9375rem]", !verifie && "cursor-pointer")}
            >
              <Checkbox
                className="mt-0.5"
                // Une fois le livrable déposé, les vérifications sont faites : cochées et figées, en lecture seule (et non
                // désactivées, qui les grisait comme des cases hors d'usage, 2026-11-13).
                checked={verifie || verifiees.has(i)}
                readOnly={verifie}
                onCheckedChange={(c) => {
                  const suivant = new Set(verifiees);
                  if (c === true) suivant.add(i);
                  else suivant.delete(i);
                  ecrireVerifications(leconId, suivant);
                }}
              />
              {/* Cochée, la vérification garde son encre : la case suffit, et la liste se relit encore après le dépôt. */}
              <span>{typographie(v)}</span>
            </label>
          ))}
        </section>
      ) : null}
    </div>
  );
}

// Livrable attendu, saisi par l'admin (« le plan d’entretien en PDF ») : il ouvre une ligne, donc une majuscule à l'affichage.
const majuscule = (texte: string) => texte.charAt(0).toLocaleUpperCase("fr-FR") + texte.slice(1);

// Où en est le dépôt : à déposer, puis déposé et en correction (un dépôt attend le retour de l'équipe), puis corrigé.
// Un nouveau dépôt après un retour repart en correction.
const ETAPES_DEPOT = ["Déposé", "En correction", "Corrigé"] as const;
const AUCUN_FICHIER: File[] = [];

function etatDuDepot(depot: DepotAffiche | null): { ton: TonEtat; libelle: string; atteinte: number } {
  if (!depot) return { ton: "creux", libelle: "À déposer", atteinte: -1 };
  if (depot.statut === "CORRIGE") return { ton: "succes", libelle: "Corrigé", atteinte: 2 };
  return { ton: "attention", libelle: "En correction", atteinte: 1 };
}

// Ce qui suit l'atelier, au pied de la carte : la leçon suivante (principale une fois le livrable déposé), sa date
// d'ouverture si son module est fermé, ou le retour au programme après la dernière leçon.
export type SuiteAtelier = { lienSuivante: string | null; suivanteOuvreLe: string | null; lienProgramme: string | null };

// Carte « Votre livrable » : titre, livrable attendu et état du dépôt en tête, frise des trois étapes tant que le
// livrable n'est pas corrigé (corrigé, l'état seul suffit, 2026-11-13), puis le dépôt existant (fichier ou lien, date,
// « Remplacer ») ou le formulaire (zone de dépôt avec les formats et la limite de 20 Mo, lien, mot pour l'équipe). La
// leçon suivante vient après le dépôt. Plus de lien « Voir le retour de l'équipe » : le retour est sous la consigne, à
// côté sur ordinateur et avant la carte au téléphone.
export function CarteLivrable({
  livrable,
  suite,
  terminee,
  programme,
}: {
  livrable: string | null;
  suite: SuiteAtelier;
  // Leçon terminée à l'ouverture de la page, et adresse de la formation : pour la célébration de fin de module
  terminee: boolean;
  programme: string;
}) {
  const router = useRouter();
  const suivi = useSuiviLecons();
  const { leconId, depot, setDepot, remplacer, setRemplacer } = usePartage();
  const celebration = useCelebrationDeFin(leconId, terminee, programme);
  const ids = useId();
  const [fichier, setFichier] = useState<File | null>(null);
  const [lien, setLien] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [avancement, setAvancement] = useState(0);
  // Admin en aperçu (lib/apercu.ts) : pas de dépôt ; le serveur refuse aussi.
  const enApercu = useApercuActif();
  const entree = useRef<HTMLButtonElement>(null);
  const titreDepot = useRef<HTMLHeadingElement>(null);
  const boutonRemplacer = useRef<HTMLButtonElement>(null);
  // Les boutons qui disparaissent (Remplacer, le formulaire envoyé) rendent le focus à un élément stable.
  const aFocaliser = useRef<"titre" | "fichier" | "remplacer" | null>(null);
  useEffect(() => {
    const cible = aFocaliser.current;
    if (!cible) return;
    aFocaliser.current = null;
    (cible === "titre" ? titreDepot.current : cible === "fichier" ? entree.current : boutonRemplacer.current)?.focus();
  });
  const formulaireVisible = !depot || remplacer;
  const etat = etatDuDepot(depot);

  function choisir(f: File | null) {
    setErreur(null);
    if (!f) return setFichier(null);
    const extension = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!EXTENSIONS_DEPOT.includes(extension)) return setErreur(`Format non accepté. Formats possibles${NB}: ${EXTENSIONS_DEPOT.join(", ")}.`);
    if (f.size > TAILLE_MAX_DEPOT) return setErreur(`Fichier trop lourd${NB}: 20${INSECABLE}Mo au plus.`);
    setFichier(f);
  }

  async function deposer() {
    if (envoi) return;
    if (enApercu) return setErreur(REFUS_APERCU.depot);
    if (!fichier && !lien.trim()) {
      setErreur("Joignez un fichier ou collez un lien vers votre livrable.");
      entree.current?.focus();
      return;
    }
    setEnvoi(true);
    setAvancement(0);
    setErreur(null);
    try {
      const donnees = new FormData();
      if (fichier) donnees.set("fichier", fichier);
      donnees.set("lien", lien.trim());
      donnees.set("message", message.trim());
      const r = await envoyerDepot(`/api/ateliers/${leconId}/depot`, donnees, setAvancement);
      if (!r || !r.ok) return setErreur(r && !r.ok ? r.erreur : "Votre livrable n’a pas été déposé. Réessayez dans un instant.");
      setDepot(r.depot);
      setRemplacer(false);
      aFocaliser.current = "titre";
      setFichier(null);
      setLien("");
      setMessage("");
      // Le dépôt valide la leçon : le fil bascule tout de suite.
      suivi?.marquer(leconId, true);
      toast.success(`Livrable déposé${NB}: la leçon est validée et le corrigé type est ouvert.`);
      // Le corrigé type et la progression arrivent du serveur.
      startTransition(() => router.refresh());
    } catch (e) {
      console.error(e);
      setErreur("Votre livrable n’a pas été déposé. Vérifiez votre connexion puis réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <section
      aria-labelledby={`${ids}-titre`}
      className="grid min-w-0 gap-4 rounded-carte border border-line bg-surface p-[18px] shadow-repos @min-[1000px]:max-h-[calc(100dvh-32px)] @min-[1000px]:overflow-y-auto @min-[1000px]:overscroll-contain"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
        <h2 ref={titreDepot} tabIndex={-1} id={`${ids}-titre`} className="titre-carte outline-none">
          Votre livrable
        </h2>
        <Etat ton={etat.ton} className="pt-px">
          {etat.libelle}
        </Etat>
        {livrable ? (
          <p className="col-span-full texte-meta inline-flex items-start gap-1.5 text-ink-2">
            <FileText className="mt-px size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            {typographie(majuscule(livrable))}
          </p>
        ) : null}
      </div>

      {etat.atteinte === ETAPES_DEPOT.length - 1 ? null : (
        <ol className="grid grid-cols-3 gap-1.5" aria-label="Avancement du livrable">
          {ETAPES_DEPOT.map((nom, i) => {
            const faite = i < etat.atteinte || (i === etat.atteinte && i === ETAPES_DEPOT.length - 1);
            const courante = i === etat.atteinte && !faite;
            return (
              <li key={nom} className="grid gap-1.5">
                <span className={cn("h-1 rounded-full", faite ? "bg-primary" : courante ? "bg-primary/35" : "bg-sunken dark:bg-ink/20")} aria-hidden="true" />
                <span className={cn("legende", faite || courante ? "text-ink" : "text-ink-3", courante && "font-semibold")}>
                  {nom}
                  <span className="sr-only">{faite ? ", fait" : courante ? ", en cours" : ", à venir"}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {depot && !remplacer ? (
        <div className="grid gap-2">
          <div className="grid grid-cols-[34px_minmax(0,1fr)] items-center gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
            <span className="grid size-[34px] place-items-center rounded-sm bg-surface text-ink-2" aria-hidden="true">
              {depot.fichier ? <FileText className="size-[18px]" strokeWidth={1.75} /> : <Link2 className="size-[18px]" strokeWidth={1.75} />}
            </span>
            <div className="grid min-w-0 gap-0.5">
              {depot.fichier ? (
                <a
                  href={`/api/ateliers/depots/${depot.id}/fichier`}
                  className="truncate text-[0.9375rem] font-semibold transition-colors hover:text-accent-text"
                >
                  {depot.fichier}
                </a>
              ) : null}
              {depot.lien ? (
                <a
                  href={depot.lien}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className={cn(
                    "truncate transition-colors hover:text-accent-text",
                    depot.fichier ? "texte-meta text-ink-2" : "text-[0.9375rem] font-semibold",
                  )}
                >
                  {depot.lien}
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
              ) : null}
              <span className="texte-meta text-ink-3">Déposé le {dateDuDepot(depot.date)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="texte-meta min-w-0 flex-1 text-ink-3">
              {depot.statut === "CORRIGE" ? null : `Vous recevrez un ${EMAIL} quand l’équipe vous aura fait un retour.`}
            </p>
            <Button
              ref={boutonRemplacer}
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2"
              onClick={() => {
                aFocaliser.current = "fichier";
                setRemplacer(true);
              }}
            >
              Remplacer
            </Button>
          </div>
          {depot.message ? <p className="text-sm whitespace-pre-line text-ink-2">{typographie(depot.message)}</p> : null}
        </div>
      ) : null}

      {formulaireVisible ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            deposer().catch(console.error);
          }}
          className="grid gap-3"
        >
          <FileInput
            accept={EXTENSIONS_DEPOT.map((e) => `.${e}`).join(",")}
            value={fichier ? [fichier] : AUCUN_FICHIER}
            onValueChange={(fichiers, details) => choisir(details.added[0] ?? fichiers[0] ?? null)}
            // Un format refusé passe aussi par `choisir`, qui dit pourquoi.
            onReject={(rejetes) => choisir(rejetes[0]?.file ?? null)}
            announcement={() => null}
          >
            {/* Toute la zone ouvre le choix du fichier : le bouton la recouvre, invisible, et porte le focus. */}
            <FileInputDropzone
              className={cn(
                "trame-brume relative grid justify-items-center gap-1.5 rounded-lg border-[1.5px] border-dashed border-line-strong bg-transparent bg-size-[14px_14px] px-4 py-4 text-center text-sm text-ink-2 transition-[border-color,background-color] duree-carte hover:border-control has-[:focus-visible]:border-primary has-[:focus-visible]:shadow-[0_0_0_3px_var(--focus-ring)]",
                "data-[dragging]:border-primary data-[dragging]:bg-accent-soft data-[dragging]:hover:border-primary data-[drag-reject]:border-primary data-[drag-reject]:bg-accent-soft",
              )}
            >
              <span className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-accent-text shadow-repos" aria-hidden="true">
                <Upload className="size-[18px]" strokeWidth={1.75} />
              </span>
              {/* Deux lignes au plus pour le nom et pour l'aide : texte équilibré, « 20 Mo au plus » insécable, coupé
                  au-delà. */}
              <b id={`${ids}-fichier`} className="line-clamp-2 text-[0.9375rem] font-semibold text-balance [overflow-wrap:anywhere] text-ink">
                {fichier ? fichier.name : "Choisissez ou glissez votre fichier"}
              </b>
              <span id={`${ids}-fichier-aide`} className="texte-meta line-clamp-2 text-balance text-ink-3">
                {fichier
                  ? `${Math.max(1, Math.round(fichier.size / 1024))}${INSECABLE}Ko · cliquez pour en choisir un autre`
                  : `JSON, ZIP, PDF, image ou texte, 20${INSECABLE}Mo${INSECABLE}au${INSECABLE}plus`}
              </span>
              <FileInputTrigger
                ref={entree}
                variant="ghost"
                aria-labelledby={`${ids}-fichier`}
                aria-describedby={[`${ids}-fichier-aide`, erreur ? `${ids}-erreur` : null].filter(Boolean).join(" ")}
                className="absolute inset-0 h-auto w-auto cursor-pointer rounded-lg opacity-0"
              />
            </FileInputDropzone>
          </FileInput>
          <div className="grid gap-1.5">
            <label htmlFor={`${ids}-lien`} className="texte-meta font-semibold">
              Ou un lien (document partagé, page web…)
            </label>
            <Input
              id={`${ids}-lien`}
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="Collez le lien"
              value={lien}
              aria-describedby={erreur ? `${ids}-erreur` : undefined}
              onChange={(e) => {
                setLien(e.target.value);
                setErreur(null);
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${ids}-message`} className="texte-meta font-semibold">
              Un mot pour l’équipe (facultatif)
            </label>
            <Textarea id={`${ids}-message`} rows={2} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          {erreur ? (
            <p id={`${ids}-erreur`} role="alert" className="texte-meta text-error">
              {erreur}
            </p>
          ) : null}
          {envoi && fichier ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5">
              <Progress value={avancement * 100} aria-label="Envoi du fichier">
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
              <span className="donnee text-xs text-ink-2">{pourcentage(avancement * 100)}</span>
            </div>
          ) : null}
          {remplacer ? <p className="texte-meta text-ink-3">Votre nouveau livrable remplace l’ancien. Le retour déjà reçu reste visible.</p> : null}
          {enApercu ? <p className="texte-meta text-ink-3">{REFUS_APERCU.depot}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" chargement={envoi} disabled={enApercu}>
              <Upload strokeWidth={1.75} aria-hidden="true" />
              {envoi ? "Envoi…" : "Déposer mon livrable"}
            </Button>
            {remplacer ? (
              <Button
                type="button"
                variant="ghost"
                disabled={envoi}
                onClick={() => {
                  aFocaliser.current = "remplacer";
                  setRemplacer(false);
                }}
              >
                Annuler
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* Pendant un remplacement, le formulaire a déjà son action principale : la suite attend le nouveau dépôt. */}
      {remplacer ? null : celebration ? (
        <CelebrationDansCarte celebration={celebration} programme={programme} />
      ) : (
        <SuiteDeLAtelier suite={suite} depose={Boolean(depot)} />
      )}
    </section>
  );
}

function SuiteDeLAtelier({ suite, depose }: { suite: SuiteAtelier; depose: boolean }) {
  const { lienSuivante, suivanteOuvreLe, lienProgramme } = suite;
  if (!lienSuivante && !suivanteOuvreLe && !lienProgramme) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4">
      {lienSuivante ? (
        <Link href={lienSuivante} className={buttonVariants({ variant: depose ? "default" : "outline" })}>
          Leçon suivante
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : suivanteOuvreLe ? (
        <>
          <Button variant="outline" disabled>
            Leçon suivante
            <ArrowRight strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <span className="texte-meta text-ink-3">S’ouvre le {suivanteOuvreLe}</span>
        </>
      ) : lienProgramme ? (
        <Link href={lienProgramme} className={buttonVariants({ variant: "outline" })}>
          Revenir au programme
        </Link>
      ) : null}
    </div>
  );
}

// Retour de l'équipe (dans la grammaire des commentaires : pastille, titre, date ; sans chip « Équipe », que le titre dit
// déjà, 2026-11-13) et corrigé type, ouvert après un dépôt ; avant, une ligne dit qu'il s'ouvrira. `correctionTitree` :
// le corrigé s'ouvre sur son propre intertitre, le titre « Corrigé type » ne reste que pour les lecteurs d'écran.
export function RetoursAtelier({ correction, correctionTitree = false }: { correction: ReactNode | null; correctionTitree?: boolean }) {
  const { depot } = usePartage();
  const ids = useId();
  if (!depot?.correction && !correction && depot) return null;
  return (
    <div className="grid max-w-lecon gap-6">
      {depot?.correction ? (
        <section aria-labelledby={`${ids}-retour`} className="grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 border-t border-line pt-4">
          <span className="grid size-7 place-items-center rounded-full bg-marque-voile text-marque-texte" aria-hidden="true">
            <MessageSquareText className="size-3.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 id={`${ids}-retour`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <span className="font-semibold">{depot.retourPrecedent ? "Retour de l’équipe sur votre livrable précédent" : "Retour de l’équipe"}</span>
              {depot.corrigeLe ? <span className="texte-meta font-normal text-ink-3">{depot.corrigeLe}</span> : null}
            </h2>
            <p className="mt-1 text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{typographie(depot.correction)}</p>
          </div>
        </section>
      ) : null}

      {correction ? (
        <section
          aria-labelledby={`${ids}-corrige`}
          className="grid gap-3 rounded-lg border border-primary/40 bg-[color-mix(in_srgb,var(--accent-soft)_50%,var(--surface))] px-4 py-3.5"
        >
          <h2 id={`${ids}-corrige`} className={correctionTitree ? "sr-only" : "titre-carte"}>
            Corrigé type
          </h2>
          {correction}
        </section>
      ) : !depot ? (
        <p className="flex items-center gap-2.5 rounded-lg border border-dashed border-line-strong px-3.5 py-3 text-[0.9375rem] text-ink-3">
          <Lock className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          Le corrigé type s’ouvre une fois votre livrable déposé.
        </p>
      ) : null}
    </div>
  );
}
