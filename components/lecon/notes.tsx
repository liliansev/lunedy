"use client";

import { Bookmark, Trash2 } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { supprimerNote } from "@/app/(eleve)/formations/notes";
import { lecteurDeLaPage } from "@/components/lecon/lecteur-de-la-page";
import { modifierNotes, poserNote, useNotesPartagees, type NotePartagee } from "@/components/lecteur/notes-partagees";
import { useMomentVideo } from "@/components/lecteur/use-moment-video";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toastAnnulable } from "@/components/ui/toast";
import type { NoteAffichee } from "@/lib/notes";
import { moment } from "@/lib/temps";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Notes privées d'une leçon vidéo : chaque note garde le moment de la vidéo, cliquer le moment y ramène. Le marque-page
// se pose depuis le lecteur, avec sa note facultative ; notes et repères de la frise partagent la même liste
// (components/lecteur/notes-partagees), sans rechargement.
export function Notes({ leconId, initiales }: { leconId: string; initiales: NoteAffichee[] }) {
  const notes = useNotesPartagees(leconId, initiales);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const racine = useRef<HTMLDivElement>(null);
  const trouverVideo = useCallback(() => lecteurDeLaPage(racine.current), []);
  const ids = useId();

  async function ajouter() {
    const contenu = texte.trim();
    if (!contenu) {
      setErreur("Écrivez votre note, ou utilisez le marque-page du lecteur pour un simple repère.");
      champ.current?.focus();
      return;
    }
    // Le moment est lu à l'envoi : la note garde l'instant où l'élève l'a validée.
    const secondes = Math.round(trouverVideo()?.currentTime ?? 0);
    setTexte("");
    setErreur(null);
    const r = await poserNote(leconId, contenu, secondes);
    if (!r.ok) {
      // Ce qui a été tapé entre-temps reste ; sinon le texte refusé revient dans le champ.
      setTexte((t) => (t.trim() ? t : contenu));
      setErreur(r.erreur);
      champ.current?.focus();
      return;
    }
    toast(`Note ajoutée à ${moment(secondes)}.`);
  }

  async function supprimer(n: NotePartagee) {
    modifierNotes(leconId, (avant) => avant.filter((x) => x.id !== n.id));
    champ.current?.focus({ preventScroll: true });
    // Refus du serveur : son message ; coupure réseau : le nôtre, jamais le message brut du navigateur.
    let refus: string | null = null;
    try {
      const r = await supprimerNote({ id: n.id });
      if (!r.ok) {
        refus = r.erreur;
        throw new Error(r.erreur);
      }
      toastAnnulable(n.texte ? "Note supprimée." : "Marque-page supprimé.", () => {
        poserNote(leconId, n.texte ?? "", n.secondes)
          .then((retour) => {
            if (!retour.ok) toast.error(retour.erreur);
          })
          .catch(console.error);
      });
    } catch (e) {
      console.error(e);
      modifierNotes(leconId, (avant) => [...avant, n]);
      toast.error(refus ?? "La suppression a échoué. Vérifiez votre connexion puis réessayez.");
    }
  }

  function aller(secondes: number) {
    const v = trouverVideo();
    if (!v) return;
    v.currentTime = secondes;
    v.play().catch(() => undefined);
    v.closest("section")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  }

  return (
    <div ref={racine} className="grid gap-2">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          ajouter().catch(console.error);
        }}
        className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
      >
        <MomentCourant trouverVideo={trouverVideo} />
        <label htmlFor={`${ids}-note`} className="sr-only">
          Note à ce moment de la vidéo
        </label>
        <Input
          ref={champ}
          id={`${ids}-note`}
          autoComplete="off"
          maxLength={1000}
          value={texte}
          placeholder="Noter ce moment"
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur ? `${ids}-erreur` : `${ids}-aide`}
          onChange={(e) => {
            setTexte(e.target.value);
            setErreur(null);
          }}
        />
        <Button type="submit" variant="outline" className="max-sm:col-span-2">
          Ajouter
        </Button>
      </form>
      {erreur ? (
        <p id={`${ids}-erreur`} role="alert" className="texte-meta text-error">
          {erreur}
        </p>
      ) : (
        <p id={`${ids}-aide`} className="texte-meta text-ink-3">
          Visibles par vous seul. Chaque note garde le moment de la vidéo{FINE}: cliquez-le pour y revenir.
        </p>
      )}
      {notes.length ? (
        <ol aria-label="Vos notes" className="mt-1.5 grid">
          {notes.map((n) => (
            <li
              key={n.id}
              aria-busy={n.enAttente || undefined}
              className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 border-t border-line py-2.5", n.enAttente && "animate-entree")}
            >
              {n.secondes !== null ? (
                <Badge
                  variant="timecode"
                  className="overflow-visible"
                  render={
                    <button
                      type="button"
                      onClick={() => aller(n.secondes!)}
                      aria-label={`Aller à ${moment(n.secondes)} dans la vidéo`}
                      className="relative cible-tactile cursor-pointer"
                    />
                  }
                >
                  {n.texte ? null : <Bookmark className="text-ink-2" strokeWidth={1.75} aria-hidden="true" />}
                  {moment(n.secondes)}
                </Badge>
              ) : (
                <span />
              )}
              <p className={cn("pt-0.5 text-[0.9375rem] [overflow-wrap:anywhere]", !n.texte && "text-ink-3", n.enAttente && "opacity-60")}>
                {n.texte ? typographie(n.texte) : "Marque-page"}
                {n.enAttente ? <span className="texte-meta ml-2 text-ink-3">Envoi…</span> : null}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                // Supprimer : icône en encre secondaire (lisible, sans crier), rouge au survol ; 44 px au doigt. Rattrapé
                // par « Annuler » dans le toast.
                className="relative -mt-0.5 cible-tactile text-ink-2 hover:text-error"
                disabled={n.enAttente}
                onClick={() => {
                  supprimer(n).catch(console.error);
                }}
                aria-label={n.secondes !== null ? `Supprimer la note à ${moment(n.secondes)}` : "Supprimer la note"}
              >
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-1.5 border-t border-line pt-3.5 text-sm text-ink-3">
          Aucune note pour cette leçon. Le marque-page du lecteur garde un moment de la vidéo, une note y ajoute votre texte.
        </p>
      )}
    </div>
  );
}

// Moment courant de la vidéo devant le champ : seul ce petit composant se redessine pendant la lecture.
function MomentCourant({ trouverVideo }: { trouverVideo: () => HTMLVideoElement | null }) {
  const secondes = useMomentVideo(trouverVideo);
  return (
    <span
      className="inline-flex h-10 items-center rounded-full bg-marque-voile px-3 text-xs font-medium text-marque-texte tabular-nums"
      aria-hidden="true"
    >
      {moment(secondes)}
    </span>
  );
}
