"use client";

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import { toast } from "@ui-sdk/react/toast";
import { publierCommentaire, restaurerCommentaire, supprimerCommentaire } from "@/app/(eleve)/formations/commentaires";
import { useApercuActif } from "@/components/apercu/etat-client";
import { REFUS_APERCU } from "@/components/apercu/messages";
import { ApercuCaptures, BoutonCapture, useCaptures, ZoneCaptures } from "@/components/lecon/commentaires/captures-a-joindre";
import { VignettesCaptures } from "@/components/lecon/commentaires/vignettes-captures";
import { lecteurDeLaPage } from "@/components/lecon/lecteur-de-la-page";
import { useCompteOnglet } from "@/components/lecon/onglets-lecon";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toastAnnulable } from "@/components/ui/toast";
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuInput,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  type TriggerMenuDataItem,
} from "@/components/ui/trigger-menu";
import type { CommentaireAffiche, Personne } from "@/lib/commentaires";
import { initiales } from "@/lib/initiales";
import { moment } from "@/lib/temps";
import { EMAIL, FINE as NB, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { FORMATS_IMAGE, MAX_COMMENTAIRE, MAX_IMAGES_PAR_MESSAGE, motifMentions } from "@/lib/lecon-bornes";

const ERREUR_RESEAU = "Le message n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.";
const PROVISOIRE = "envoi-";

type Affiche = CommentaireAffiche & { enAttente?: boolean };

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const parDate = (a: Affiche, b: Affiche) => a.date.localeCompare(b.date);
const recopier = (champ: HTMLTextAreaElement, texte: string) => {
  if (champ.value !== texte) champ.value = texte;
};

// Fil reçu du serveur, avec les messages encore en cours d'envoi de l'écran (questions et réponses provisoires).
function fusionner(serveur: CommentaireAffiche[], local: Affiche[]): Affiche[] {
  const provisoire = (c: Affiche) => c.id.startsWith(PROVISOIRE);
  const reponses = new Map(local.map((q) => [q.id, q.reponses.filter(provisoire)] as const));
  return [
    ...local.filter(provisoire),
    ...serveur.map((q) => {
      const enAttente = reponses.get(q.id);
      return enAttente?.length ? { ...q, reponses: [...q.reponses, ...enAttente] } : q;
    }),
  ];
}

// Moment courant de la vidéo, dans son propre petit composant : la lecture (quatre fois par seconde) ne redessine
// que ce texte, pas tout le fil de commentaires (F-48).
function MomentCourant({ depuis }: { depuis: RefObject<HTMLElement | null> }) {
  const [secondes, setSecondes] = useState(0);
  useEffect(() => {
    const video = lecteurDeLaPage(depuis.current);
    if (!video) return;
    const suivre = () => setSecondes(Math.floor(video.currentTime));
    suivre();
    video.addEventListener("timeupdate", suivre);
    return () => video.removeEventListener("timeupdate", suivre);
  }, [depuis]);
  return <span className="donnee text-ink">{moment(secondes)}</span>;
}

// Texte d'un commentaire : retours à la ligne gardés, espaces fines avant « ? ! ; : », mentions en encre pétrole
// (celles enregistrées à la publication, et toute personne connue de la leçon, vous compris), liens https cliquables.
export function TexteCommentaire({ texte, noms }: { texte: string; noms: string[] }) {
  const motifs = [motifMentions(noms), "https?://[^\\s<>()]+[^\\s<>().,;:!?»]"].filter(Boolean);
  const morceaux = texte.split(new RegExp(`(${motifs.join("|")})`, "gu"));
  return (
    <p className="mt-1 text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
      {morceaux.map((m, i) =>
        i % 2 === 0 ? (
          <Fragment key={i}>{typographie(m)}</Fragment>
        ) : m.startsWith("@") ? (
          <span key={i} className="font-semibold text-accent-text">
            {m}
          </span>
        ) : (
          <a key={i} href={m} target="_blank" rel="noopener noreferrer nofollow ugc" className="lien">
            {m}
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        ),
      )}
    </p>
  );
}

function Commentaire({
  c,
  noms,
  nouveau,
  enfant,
  onRepondre,
  onSupprimer,
  children,
}: {
  c: Affiche;
  noms: string[];
  nouveau: string | null;
  enfant?: boolean;
  onRepondre: (c: Affiche, parDoigt: boolean) => void;
  onSupprimer: (c: Affiche) => void;
  children?: ReactNode;
}) {
  const action = "relative cible-tactile min-h-6 texte-meta transition-colors";
  return (
    <li
      id={`commentaire-${c.id}`}
      aria-busy={c.enAttente || undefined}
      className={cn(
        "grid scroll-mt-24 grid-cols-[28px_minmax(0,1fr)] gap-2.5 rounded-md transition-opacity",
        // Filet en pseudo-élément : un `border-t` suivait les coins arrondis de la ligne (gardés pour l'éclairage) et se courbait aux deux bouts.
        !enfant && "relative py-3.5 before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-line first:before:hidden",
        c.enAttente && "opacity-60",
        // Juste publié, ou ouvert depuis un lien (#commentaire-…)
        (nouveau === c.id ? "animate-eclairer" : "target:animate-eclairer") + " motion-reduce:animate-none",
      )}
    >
      <Avatar size="sm" aria-hidden="true">
        <AvatarFallback>{initiales(c.auteur.nom)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <span className="font-semibold">{c.auteur.nom}</span>
          {c.equipe ? <Badge variant="equipe">Équipe</Badge> : null}
          {c.enAttente ? (
            <span className="texte-meta text-ink-3">Envoi…</span>
          ) : (
            <time dateTime={c.date} className="texte-meta text-ink-3">
              {c.quand}
            </time>
          )}
        </div>
        {c.supprime ? (
          <p className="mt-1 text-sm text-ink-3">{enfant ? "Réponse supprimée" : "Question supprimée"}</p>
        ) : (
          <TexteCommentaire texte={c.texte} noms={[...noms, ...(c.mentions ?? [])]} />
        )}
        {!c.supprime && c.images.length ? <VignettesCaptures images={c.images} auteur={c.auteur.nom} className="mt-2" /> : null}
        {!c.supprime && !c.enAttente ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {c.secondes !== null ? (
              <Badge
                variant="timecode"
                className="overflow-visible"
                render={
                  <button
                    type="button"
                    className="relative cible-tactile"
                    aria-label={`Aller à ${moment(c.secondes)} dans la vidéo`}
                    onClick={(e) => {
                      const video = lecteurDeLaPage(e.currentTarget);
                      if (!video) return;
                      video.currentTime = c.secondes!;
                      video.play().catch(() => undefined);
                      video.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
                    }}
                  />
                }
              >
                {moment(c.secondes)}
              </Badge>
            ) : null}
            <button
              type="button"
              onClick={(e) => {
                // Au doigt, le champ de réponse ne prend pas le focus (le clavier d'iOS s'ouvrirait sans qu'on l'ait demandé).
                const type = (e.nativeEvent as Partial<PointerEvent>).pointerType;
                onRepondre(c, type ? type === "touch" : matchMedia("(pointer: coarse)").matches);
              }}
              aria-label={`Répondre à ${c.auteur.nom}`}
              className={cn(
                action,
                "font-medium text-accent-text underline decoration-primary/35 decoration-[1.5px] underline-offset-3 hover:decoration-primary",
              )}
            >
              Répondre
            </button>
            {c.peutSupprimer ? (
              <button
                type="button"
                onClick={() => onSupprimer(c)}
                aria-label={`Supprimer ${enfant ? "la réponse" : "la question"} de ${c.auteur.nom}`}
                className={cn(action, "text-ink-3 hover:text-error")}
              >
                Supprimer
              </button>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </li>
  );
}

// Vidéo de la page lue pendant cette visite : le lien au moment de la vidéo n'est proposé coché qu'à partir de là
// (avant, le moment affiché n'est que la reprise enregistrée, pas ce que l'élève regarde).
function useVideoLue(depuis: RefObject<HTMLElement | null>, actif: boolean) {
  const [lue, setLue] = useState(false);
  useEffect(() => {
    if (!actif) return;
    const video = lecteurDeLaPage(depuis.current);
    if (!video) return;
    const surLecture = () => setLue(true);
    video.addEventListener("playing", surLecture);
    return () => video.removeEventListener("playing", surLecture);
  }, [depuis, actif]);
  return lue;
}

type Captures = ReturnType<typeof useCaptures>;

// Champ d'un message (question ou réponse), contrôlé par le fil : texte, mentions @ (liste sous le champ, flèches,
// Entrée), captures (bouton, collage, glisser-déposer), Cmd + Entrée pour publier. `focusAuMontage` : le champ (clavier,
// souris) ou le cadre seul (au doigt, pour ne pas ouvrir le clavier d'iOS sans demande) ; `annuler` : Échap et le
// bouton « Annuler » referment une réponse. `repliable` (champ d'une question, 2026-11-13) : au repos, une ligne, comme le
// champ des notes ; il se déplie au focus (ou dès qu'il a du texte, une capture, une erreur) et montre alors l'option,
// la capture et « Publier ». `placeholderDeplie` remplace le texte indicatif une fois déplié. « Publier » n'est en
// principal qu'avec du texte : avant, le bouton noir de la page reste « Leçon suivante ».
function Composeur({
  libelle,
  libelleVisible = true,
  placeholder,
  placeholderDeplie,
  repliable = false,
  texte,
  setTexte,
  erreur,
  setErreur,
  captures,
  personnes,
  enCours,
  enApercu,
  boutonPublier,
  publier,
  annuler,
  options,
  champ,
  focusAuMontage = null,
  capturesEnIcone = false,
  className,
}: {
  libelle: string;
  libelleVisible?: boolean;
  placeholder: string;
  placeholderDeplie?: string;
  repliable?: boolean;
  texte: string;
  setTexte: Dispatch<SetStateAction<string>>;
  erreur: string | null;
  setErreur: (erreur: string | null) => void;
  captures: Captures;
  personnes: Personne[];
  enCours: boolean;
  enApercu: boolean;
  boutonPublier: string;
  publier: () => void;
  annuler?: () => void;
  options?: ReactNode;
  champ: RefObject<HTMLTextAreaElement | null>;
  focusAuMontage?: "champ" | "cadre" | null;
  capturesEnIcone?: boolean;
  className?: string;
}) {
  const ids = useId();
  const cadre = useRef<HTMLFormElement>(null);
  const { captures: jointes, erreur: erreurCapture, ajouter, retirer } = captures;
  // Ouverture d'une réponse : le champ, curseur au bout (après « @Nom »), ou le cadre au doigt.
  const [focusDemande] = useState(focusAuMontage);
  useEffect(() => {
    if (focusDemande === "champ") {
      const el = champ.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
      el?.scrollIntoView({ block: "nearest" });
    } else if (focusDemande === "cadre") {
      cadre.current?.focus();
      cadre.current?.scrollIntoView({ block: "nearest" });
    }
  }, [focusDemande, champ]);

  // Mentions : la liste s'ouvre sur « @ » suivi de quelques lettres, prises au début d'un mot du nom, sans accents.
  const [mentionOuverte, setMentionOuverte] = useState(false);
  const mentionnables = personnes.map((p) => ({ value: p.id, label: p.nom }));
  const parPersonne = new Map(personnes.map((p) => [p.id, p] as const));
  // Bêta UI SDK : l'événement input qui ouvre la liste (« @ ») n'arrive pas jusqu'à React, qui remettrait l'ancien texte
  // dans un champ contrôlé (le « @ » disparaîtrait). Le champ garde donc sa valeur ; l'état la suit par un écouteur posé
  // sur le champ, et un texte posé par l'écran (réponse « @Nom », champ vidé après l'envoi) lui est recopié.
  useEffect(() => {
    const el = champ.current;
    if (!el) return;
    const suivre = () => {
      setTexte(el.value);
      setErreur(null);
    };
    el.addEventListener("input", suivre);
    return () => el.removeEventListener("input", suivre);
  }, [champ, setTexte, setErreur]);
  useLayoutEffect(() => {
    if (champ.current) recopier(champ.current, texte);
  }, [champ, texte]);

  const idErreur = `${ids}-erreur`;
  const idAideCaptures = `${ids}-aide-captures`;

  // Repli : le focus quitte le formulaire et rien n'y est écrit ni joint. Un appui dans le formulaire (bouton de capture,
  // case : Safari ne leur donne pas le focus) ne le replie pas avant que le clic n'ait lieu.
  const [focus, setFocus] = useState(false);
  const appui = useRef(false);
  const deplie = !repliable || focus || mentionOuverte || enCours || Boolean(texte.trim()) || jointes.length > 0 || Boolean(erreur) || Boolean(erreurCapture);

  return (
    <form
      ref={cadre}
      tabIndex={-1}
      noValidate
      aria-label={libelle}
      onSubmit={(e) => {
        e.preventDefault();
        publier();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && annuler && !mentionOuverte && !e.defaultPrevented) {
          e.stopPropagation();
          annuler();
        }
      }}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (appui.current || e.currentTarget.contains(e.relatedTarget)) return;
        setFocus(false);
      }}
      onPointerDownCapture={() => {
        appui.current = true;
        window.addEventListener("pointerup", () => setTimeout(() => (appui.current = false)), { once: true });
      }}
      className={cn("grid scroll-mt-24 gap-2 outline-none", className)}
    >
      <ZoneCaptures ajouter={ajouter} champ={champ}>
        <label htmlFor={`${ids}-texte`} className={libelleVisible ? "texte-meta font-semibold" : "sr-only"}>
          {libelle}
        </label>
        <div className="relative">
          <TriggerMenu
            triggers={[
              {
                char: "@",
                items: mentionnables,
                pattern: /[\p{L}'’-]/u,
                maxLength: 20,
                filter: (item, requete) =>
                  sansAccents(item.label)
                    .split(/\s+/)
                    .some((mot) => mot.startsWith(sansAccents(requete))),
              },
            ]}
            onOpenChange={(open) => setMentionOuverte(open)}
            // L'insertion suit ce rappel : l'état relit le champ juste après.
            onSelect={() => {
              setTimeout(() => {
                if (champ.current) setTexte(champ.current.value);
              });
            }}
          >
            <TriggerMenuInput
              ref={champ}
              id={`${ids}-texte`}
              rows={deplie ? 3 : 1}
              maxLength={MAX_COMMENTAIRE}
              defaultValue={texte}
              placeholder={deplie && placeholderDeplie ? placeholderDeplie : placeholder}
              aria-invalid={erreur ? true : undefined}
              aria-describedby={erreur ? idErreur : undefined}
              className={cn("field-sizing-content", deplie ? "min-h-[84px]" : "resize-none")}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  publier();
                }
              }}
            />
            <TriggerMenuStatus />
            <TriggerMenuContent>
              <TriggerMenuList aria-label="Personnes à mentionner">
                {(etat) =>
                  (etat.items as TriggerMenuDataItem[]).map((item) => {
                    const p = parPersonne.get(String(item.value));
                    return (
                      <TriggerMenuItem key={String(item.value)} value={String(item.value)} label={item.label} className="gap-2.5">
                        <Avatar size="xs" aria-hidden="true">
                          <AvatarFallback>{initiales(item.label)}</AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 truncate">{item.label}</span>
                        {p?.equipe ? <small className="ml-auto text-xs text-ink-3">Équipe</small> : null}
                      </TriggerMenuItem>
                    );
                  })
                }
              </TriggerMenuList>
            </TriggerMenuContent>
          </TriggerMenu>
          <div
            aria-hidden="true"
            className="trame-brume pointer-events-none absolute inset-0 z-10 hidden place-items-center group-data-[dragging]/depot:grid rounded-controle border-[1.5px] border-dashed border-primary bg-size-[14px_14px] text-center texte-meta font-semibold text-ink"
          >
            Déposez votre capture ici
          </div>
        </div>
        {erreur ? (
          <p id={idErreur} role="alert" className="texte-meta text-error">
            {erreur}
          </p>
        ) : null}
        <ApercuCaptures captures={jointes} retirer={retirer} />
        {/* Refus d'une capture (format, poids, nombre, envoi) : sous l'aperçu, sans marquer le champ de texte en erreur */}
        <p role="alert" className="texte-meta text-error empty:hidden">
          {erreurCapture}
        </p>
        <p id={idAideCaptures} className="sr-only">
          {FORMATS_IMAGE}, 5{NB}Mo au plus, {MAX_IMAGES_PAR_MESSAGE} par message. Vous pouvez aussi coller ou glisser une capture dans le champ.
        </p>
        {/* Les boutons restent à droite, même passés à la ligne sous l'option (téléphone). */}
        {deplie ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {options ?? null}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <BoutonCapture complet={enApercu || jointes.length >= MAX_IMAGES_PAR_MESSAGE} aide={idAideCaptures} icone={capturesEnIcone} />
              {annuler ? (
                <Button type="button" variant="ghost" onClick={annuler}>
                  Annuler
                </Button>
              ) : null}
              <Button type="submit" variant={texte.trim() || enCours ? "default" : "outline"} chargement={enCours} disabled={enApercu}>
                {boutonPublier}
              </Button>
            </div>
          </div>
        ) : null}
        {enApercu && deplie ? <p className="texte-meta text-ink-3">{REFUS_APERCU.commentaire}</p> : null}
      </ZoneCaptures>
    </form>
  );
}

