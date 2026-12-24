"use client";

import { ArrowRight, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { lireChapitres } from "@/app/(admin)/admin/formations/chapitres-actions";
import { EditeurChapitres } from "@/components/admin/constructeur/editeur-chapitres";
import { IndicateurEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { type LeconConstructeur, type ModuleConstruit, videoPrete } from "@/components/admin/constructeur/module-constructeur";
import { designationModule, numerosDesModules } from "@/components/admin/constructeur/numero";
import { useRequeteMedia } from "@/components/admin/constructeur/use-requete-media";
import { Button } from "@/components/admin/controles";
import { Lecteur } from "@/components/lecteur/lecteur";
import { TitreEmoji } from "@/components/titre-emoji";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Drawer, DrawerBody, DrawerCloseIcon, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterDuree } from "@/lib/duree";
import { FINE, INSECABLE } from "@/lib/typographie";
import type { Chapitre } from "@/lib/validations/chapitres";

// Touche du pied, au dessin des touches du programme (liste-modules.tsx)
const TOUCHE = "rounded-chip border border-line bg-surface-2 px-1.5 py-px font-mono text-xs text-ink-2";

type Place = { lecon: LeconConstructeur; module: string; rang: number };

// Feuille de chapitrage : ouverte depuis la ligne d'une leçon vidéo (« N chapitres », « Chapitrer », menu « … ») ou le
// panneau de la leçon, sans quitter le constructeur. À droite sur ordinateur, par le bas au téléphone. On regarde la
// vidéo et on marque chaque début de partie (« Marquer ici », touche M), puis on tape son titre ; Entrée rend la main à
// la vidéo. Espace lit ou met en pause, ← et → reculent ou avancent de 5 s (le lecteur ignore les touches dans une
// fenêtre : la feuille les prend). Les chapitres s'enregistrent seuls, comme dans l'éditeur ; le programme se recharge
// à la fermeture (puces à jour). « Leçon suivante » passe à la vidéo suivante de la formation sans refermer la feuille.
export function FeuilleChapitrage({
  modules,
  leconId,
  onChanger,
}: {
  modules: ModuleConstruit[];
  leconId: string | null;
  onChanger: (leconId: string | null) => void;
}) {
  const router = useRouter();
  const telephone = useRequeteMedia("(max-width: 639px)");
  // Dernière leçon ouverte : la feuille garde son contenu pendant qu'elle se referme.
  const [affichee, setAffichee] = useState(leconId);
  if (leconId && leconId !== affichee) setAffichee(leconId);

  // Leçons vidéo qui ont leur vidéo, dans l'ordre du programme (place affichée, leçon suivante)
  const videos = useMemo<Place[]>(
    () => {
      // « module 3 » ou « bonus », au numéro que l'élève lit (numero.ts)
      const numeros = numerosDesModules(modules);
      return modules.flatMap((m, i) =>
        m.lecons.map((l, j) => ({ lecon: l, module: designationModule(numeros[i] ?? i + 1, m.optionnel), rang: j + 1 })).filter((p) => videoPrete(p.lecon)),
      );
    },
    [modules],
  );
  const index = videos.findIndex((p) => p.lecon.id === affichee);
  const place = videos[index];
  const suivante = index >= 0 ? videos[index + 1] : undefined;

  return (
    <Drawer
      side={telephone ? "bottom" : "right"}
      open={leconId !== null && place !== undefined}
      onOpenChange={(ouverte) => {
        if (ouverte) return;
        onChanger(null);
        router.refresh();
      }}
    >
      {/* Focus d'arrivée sur la vidéo (pas sur un bouton) : Espace lit tout de suite, M marque. */}
      <DrawerContent
        initialFocus={() => document.querySelector<HTMLElement>("[data-zone-video]")}
        className="gap-0 data-[side=bottom]:max-h-[88dvh] data-[side=right]:w-[min(600px,100vw)]"
      >
        {place ? (
          <ContenuChapitrage
            key={place.lecon.id}
            place={place}
            suivante={suivante}
            onSuivante={() => suivante && onChanger(suivante.lecon.id)}
          />
        ) : (
          <DrawerTitle className="sr-only">Chapitrage</DrawerTitle>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function ContenuChapitrage({ place, suivante, onSuivante }: { place: Place; suivante: Place | undefined; onSuivante: () => void }) {
  const { lecon, module, rang } = place;
  const video = useRef<HTMLVideoElement>(null);
  const [charge, setCharge] = useState<{ chapitres: Chapitre[]; version: unknown } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chapitresLecteur, setChapitresLecteur] = useState<Chapitre[]>(lecon.chapitres ?? []);
  const zoneVideo = useRef<HTMLDivElement>(null);
  const duree = formaterDuree(lecon.dureeSecondes);

  // Chapitres relus à chaque ouverture, avec la version en base (contrôle de version de l'enregistrement).
  useEffect(() => {
    let annule = false;
    lireChapitres({ id: lecon.id })
      .then((r) => {
        if (annule) return;
        if (!r.ok) return setErreur(r.erreur);
        setCharge(r.donnees);
        setChapitresLecteur(r.donnees.chapitres);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!annule) setErreur("Les chapitres ne se chargent pas. Fermez la feuille et réessayez.");
      });
    return () => {
      annule = true;
    };
  }, [lecon.id]);

  // « Leçon suivante » remonte ce contenu : son bouton disparu, le focus reviendrait au document et les touches ne
  // passeraient plus par la feuille. La vidéo de la nouvelle leçon le prend.
  useEffect(() => {
    const actif = document.activeElement;
    if (!actif || actif === document.body) zoneVideo.current?.focus({ preventScroll: true });
  }, []);

  const lireTemps = useCallback(() => video.current?.currentTime ?? null, []);
  const aller = useCallback((secondes: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = secondes;
    v.play().catch(console.error);
  }, []);

  // Espace et flèches, hors des champs, des boutons (Espace) et de la frise du lecteur.
  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const cible = e.target as HTMLElement;
    if (cible.closest("input, textarea, select, [contenteditable='true'], [role=menu], [role=listbox]")) return;
    const v = video.current;
    if (!v) return;
    if (e.key === " " && !cible.closest("button, a")) {
      e.preventDefault();
      if (v.paused) v.play().catch(console.error);
      else v.pause();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const fin = Number.isFinite(v.duration) ? v.duration : Number.POSITIVE_INFINITY;
      v.currentTime = Math.min(fin, Math.max(0, v.currentTime + (e.key === "ArrowLeft" ? -5 : 5)));
    }
  }

  return (
    // Les touches de toute la feuille passent par ici (enveloppe sans boîte : la feuille garde sa mise en colonne).
    <div className="contents" onKeyDown={surTouche}>
      <DrawerHeader className="gap-1 border-b border-line pb-3">
        <p className="texte-meta text-ink-3">
          Chapitrage · {module} · leçon <span className="donnee">{rang}</span>
          {duree ? (
            <>
              {" "}
              · <span className="donnee">{duree}</span>
            </>
          ) : null}
        </p>
        <DrawerTitle className="leading-snug">
          <TitreEmoji titre={lecon.titre} />
        </DrawerTitle>
        <DrawerDescription className="sr-only">
          Lancez la vidéo et marquez le début de chaque partie avec la touche M, puis tapez son titre. Espace lit ou met en pause, les flèches
          reculent ou avancent de 5{INSECABLE}secondes. Les chapitres s’enregistrent seuls.
        </DrawerDescription>
        <IndicateurEnregistrement className="mt-0.5" />
      </DrawerHeader>
      <DrawerCloseIcon aria-label="Fermer le chapitrage" />

      <DrawerBody className="@container grid content-start gap-5 py-4">
        {/* Zone de la vidéo : Entrée dans un titre y rend le focus (M, Espace et flèches marchent de nouveau). */}
        <div ref={zoneVideo} data-zone-video tabIndex={-1} className="outline-none">
          <Lecteur
            leconId={lecon.id}
            titre={lecon.titre}
            dureeSecondes={lecon.dureeSecondes}
            chapitres={chapitresLecteur}
            refVideo={video}
            className="overflow-hidden rounded-xl"
          />
        </div>
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : charge ? (
          <EditeurChapitres
            leconId={lecon.id}
            chapitres={charge.chapitres}
            version={charge.version}
            dureeSecondes={lecon.dureeSecondes}
            lireTemps={lireTemps}
            onAller={aller}
            onChapitres={setChapitresLecteur}
            marquage
            vimeo={Boolean(lecon.vimeoId)}
            onEntree={() => zoneVideo.current?.focus()}
          />
        ) : (
          <div className="grid gap-2.5" aria-busy="true">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-9 w-64 max-w-full rounded-full" />
            <Skeleton className="h-[120px] w-full rounded-panneau" />
          </div>
        )}
      </DrawerBody>

      <DrawerFooter className="mt-0 flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-3">
        <p className="texte-meta hidden items-center gap-x-1.5 text-ink-3 pointer-fine:flex" aria-hidden="true">
          <kbd className={TOUCHE}>M</kbd> marquer · <kbd className={TOUCHE}>Espace</kbd> lire · <kbd className={TOUCHE}>← →</kbd> 5{INSECABLE}s
        </p>
        {suivante ? (
          <Button variant="ghost" size="sm" className="-mr-2 ml-auto min-w-0 max-w-full" onClick={onSuivante}>
            <span className="truncate">
              Leçon suivante{FINE}: {suivante.lecon.titre}
            </span>
            <ArrowRight strokeWidth={1.75} aria-hidden="true" />
          </Button>
        ) : null}
      </DrawerFooter>
    </div>
  );
}
