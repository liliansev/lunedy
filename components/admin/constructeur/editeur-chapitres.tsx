"use client";

import { ClipboardPaste, Flag, Import, Play, Plus, Trash2 } from "lucide-react";
import { useEffect, useEffectEvent, useState, type ClipboardEvent } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerChapitres, reprendreChapitresVimeo } from "@/app/(admin)/admin/formations/chapitres-actions";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { toastAnnulable } from "@/components/ui/toast";
import { identifiantCourt } from "@/lib/identifiant";
import { moment } from "@/lib/temps";
import { lireListeChapitres, lireTimecode, MAX_CHAPITRES, type Chapitre } from "@/lib/validations/chapitres";
import { FINE, formaterNombre, guillemets, INSECABLE } from "@/lib/typographie";

type Ligne = { id: string; temps: string; titre: string };

// `stables` : identifiants tirés du rang (lignes du premier rendu, fait aussi sur le serveur quand la page fournit
// les chapitres : un identifiant au hasard y différerait du navigateur et casserait l'hydratation).
const versLignes = (chapitres: Chapitre[], stables = false): Ligne[] =>
  chapitres.map((c, i) => ({ id: stables ? `initial-${i}` : identifiantCourt(), temps: moment(c.debut), titre: c.titre }));

// Lignes lisibles rangées dans l'ordre du temps ; une ligne au temps illisible garde sa place relative.
function trier(lignes: Ligne[]) {
  const lues = lignes.map((l, i) => ({ l, i, t: lireTimecode(l.temps) }));
  if (lues.some((x) => x.t === null)) return lignes;
  const triees = [...lues].sort((a, b) => a.t! - b.t! || a.i - b.i).map((x) => x.l);
  return triees.every((l, i) => l === lignes[i]) ? lignes : triees;
}

function versChapitres(lignes: Ligne[]): Chapitre[] {
  return lignes.map((l) => ({ debut: lireTimecode(l.temps) ?? 0, titre: l.titre.trim() }));
}

// Message de la première ligne à corriger, ou null si la liste peut partir.
function probleme(lignes: Ligne[], duree: number | null) {
  if (lignes.length > MAX_CHAPITRES) return `${MAX_CHAPITRES}${INSECABLE}chapitres au plus.`;
  let precedent = -1;
  for (const [i, l] of lignes.entries()) {
    const n = i + 1;
    const t = lireTimecode(l.temps);
    if (t === null) return `le début du chapitre ${n} est illisible (exemple${FINE}: 4:12).`;
    if (!l.titre.trim()) return `le chapitre ${n} n’a pas de titre.`;
    if (i === 0 && t !== 0) return "le premier chapitre commence à 0:00.";
    if (t <= precedent) return `deux chapitres commencent à ${moment(t)}.`;
    if (duree && t >= duree) return `le chapitre ${n} commence après la fin de la vidéo (${moment(duree)}).`;
    precedent = t;
  }
  return null;
}

