"use client";

import { CircleAlert, ExternalLink, Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { relierVideoVimeo } from "@/app/(admin)/admin/formations/video-actions";
import { lireChapitres } from "@/app/(admin)/admin/formations/chapitres-actions";
import { EditeurChapitres } from "@/components/admin/constructeur/editeur-chapitres";
import { Button, Input } from "@/components/admin/controles";
import { Lecteur } from "@/components/lecteur/lecteur";
import { monterEtLire } from "@/components/lecteur/monter-et-lire";
import { sceneClasses, SceneBoutonLecture } from "@/components/scene";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterDuree } from "@/lib/duree";
import { cn } from "@/lib/utils";
import type { Chapitre } from "@/lib/validations/chapitres";
import { idVimeoDepuisLien } from "@/lib/validations/vimeo";
import { FINE } from "@/lib/typographie";

// Vidéo d'une leçon : l'admin envoie la vidéo sur son compte Vimeo, puis colle ici son lien. Vidéo reliée : vignette
// qui ouvre le lecteur de l'élève en aperçu (sans rien enregistrer), lien vers la vidéo sur Vimeo, champ pour la
// remplacer, et l'éditeur de chapitres dessous.
export function VideoVimeo({
  leconId,
  vimeoId,
  videoPrete,
  dureeSecondes,
  chapitres,
  versionChapitres,
  titre = "Aperçu de la vidéo",
}: {
  leconId: string;
  vimeoId: string | null;
  // Vidéo lisible par les élèves : sur Vimeo, ou ancienne copie R2 d'une leçon pas encore reliée
  videoPrete: boolean;
  dureeSecondes: number | null;
  chapitres?: Chapitre[];
  versionChapitres?: unknown;
  titre?: string;
}) {
  const router = useRouter();
  const [lien, setLien] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const [apercu, setApercu] = useState<{ depart: number } | null>(null);
  const videoApercu = useRef<HTMLVideoElement>(null);
  const [charges, setCharges] = useState<Chapitre[] | null>(chapitres ?? null);
  // Version relue avec les chapitres quand la page ne les fournit pas (contrôle de version de l'enregistrement)
  const [versionRelue, setVersionRelue] = useState<unknown>(undefined);
  const [erreurChapitres, setErreurChapitres] = useState<string | null>(null);
  const [chapitresApercu, setChapitresApercu] = useState<Chapitre[]>(chapitres ?? []);

  // Chapitres non fournis par la page : relus une fois.
  useEffect(() => {
    if (chapitres) return;
    let annule = false;
    lireChapitres({ id: leconId })
      .then((r) => {
        if (annule) return;
        if (!r.ok) return setErreurChapitres(r.erreur);
        setCharges(r.donnees.chapitres);
        setVersionRelue(r.donnees.version);
        setChapitresApercu(r.donnees.chapitres);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!annule) setErreurChapitres("Les chapitres ne se chargent pas. Rechargez la page.");
      });
    return () => {
      annule = true;
    };
  }, [leconId, chapitres]);

  const lireTemps = useCallback(() => (apercu ? (videoApercu.current?.currentTime ?? null) : null), [apercu]);
  const aller = useCallback(
    (secondes: number) => {
      const v = videoApercu.current;
      if (!apercu || !v) return monterEtLire(() => setApercu({ depart: secondes }), videoApercu);
      v.currentTime = secondes;
      v.play().catch(console.error);
    },
    [apercu],
  );

  function relier(e: React.FormEvent) {
    e.preventDefault();
    const texte = lien.trim();
    if (!texte) return setErreur("Collez le lien de la vidéo Vimeo.");
    if (!idVimeoDepuisLien(texte)) return setErreur(`Ce lien n’est pas celui d’une vidéo Vimeo (exemple${FINE}: https://vimeo.com/123456789).`);
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await relierVideoVimeo({ id: leconId, lien: texte });
        if (!r.ok) return setErreur(r.erreur);
        setLien("");
        setApercu(null);
        toast.success(
          r.donnees.lisible
            ? `Vidéo reliée${FINE}: les élèves la voient maintenant.`
            : `Vidéo reliée. Vimeo la prépare encore${FINE}: elle sera lisible dans quelques minutes.`,
        );
        router.refresh();
      } catch (err) {
        console.error("[vidéo] lien Vimeo non enregistré", err);
        setErreur("Le lien n’a pas été enregistré. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  const duree = formaterDuree(dureeSecondes);

  const champ = (
    <form onSubmit={relier} noValidate className="grid gap-1.5">
      <Field invalid={erreur ? true : undefined} className="gap-1.5">
        <FieldLabel>{vimeoId || videoPrete ? "Remplacer par une autre vidéo Vimeo" : "Lien de la vidéo Vimeo"}</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input
            value={lien}
            onChange={(e) => {
              setLien(e.target.value);
              setErreur(null);
            }}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="Collez le lien de la vidéo"
            className="min-w-0 flex-1 basis-60"
            disabled={enCours}
          />
          {/* À la hauteur du champ voisin : 32 px à la souris, 40 au doigt (le bouton restait à 32 à côté d'un champ de 40). */}
          <Button type="submit" variant="outline" disabled={enCours || !lien.trim()} className="h-(--h-controle)">
            <Link2 strokeWidth={1.75} aria-hidden="true" />
            {enCours ? "Vérification…" : "Relier"}
          </Button>
        </div>
        <FieldDescription>Envoyez d’abord la vidéo sur Vimeo, puis collez son lien</FieldDescription>
        <FieldError match>{erreur}</FieldError>
      </Field>
    </form>
  );

  return (
    <div className="@container grid">
      <div className={cn("grid gap-4", apercu && videoPrete && "@min-[1040px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] @min-[1040px]:items-start")}>
        <div className="grid min-w-0 gap-4">
          {videoPrete && apercu ? (
            <div className="grid gap-2">
              <Lecteur
                leconId={leconId}
                titre={titre}
                dureeSecondes={dureeSecondes}
                depart={apercu.depart}
                chapitres={chapitresApercu}
                refVideo={videoApercu}
                lancer
                className="overflow-hidden rounded-xl"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="texte-meta text-ink-3">Aperçu{FINE}: rien n’est enregistré dans la progression</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setApercu(null)}>
                  <X strokeWidth={1.75} aria-hidden="true" />
                  Fermer l’aperçu
                </Button>
              </div>
            </div>
          ) : videoPrete ? (
            <div className="grid items-center gap-x-5 gap-y-3 rounded-xl border border-line p-3 @min-[560px]:grid-cols-[240px_minmax(0,1fr)]">
              <button
                type="button"
                onClick={() => aller(0)}
                aria-label={`Voir la vidéo${duree ? `, ${duree}` : ""}`}
                className={cn(sceneClasses(), "grid aspect-video w-full max-w-[360px] place-items-center")}
              >
                <SceneBoutonLecture decoratif className="size-[52px] [&_svg]:size-5" />
                {duree ? <span className="donnee absolute right-2.5 bottom-2 rounded-xs bg-canvas/75 px-1.5 text-xs text-on-canvas">{duree}</span> : null}
              </button>
              <div className="grid min-w-0 gap-1.5 text-sm">
                <p className="font-semibold">
                  {vimeoId ? "Vidéo sur Vimeo" : "Ancienne vidéo, hors Vimeo"}
                  {duree ? (
                    <>
                      {" "}
                      · <span className="donnee">{duree}</span>
                    </>
                  ) : null}
                </p>
                {vimeoId ? (
                  <a
                    href={`https://vimeo.com/manage/videos/${vimeoId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="cible-tactile texte-meta relative inline-flex w-fit items-center gap-1 text-ink-2 underline-offset-2 hover:text-ink hover:underline"
                  >
                    Ouvrir sur Vimeo
                    <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span className="sr-only">(nouvel onglet)</span>
                  </a>
                ) : (
                  <p className="texte-meta max-w-texte text-ink-3">Collez son lien Vimeo pour la passer sur Vimeo</p>
                )}
              </div>
            </div>
          ) : null}

          {champ}
        </div>

        {/* Les chapitres se règlent sur une vidéo : rien à régler tant qu'aucune n'est reliée. */}
        {!videoPrete ? null : erreurChapitres ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurChapitres}</AlertDescription>
          </Alert>
        ) : charges ? (
          <EditeurChapitres
            leconId={leconId}
            version={chapitres ? versionChapitres : versionRelue}
            chapitres={charges}
            dureeSecondes={dureeSecondes}
            lireTemps={lireTemps}
            onAller={aller}
            onChapitres={setChapitresApercu}
          />
        ) : (
          <Skeleton className="h-[120px] w-full rounded-panneau" />
        )}
      </div>
    </div>
  );
}
