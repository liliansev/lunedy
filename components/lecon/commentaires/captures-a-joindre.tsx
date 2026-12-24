"use client";

import { ImagePlus, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import type { CaptureAffichee } from "@/components/lecon/commentaires/vignettes-captures";
import { Button } from "@/components/ui/button";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@/components/ui/file-input";
import { Spinner } from "@/components/ui/spinner";
import { FINE as NB, INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { FORMATS_IMAGE, MAX_IMAGES_PAR_MESSAGE, TAILLE_MAX_IMAGE, TYPES_IMAGE, typeDeLImage } from "@/lib/lecon-bornes";

// Une capture à joindre au message en cours d'écriture : son aperçu local (le fichier de l'élève, affiché tout de
// suite), puis, une fois envoyée au serveur, son identifiant et son adresse.
export type CaptureAJoindre = {
  cle: string;
  apercu: string;
  nom: string;
  etat: "envoi" | "prete";
  avancement: number;
  image: CaptureAffichee | null;
};

type ReponseEnvoi = { ok: true; image: CaptureAffichee } | { ok: false; erreur: string } | null;

const ERREUR_ENVOI = "La capture n’a pas pu être envoyée. Vérifiez votre connexion puis réessayez.";
const nomLisible = (f: File) => (f.name && f.name !== "image.png" ? `«${NB}${f.name}${NB}»` : "Cette image");

// Captures du message en cours : chacune part au serveur dès qu'elle est choisie, collée ou déposée (avancement par
// XMLHttpRequest), qui vérifie son vrai type et la range sur R2 ; la publication n'envoie plus que leurs identifiants.
// Le navigateur vérifie d'abord le nombre, le poids et les premiers octets, pour refuser sans attendre un fichier qui
// n'est pas une image.
export function useCaptures(leconId: string) {
  const [captures, setCaptures] = useState<CaptureAJoindre[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const envois = useRef(new Map<string, XMLHttpRequest>());
  // Aperçus créés par cet écran : gardés tant qu'il vit (un message publié les affiche encore), libérés en le quittant.
  const apercus = useRef(new Set<string>());
  // Captures du dernier rendu, lues hors des mises à jour d'état (nombre de places, retrait)
  const courantes = useRef(captures);
  useEffect(() => {
    courantes.current = captures;
  });

  useEffect(() => {
    const enCours = envois.current;
    const urls = apercus.current;
    return () => {
      for (const requete of enCours.values()) requete.abort();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  // Une capture après l'autre, dans l'ordre où l'élève les a jointes : le serveur les range (et les rend) dans cet ordre.
  const file = useRef(Promise.resolve());

  const envoyer = useCallback(
    (cle: string, fichier: File) =>
      new Promise<void>((fini) => {
        // Retirée avant son tour : rien à envoyer
        if (!courantes.current.some((c) => c.cle === cle)) return fini();
        const donnees = new FormData();
        donnees.set("leconId", leconId);
        donnees.set("fichier", fichier);
        const requete = new XMLHttpRequest();
        envois.current.set(cle, requete);
        requete.open("POST", "/api/commentaires/images");
        requete.responseType = "json";
        requete.upload.onprogress = (e) => {
          if (!e.lengthComputable) return;
          const part = e.loaded / e.total;
          setCaptures((avant) => avant.map((c) => (c.cle === cle ? { ...c, avancement: part } : c)));
        };
        const echouer = (message: string) => {
          envois.current.delete(cle);
          setCaptures((avant) => avant.filter((c) => c.cle !== cle));
          setErreur(message);
          fini();
        };
        requete.onload = () => {
          envois.current.delete(cle);
          const reponse = requete.response as ReponseEnvoi;
          if (!reponse?.ok) return echouer(reponse?.erreur ?? ERREUR_ENVOI);
          setCaptures((avant) => avant.map((c) => (c.cle === cle ? { ...c, etat: "prete", avancement: 1, image: reponse.image } : c)));
          fini();
        };
        requete.onerror = () => echouer(ERREUR_ENVOI);
        requete.onabort = () => fini();
        requete.send(donnees);
      }),
    [leconId],
  );

  const ajouter = useCallback(
    async (fichiers: File[]) => {
      if (!fichiers.length) return;
      setErreur(null);
      const place = MAX_IMAGES_PAR_MESSAGE - courantes.current.length;
      const refus: string[] = [];
      if (fichiers.length > place) refus.push(`${MAX_IMAGES_PAR_MESSAGE} captures au plus par message.`);
      const acceptes: { fichier: File }[] = [];
      for (const fichier of fichiers.slice(0, Math.max(0, place))) {
        if (fichier.size > TAILLE_MAX_IMAGE) {
          refus.push(`${nomLisible(fichier)} pèse plus de 5${INSECABLE}Mo.`);
          continue;
        }
        if (!typeDeLImage(new Uint8Array(await fichier.slice(0, 16).arrayBuffer()))) {
          refus.push(`${nomLisible(fichier)} n’est pas une image ${FORMATS_IMAGE}.`);
          continue;
        }
        acceptes.push({ fichier });
      }
      if (refus.length) setErreur(refus.join(" "));
      if (!acceptes.length) return;
      const nouvelles = acceptes.map(({ fichier }) => {
        const apercu = URL.createObjectURL(fichier);
        apercus.current.add(apercu);
        const capture: CaptureAJoindre = { cle: crypto.randomUUID(), apercu, nom: fichier.name, etat: "envoi", avancement: 0, image: null };
        return { capture, fichier };
      });
      const ajoutees = nouvelles.map((n) => n.capture);
      courantes.current = [...courantes.current, ...ajoutees];
      setCaptures((avant) => [...avant, ...ajoutees]);
      for (const { capture, fichier } of nouvelles) file.current = file.current.then(() => envoyer(capture.cle, fichier));
    },
    [envoyer],
  );

  // Retirée de l'aperçu : l'envoi en cours s'arrête, une capture déjà reçue est effacée du serveur. Un échec ne gêne
  // pas : une capture jamais publiée est effacée d'elle-même après 24 h.
  const retirer = useCallback((cle: string) => {
    envois.current.get(cle)?.abort();
    envois.current.delete(cle);
    const capture = courantes.current.find((c) => c.cle === cle);
    if (capture) {
      URL.revokeObjectURL(capture.apercu);
      apercus.current.delete(capture.apercu);
      if (capture.image) {
        fetch(`/api/commentaires/images/${capture.image.id}`, { method: "DELETE" }).catch((e: unknown) =>
          console.error("[commentaires] capture non retirée", e),
        );
      }
    }
    setCaptures((avant) => avant.filter((c) => c.cle !== cle));
    setErreur(null);
  }, []);

  return { captures, setCaptures, erreur, setErreur, ajouter, retirer, enEnvoi: captures.some((c) => c.etat === "envoi") };
}

// Zone qui reçoit les captures d'un message : choisies (BoutonCapture, posé dedans), glissées sur le formulaire ou
// collées dans le champ (Cmd + V après une capture d'écran ; un texte collé reste du texte). Le formulaire garde sa mise
// en page (zone en `display: contents`) ; tout ce qui n'est pas une image part aussi à `ajouter`, qui dit pourquoi il est
// refusé. `survol` : le formulaire montre « Déposez votre capture ici » (variante group-data-[dragging]/depot).
export function ZoneCaptures({
  ajouter,
  champ,
  children,
}: {
  ajouter: (fichiers: File[]) => Promise<void>;
  champ: RefObject<HTMLTextAreaElement | null>;
  children: ReactNode;
}) {
  return (
    <FileInput
      multiple
      accept={TYPES_IMAGE.join(",")}
      value={AUCUN_FICHIER}
      onValueChange={(_, details) => {
        if (details.added.length) ajouter(details.added).catch(console.error);
      }}
      onReject={(rejetes) => ajouter(rejetes.map((r) => r.file)).catch(console.error)}
      // Les annonces de UI SDK doubleraient celles de l'aperçu et des refus.
      announcement={() => null}
      className="contents"
    >
      {/* La zone de dépôt du projet est dessinée (filet, texte centré) : ici, elle n'impose rien au formulaire. */}
      <FileInputDropzone pasteTarget={() => champ.current} className="group/depot contents text-left text-[length:inherit] text-inherit">
        {children}
      </FileInputDropzone>
    </FileInput>
  );
}

const AUCUN_FICHIER: File[] = [];

// Bouton « Ajouter une capture » (dans une ZoneCaptures) : ouvre le choix de fichiers, plusieurs à la fois, images
// seulement. `icone` : l'icône seule (champ de réponse, plus étroit), le nom accessible garde le libellé.
export function BoutonCapture({ complet, aide, icone = false }: { complet: boolean; aide: string; icone?: boolean }) {
  return (
    <FileInputTrigger
      disabled={complet}
      size={icone ? "icon" : "default"}
      aria-describedby={aide}
      aria-label={icone ? "Ajouter une capture" : undefined}
      title={icone ? "Ajouter une capture" : undefined}
    >
      <ImagePlus data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
      {icone ? null : "Ajouter une capture"}
    </FileInputTrigger>
  );
}

// Aperçu des captures avant publication : vignettes carrées de 72 px, anneau et avancement pendant l'envoi, croix
// pour retirer chacune.
export function ApercuCaptures({ captures, retirer }: { captures: CaptureAJoindre[]; retirer: (cle: string) => void }) {
  const id = useId();
  if (!captures.length) return null;
  return (
    <div className="grid gap-1.5">
      <p id={id} className="texte-meta text-ink-3">
        Captures à joindre <span className="donnee">{captures.length}</span>
        <span className="donnee"> / {MAX_IMAGES_PAR_MESSAGE}</span>
      </p>
      <ul aria-labelledby={id} className="flex flex-wrap gap-2">
        {captures.map((c, i) => (
          <li key={c.cle} aria-busy={c.etat === "envoi" || undefined} className="relative size-[72px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (fichier de l'élève), avant tout envoi */}
            <img
              src={c.apercu}
              alt={`Capture ${i + 1} à joindre`}
              className={cn(
                "size-full rounded-tuile border border-line bg-sunken object-cover object-top shadow-pose transition-opacity",
                c.etat === "envoi" && "opacity-55",
              )}
            />
            {c.etat === "envoi" ? (
              <span className="absolute inset-x-1.5 bottom-1.5 grid justify-items-center gap-1.5">
                <Spinner className="text-ink" />
                <span className="h-1 w-full overflow-hidden rounded-full bg-surface/80" aria-hidden="true">
                  <span
                    className="block h-full rounded-full bg-primary transition-[width] duration-300 ease-fil"
                    style={{ width: `${Math.round(c.avancement * 100)}%` }}
                  />
                </span>
                <span className="sr-only">
                  Envoi de la capture {i + 1}
                  {NB}: {pourcentage(c.avancement * 100)}
                </span>
              </span>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => retirer(c.cle)}
              aria-label={`Retirer la capture ${i + 1}`}
              className="absolute -top-2 -right-2 cible-tactile bg-surface shadow-repos"
            >
              <X strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