// Chapitres d'une leçon vidéo. Une ligne par chapitre, début en temps de la vidéo puis titre ; rangées dans l'ordre du
// temps en quittant le champ du début. Coller une liste « 0:00 Introduction » (description YouTube, notes de tournage)
// remplit tout d'un coup, dans un champ (« Coller une liste ») ou sur une ligne ; « Reprendre de Vimeo » prend les
// chapitres réglés chez Vimeo (lecture seule : l'API de Vimeo ne permet pas d'y en écrire). Les deux remplacent la
// liste, avec « Annuler ». Enregistrement automatique comme les autres éditeurs du constructeur ; une liste incomplète
// attend d'être complétée. Avec l'aperçu ouvert : « Ajouter à 1:23 » prend l'instant lu, ▶ fait lire la vidéo depuis un
// chapitre. `marquage` (feuille de chapitrage du constructeur, 2026-12-13) : « Marquer ici » (touche M) pose un
// chapitre à l'instant lu et met le curseur dans son titre ; Entrée rend la main à la vidéo (`onEntree`) au lieu
// d'ajouter une ligne.
export function EditeurChapitres({
  leconId,
  chapitres,
  version,
  dureeSecondes,
  lireTemps,
  onAller,
  onChapitres,
  marquage = false,
  vimeo = false,
  onEntree,
}: {
  leconId: string;
  chapitres: Chapitre[];
  // Données de la leçon en base telles que reçues (contrôle de version) ; absentes quand les chapitres sont relus au montage
  version?: unknown;
  dureeSecondes: number | null;
  // Instant lu par l'aperçu, ou null quand il est fermé
  lireTemps?: () => number | null;
  onAller?: (secondes: number) => void;
  // Dernière liste valide, pour les entailles de l'aperçu
  onChapitres?: (chapitres: Chapitre[]) => void;
  marquage?: boolean;
  // La leçon a une vidéo Vimeo : « Reprendre de Vimeo » est proposé
  vimeo?: boolean;
  onEntree?: () => void;
}) {
  const [initial] = useState<Ligne[]>(() => versLignes(chapitres, true));
  const valider = (lignes: Ligne[]) => probleme(lignes, dureeSecondes);
  const {
    valeur: lignes,
    changer,
    enregistrer,
    probleme: aCorriger,
  } = useSauvegardeAuto({
    cle: `chapitres:${leconId}`,
    initial,
    valider,
    nom: "les chapitres",
    version,
    envoyer: (valeur, versionEnvoyee) => enregistrerChapitres({ id: leconId, chapitres: versChapitres(valeur), version: versionEnvoyee }),
    versServeur: versChapitres,
  });
  const focaliser = useFocusApresRendu();
  // Instant de l'aperçu, relu à chaque rendu du pied (le bouton « Ajouter à … » suit la lecture à la seconde près).
  const [instant, setInstant] = useState<number | null>(null);
  // « Coller une liste » : texte du champ ouvert (null : fermé), ligne illisible signalée
  const [collage, setCollage] = useState<string | null>(null);
  const [erreurCollage, setErreurCollage] = useState<string | null>(null);
  const [lectureVimeo, setLectureVimeo] = useState(false);

  const signaler = useEffectEvent((valides: Chapitre[]) => onChapitres?.(valides));
  useEffect(() => {
    if (!probleme(lignes, dureeSecondes)) signaler(versChapitres(lignes));
  }, [lignes, dureeSecondes]);

  useEffect(() => {
    if (!lireTemps) return;
    const minuterie = setInterval(() => {
      const t = lireTemps();
      setInstant(t === null ? null : Math.floor(t));
    }, 500);
    return () => clearInterval(minuterie);
  }, [lireTemps]);

  function ajouter() {
    if (lignes.length >= MAX_CHAPITRES) return;
    const id = identifiantCourt();
    const temps = !lignes.length ? "0:00" : instant !== null ? moment(instant) : "";
    changer((avant) => trier([...avant, { id, temps, titre: "" }]));
    focaliser({ id: temps ? `chapitre-titre-${id}` : `chapitre-temps-${id}` });
  }

  // Marquer ici : un chapitre à l'instant lu, curseur dans son titre. Sur une liste vide, le début de la vidéo est posé
  // avec (le premier chapitre commence à 0:00). Un chapitre commence déjà à cette seconde : son titre prend le curseur.
  function marquer() {
    const t = lireTemps?.();
    if (t === null || t === undefined) return;
    const s = Math.floor(t);
    const existante = lignes.find((l) => lireTimecode(l.temps) === s);
    if (existante) return focaliser({ id: `chapitre-titre-${existante.id}`, fin: true });
    if (lignes.length >= MAX_CHAPITRES) return;
    const id = identifiantCourt();
    const nouvelle = { id, temps: moment(s), titre: "" };
    const ajout = !lignes.length && s > 0 ? [{ id: identifiantCourt(), temps: "0:00", titre: "Introduction" }, nouvelle] : [nouvelle];
    changer((avant) => trier([...avant, ...ajout]).slice(0, MAX_CHAPITRES));
    focaliser({ id: `chapitre-titre-${id}` });
  }

  // Touche M dans la feuille : hors des champs et des menus, sans modificateur (le lecteur ignore les touches d'une fenêtre).
  const marquerAuClavier = useEffectEvent(() => marquer());
  useEffect(() => {
    if (!marquage) return;
    const surTouche = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== "m" || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable='true'], [role=menu], [role=listbox]")) return;
      e.preventDefault();
      marquerAuClavier();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [marquage]);

  // Liste collée ou reprise de Vimeo : elle remplace les chapitres, « Annuler » rend la liste d'avant.
  function remplacer(liste: Chapitre[], message: string) {
    const avant = lignes;
    changer(versLignes(liste.slice(0, MAX_CHAPITRES)));
    toastAnnulable(message, () => changer(avant));
  }

  function appliquerCollage() {
    const liste = lireListeChapitres(collage ?? "");
    if (!liste) return setErreurCollage(`Aucune liste lisible. Une ligne par chapitre, le début puis le titre (exemple${FINE}: 4:12 Les filtres).`);
    setCollage(null);
    setErreurCollage(null);
    remplacer(liste, `${formaterNombre(liste.length)}${INSECABLE}chapitres collés.`);
  }

  async function depuisVimeo() {
    setLectureVimeo(true);
    try {
      const r = await reprendreChapitresVimeo({ id: leconId });
      if (!r.ok) return void toast.error(r.erreur);
      const n = r.donnees.length;
      remplacer(r.donnees, `${formaterNombre(n)}${INSECABLE}chapitre${n > 1 ? "s" : ""} repris de Vimeo.`);
    } catch (erreur) {
      console.error("[chapitres] lecture Vimeo", erreur);
      toast.error("Vimeo ne répond pas. Réessayez dans un instant.");
    } finally {
      setLectureVimeo(false);
    }
  }

  function supprimer(index: number) {
    const retiree = lignes[index];
    const voisine = lignes[index + 1] ?? lignes[index - 1];
    changer((avant) => avant.filter((l) => l.id !== retiree.id));
    focaliser(voisine ? { id: `chapitre-titre-${voisine.id}`, fin: true } : { id: marquage ? `marquer-chapitre-${leconId}` : `ajouter-chapitre-${leconId}` });
    if (!retiree.titre.trim()) return;
    toastAnnulable(`Chapitre ${guillemets(retiree.titre.trim())} supprimé.`, () =>
      changer((avant) => (avant.some((l) => l.id === retiree.id) ? avant : trier([...avant.slice(0, index), retiree, ...avant.slice(index)]))),
    );
  }

  // Une liste collée remplace des lignes vides, sinon s'ajoute (un même début garde le titre collé).
  function coller(e: ClipboardEvent<HTMLInputElement>) {
    const liste = lireListeChapitres(e.clipboardData.getData("text"));
    if (!liste) return;
    e.preventDefault();
    const avant = lignes;
    const vides = avant.every((l) => !l.titre.trim());
    const gardees = vides ? [] : avant.filter((l) => !liste.some((c) => c.debut === lireTimecode(l.temps)));
    changer(trier([...gardees, ...versLignes(liste)]).slice(0, MAX_CHAPITRES));
    toastAnnulable(`${liste.length}${INSECABLE}chapitres collés.`, () => changer(avant));
  }

  const plein = lignes.length >= MAX_CHAPITRES;
  return (
    <section aria-labelledby={`titre-chapitres-${leconId}`} className="grid gap-2.5">
      <div className="grid gap-0.5">
        <h2 id={`titre-chapitres-${leconId}`} className="titre-carte">
          Chapitres <span className="donnee font-normal text-ink-3">{lignes.length}</span>
        </h2>
        <p className="texte-meta max-w-texte text-ink-3">
          {marquage ? (
            <>
              {/* La touche au clavier, le bouton au doigt. */}
              <span className="pointer-coarse:hidden">
                <kbd className="font-mono">M</kbd> marque l’instant lu, puis tapez le titre
              </span>
              <span className="pointer-fine:hidden">«{FINE}Marquer ici{FINE}» retient l’instant lu, puis tapez le titre</span>
            </>
          ) : (
            <>Collez une liste {guillemets("0:00 Titre")} pour tout remplir</>
          )}
        </p>
      </div>
      {/* Outils : marquer (feuille du constructeur), coller une liste, reprendre de Vimeo */}
      <div className="flex flex-wrap items-center gap-2">
        {marquage ? (
          <Button id={`marquer-chapitre-${leconId}`} type="button" disabled={plein || instant === null} onClick={marquer} className="@max-[480px]:w-full">
            <Flag strokeWidth={1.75} aria-hidden="true" />
            Marquer ici
            {instant !== null ? (
              <span className="donnee font-normal opacity-75">
                {" "}
                · {moment(instant)}
              </span>
            ) : null}
            <kbd className="ml-1 rounded-[5px] bg-on-cta/15 px-1.5 font-mono text-[0.6875rem] leading-[18px] pointer-coarse:hidden" aria-hidden="true">
              M
            </kbd>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={collage !== null}
          onClick={() => {
            setErreurCollage(null);
            setCollage((c) => (c === null ? "" : null));
          }}
        >
          <ClipboardPaste strokeWidth={1.75} aria-hidden="true" />
          Coller une liste
        </Button>
        {vimeo ? (
          <Button type="button" variant="outline" size="sm" chargement={lectureVimeo} onClick={() => void depuisVimeo()}>
            <Import strokeWidth={1.75} aria-hidden="true" />
            Reprendre de Vimeo
          </Button>
        ) : null}
      </div>
      {collage !== null ? (
        <div className="grid gap-2 rounded-panneau border border-line bg-surface-2 p-3 dark:border-line-strong">
          <Textarea
            value={collage}
            autoFocus
            rows={5}
            spellCheck={false}
            aria-label="Liste des chapitres, une ligne par chapitre"
            aria-invalid={erreurCollage ? true : undefined}
            aria-describedby={erreurCollage ? `erreur-collage-${leconId}` : undefined}
            placeholder={"0:00 Introduction\n2:15 Les notions clés\n6:40 Un exemple commenté"}
            className="font-mono text-[0.8125rem]"
            onChange={(e) => {
              setCollage(e.target.value);
              setErreurCollage(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                appliquerCollage();
              }
            }}
          />
          {erreurCollage ? (
            <p id={`erreur-collage-${leconId}`} className="texte-meta text-error">
              {erreurCollage}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" disabled={!collage.trim()} onClick={appliquerCollage}>
              Remplacer les chapitres
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCollage(null)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : null}
      <div className="grid overflow-hidden rounded-panneau border border-line bg-surface dark:border-line-strong">
        {lignes.length ? (
          <ol className="grid gap-1 px-3 py-3 sm:px-4">
            {lignes.map((l, i) => {
              const t = lireTimecode(l.temps);
              const illisible = l.temps.trim() !== "" && t === null;
              return (
                <li
                  key={l.id}
                  className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-x-2 sm:gap-x-3 @max-[480px]:grid-cols-[70px_minmax(0,1fr)_auto] @max-[480px]:gap-x-1.5"
                >
                  <Input
                    id={`chapitre-temps-${l.id}`}
                    value={l.temps}
                    inputMode="text"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={8}
                    placeholder="0:00"
                    aria-label={`Début du chapitre ${i + 1}`}
                    aria-invalid={illisible || undefined}
                    className="font-mono text-[0.875rem] tabular-nums"
                    onChange={(e) => changer((avant) => avant.map((x) => (x.id === l.id ? { ...x, temps: e.target.value } : x)))}
                    onBlur={() => {
                      changer((avant) => trier(avant));
                      enregistrer();
                    }}
                    onPaste={coller}
                  />
                  <Input
                    id={`chapitre-titre-${l.id}`}
                    value={l.titre}
                    autoComplete="off"
                    maxLength={120}
                    placeholder="Titre du chapitre"
                    aria-label={`Titre du chapitre ${i + 1}`}
                    onChange={(e) => changer((avant) => avant.map((x) => (x.id === l.id ? { ...x, titre: e.target.value } : x)))}
                    onBlur={() => enregistrer()}
                    onPaste={coller}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        // En marquage, Entrée valide le titre et rend la main à la vidéo (M, Espace, flèches).
                        if (marquage && onEntree) {
                          enregistrer();
                          onEntree();
                        } else ajouter();
                      }
                    }}
                  />
                  <div className="flex items-center">
                    {onAller ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="@max-[480px]:hidden"
                        disabled={t === null}
                        aria-label={t === null ? `Lire le chapitre ${i + 1}` : `Lire la vidéo à partir de ${moment(t)}`}
                        onClick={() => t !== null && onAller(t)}
                      >
                        <Play strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-ink-3 hover:text-error"
                      aria-label={`Supprimer le chapitre ${i + 1}`}
                      onClick={() => supprimer(i)}
                    >
                      <Trash2 strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="px-4 py-3.5 text-sm text-ink-3">{marquage ? "Lancez la vidéo et marquez le début de chaque partie" : "Aucun chapitre pour l’instant"}</p>
        )}

        {/* En marquage, « Marquer ici » remplace l'ajout : le pied ne garde que ce qui reste à corriger. */}
        {marquage && !aCorriger ? null : (
          <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface-2 px-3 py-2.5">
            {marquage ? null : (
              <Button id={`ajouter-chapitre-${leconId}`} type="button" variant="outline" size="sm" disabled={plein} onClick={ajouter}>
                <Plus strokeWidth={1.75} aria-hidden="true" />
                {lignes.length && instant !== null ? (
                  <>
                    Ajouter à <span className="donnee">{moment(instant)}</span>
                  </>
                ) : (
                  "Ajouter un chapitre"
                )}
              </Button>
            )}
            {aCorriger ? (
              <p className="texte-meta min-w-0 text-ink-2">
                Pas encore enregistré{FINE}: {aCorriger}
              </p>
            ) : null}
          </footer>
        )}
      </div>
    </section>
  );
}