type Reponse = { parentId: string; cibleId: string; nom: string; soi: boolean; focus: "champ" | "cadre" };

// Questions d'une leçon : de la plus récente à la plus ancienne, un niveau de réponses le long d'un filet, mentions @
// parmi l'équipe et les personnes déjà présentes, question liée au moment de la vidéo, jusqu'à 3 captures d'écran par
// message (bouton, collage ou glisser-déposer, envoyées dès qu'elles sont choisies). Le champ d'une question est en
// tête, replié sur une ligne au repos ; sans question, rien d'autre (2026-11-13 : plus d'état vide qui redisait
// l'invitation du champ). Une réponse se saisit dans le fil de la question, sous ses réponses, là où elle va paraître.
// Publier insère le message tout de suite (atténué jusqu'à la réponse du serveur) ; un échec le rend au champ ;
// supprimer le retire tout de suite, avec « Annuler » pendant 10 s. Le nombre de fils s'écrit sur l'onglet Questions.
export function Commentaires({
  leconId,
  initiaux,
  personnes,
  moi,
  video,
}: {
  leconId: string;
  initiaux: CommentaireAffiche[];
  personnes: Personne[];
  moi: { id: string; nom?: string };
  video: boolean;
}) {
  const [fil, setFil] = useState<Affiche[]>(initiaux);
  // Le serveur envoie un autre fil (page gardée par Next puis rafraîchie, réponse de l'équipe arrivée) : l'écran le
  // reprend, en gardant les messages en cours d'envoi (R-ELE-B).
  const [initiauxVus, setInitiauxVus] = useState(initiaux);
  if (initiaux !== initiauxVus) {
    setInitiauxVus(initiaux);
    setFil((avant) => fusionner(initiaux, avant));
  }
  useCompteOnglet("commentaires", fil.length);

  // Question en cours d'écriture, en tête du fil
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [statut, setStatut] = useState<string | null>(null);
  const capturesQuestion = useCaptures(leconId);
  const champ = useRef<HTMLTextAreaElement>(null);
  // Réponse en cours d'écriture, dans le fil d'une question (une seule à la fois). Ses captures vivent ici, pas dans le
  // champ qui se referme à la publication : leur aperçu sert encore au message publié.
  const [repondA, setRepondA] = useState<Reponse | null>(null);
  const [texteReponse, setTexteReponse] = useState("");
  const [erreurReponse, setErreurReponse] = useState<string | null>(null);
  const capturesReponse = useCaptures(leconId);
  const champReponse = useRef<HTMLTextAreaElement>(null);
  const [annonce, setAnnonce] = useState("");

  const liste = useRef<HTMLOListElement>(null);
  const [lierChoisi, setLierChoisi] = useState<boolean | null>(null);
  const videoLue = useVideoLue(champ, video);
  const lier = lierChoisi ?? videoLue;
  const [nouveau, setNouveau] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Ce qui part : l'anneau de chargement ne se pose que sur le bouton du champ qui a publié.
  const [envoiDe, setEnvoiDe] = useState<"question" | "reponse" | null>(null);
  // Admin en aperçu (lib/apercu.ts) : ni question, ni réponse, ni capture ; le serveur refuse aussi.
  const enApercu = useApercuActif();
  const lecteur = () => lecteurDeLaPage(champ.current);
  const envoi = useRef(false);

  const autres = personnes.filter((p) => p.id !== moi.id);
  // Pour le surlignage seulement : votre nom aussi, pour voir qu'on vous a cité (E-39).
  const noms = [...personnes.map((p) => p.nom), ...(moi.nom ? [moi.nom] : [])];

  function repondre(c: Affiche, parDoigt: boolean) {
    const parentId = fil.some((q) => q.id === c.id) ? c.id : (fil.find((q) => q.reponses.some((r) => r.id === c.id))?.id ?? c.id);
    const soi = c.auteur.id === moi.id;
    // Un ancien élève (compte supprimé) ne se mentionne pas : il ne reçoit plus rien.
    const prefixe = c.auteur.id && !soi && !texteReponse.includes(`@${c.auteur.nom}`) ? `@${c.auteur.nom} ` : "";
    // Une réponse commencée dans un autre fil la suit : rien de ce qui est écrit ne se perd.
    setTexteReponse((avant) => prefixe + avant);
    setErreurReponse(null);
    setRepondA({ parentId, cibleId: c.id, nom: c.auteur.nom, soi, focus: parDoigt ? "cadre" : "champ" });
  }

  // « Annuler » ou Échap : la réponse est abandonnée (texte et captures jointes retirés).
  function fermerReponse() {
    const cibleId = repondA?.cibleId;
    setRepondA(null);
    setTexteReponse("");
    setErreurReponse(null);
    for (const c of capturesReponse.captures) capturesReponse.retirer(c.cle);
    // Le focus revient au « Répondre » du message auquel on répondait, qui reste à sa place.
    requestAnimationFrame(() => {
      liste.current?.querySelector<HTMLElement>(`[id="commentaire-${cibleId}"] button[aria-label^="Répondre"]`)?.focus();
    });
  }

  // Remplace (ou retire, avec null) un commentaire, qu'il soit une question ou une réponse.
  function remplacer(id: string, par: Affiche | null) {
    setFil((avant) =>
      avant.flatMap((q) => {
        if (q.id === id) return par ? [par] : [];
        if (!q.reponses.some((r) => r.id === id)) return [q];
        return [{ ...q, reponses: q.reponses.flatMap((r) => (r.id === id ? (par ? [par] : []) : [r])) }];
      }),
    );
  }

  function publier(sorte: "question" | "reponse") {
    // Cmd + Entrée répété ou double appui : un seul envoi à la fois.
    if (envoi.current) return;
    const reponse = sorte === "reponse" ? repondA : null;
    if (sorte === "reponse" && !reponse) return;
    const poserErreur = reponse ? setErreurReponse : setErreur;
    const lesCaptures = reponse ? capturesReponse : capturesQuestion;
    const leChamp = reponse ? champReponse : champ;
    if (enApercu) return poserErreur(REFUS_APERCU.commentaire);
    const contenu = (reponse ? texteReponse : texte).trim();
    if (!contenu) {
      poserErreur(reponse ? "Écrivez votre réponse avant de publier." : "Écrivez votre question avant de publier.");
      leChamp.current?.focus();
      return;
    }
    if (lesCaptures.enEnvoi) return lesCaptures.setErreur(`Patientez${NB}: une capture est encore en cours d’envoi.`);
    const parentId = reponse?.parentId ?? null;
    const v = video && !parentId && lier ? lecteur() : null;
    const secondes = v ? Math.round(v.currentTime) : null;
    // Captures déjà reçues par le serveur ; leur aperçu local s'affiche dans le message, sans nouveau chargement.
    const avant = lesCaptures.captures;
    const jointes = avant.flatMap((c) => (c.image ? [{ ...c.image, url: c.apercu }] : []));
    const locales = new Map(jointes.map((i) => [i.id, i.url]));
    // Insertion tout de suite, atténuée, remplacée par le vrai message à la réponse du serveur.
    const provisoire: Affiche = {
      id: `${PROVISOIRE}${Date.now()}`,
      auteur: { id: moi.id, nom: moi.nom ?? "Vous" },
      equipe: false,
      texte: contenu,
      supprime: false,
      secondes,
      date: new Date().toISOString(),
      quand: "",
      peutSupprimer: false,
      reponses: [],
      images: jointes,
      enAttente: true,
    };
    setFil((liste) => (parentId ? liste.map((q) => (q.id === parentId ? { ...q, reponses: [...q.reponses, provisoire] } : q)) : [provisoire, ...liste]));
    lesCaptures.setCaptures([]);
    lesCaptures.setErreur(null);
    if (reponse) {
      setTexteReponse("");
      setErreurReponse(null);
      setRepondA(null);
    } else {
      setTexte("");
      setErreur(null);
      setStatut(null);
    }
    setAnnonce("");
    envoi.current = true;
    setEnvoiDe(sorte);
    demarrer(async () => {
      // Échec : le message retiré revient dans son champ (la réponse se rouvre), rien n'est perdu.
      const rendre = (message: string) => {
        remplacer(provisoire.id, null);
        lesCaptures.setCaptures((c) => (c.length ? c : avant));
        if (reponse) {
          setTexteReponse((t) => (t.trim() ? t : contenu));
          setRepondA((r) => r ?? reponse);
          setErreurReponse(message);
        } else {
          setTexte((t) => (t.trim() ? t : contenu));
          setErreur(message);
          requestAnimationFrame(() => champ.current?.focus());
        }
      };
      try {
        const r = await publierCommentaire({ leconId, texte: contenu, parentId, secondes, images: jointes.map((i) => i.id) });
        if (!r.ok) return rendre(r.erreur);
        remplacer(provisoire.id, { ...r.donnees, images: r.donnees.images.map((i) => ({ ...i, url: locales.get(i.id) ?? i.url })) });
        setNouveau(r.donnees.id);
        if (reponse) setAnnonce("Réponse publiée.");
        else setStatut(`Question publiée. Un ${EMAIL} vous prévient quand quelqu’un vous répond.`);
      } catch (e) {
        console.error(e);
        rendre(ERREUR_RESEAU);
      } finally {
        envoi.current = false;
      }
    });
  }

  function supprimer(c: Affiche) {
    const question = fil.find((q) => q.id === c.id);
    const parent = question ? null : fil.find((q) => q.reponses.some((r) => r.id === c.id));
    const nature = question ? "Question" : "Réponse";
    // Retirée tout de suite ; une question qui a des réponses reste à sa place, marquée supprimée ; une question
    // déjà supprimée disparaît avec sa dernière réponse.
    if (question?.reponses.length) remplacer(c.id, { ...question, supprime: true, texte: "", images: [], peutSupprimer: false });
    else if (parent?.supprime && parent.reponses.length === 1) remplacer(parent.id, null);
    else remplacer(c.id, null);
    if (repondA?.cibleId === c.id || (question && repondA?.parentId === c.id && !question.reponses.length)) setRepondA(null);
    // Le bouton supprimé emportait le focus : il revient à la liste (son cadre, sans ouvrir de clavier au doigt).
    liste.current?.focus();

    const remettre = () => {
      const ajouter = (avant: Affiche[], q: Affiche) => [...avant.filter((x) => x.id !== q.id), q].sort((a, b) => parDate(b, a));
      if (question) setFil((avant) => ajouter(avant, question));
      else if (parent)
        setFil((avant) => {
          const actuel = avant.find((q) => q.id === parent.id);
          return ajouter(avant, actuel ? { ...actuel, reponses: [...actuel.reponses.filter((r) => r.id !== c.id), c].sort(parDate) } : parent);
        });
    };
    supprimerCommentaire({ id: c.id })
      .then((r) => {
        if (!r.ok) {
          remettre();
          return void toast.error(r.erreur);
        }
        toastAnnulable(`${nature} supprimée.`, () => {
          remettre();
          restaurerCommentaire({ id: c.id })
            .then((x) => {
              if (x.ok) return;
              remplacer(c.id, null);
              toast.error(x.erreur);
            })
            .catch((e: unknown) => {
              console.error(e);
              remplacer(c.id, null);
              toast.error("Le message n’a pas pu être rétabli. Vérifiez votre connexion.");
            });
        });
      })
      .catch((e: unknown) => {
        console.error(e);
        remettre();
        toast.error("La suppression a échoué. Vérifiez votre connexion puis réessayez.");
      });
  }

  const reponseDans = (q: Affiche) =>
    repondA?.parentId === q.id ? (
      <Composeur
        key={repondA.cibleId}
        libelle={`Votre réponse à ${repondA.soi ? "votre question" : repondA.nom}`}
        placeholder="Tapez @ pour mentionner quelqu’un, collez une capture d’écran."
        texte={texteReponse}
        setTexte={setTexteReponse}
        erreur={erreurReponse}
        setErreur={setErreurReponse}
        captures={capturesReponse}
        personnes={autres}
        enCours={enCours && envoiDe === "reponse"}
        enApercu={enApercu}
        boutonPublier="Répondre"
        publier={() => publier("reponse")}
        annuler={fermerReponse}
        champ={champReponse}
        focusAuMontage={repondA.focus}
        capturesEnIcone
        className="mt-3 border-l border-line-strong pl-4"
      />
    ) : null;

  return (
    <div className="grid gap-3">
      <Composeur
        libelle="Votre question"
        libelleVisible={false}
        repliable
        placeholder="Posez une question sur cette leçon…"
        placeholderDeplie="Tapez @ pour mentionner quelqu’un, collez une capture d’écran."
        texte={texte}
        setTexte={(valeur) => {
          setTexte(valeur);
          setStatut(null);
        }}
        erreur={erreur}
        setErreur={setErreur}
        captures={capturesQuestion}
        personnes={autres}
        enCours={enCours && envoiDe === "question"}
        enApercu={enApercu}
        boutonPublier="Publier"
        publier={() => publier("question")}
        champ={champ}
        capturesEnIcone
        options={
          video ? (
            <label className="flex min-h-8 cursor-pointer items-center gap-2 texte-meta text-ink-2">
              <Checkbox checked={lier} onCheckedChange={(v) => setLierChoisi(v === true)} />
              <span>
                Lier au moment <MomentCourant depuis={champ} /> de la vidéo
              </span>
            </label>
          ) : null
        }
      />
      {/* Confirmation sur place plutôt qu'un toast : le message publié s'éclaire déjà dans le fil (G-14). */}
      <p role="status" className="texte-meta text-ink-3 empty:hidden">
        {statut}
      </p>
      <p role="status" className="sr-only">
        {annonce}
      </p>

      {fil.length ? (
        <ol ref={liste} tabIndex={-1} aria-label="Questions sur la leçon" className="grid outline-none">
          {fil.map((q) => (
            <Commentaire key={q.id} c={q} noms={noms} nouveau={nouveau} onRepondre={repondre} onSupprimer={supprimer}>
              {q.reponses.length ? (
                <ol aria-label={`Réponses à ${q.auteur.nom}`} className="mt-3 grid gap-3.5 border-l border-line-strong pl-4">
                  {q.reponses.map((r) => (
                    <Commentaire key={r.id} c={r} noms={noms} nouveau={nouveau} enfant onRepondre={repondre} onSupprimer={supprimer} />
                  ))}
                </ol>
              ) : null}
              {reponseDans(q)}
            </Commentaire>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
