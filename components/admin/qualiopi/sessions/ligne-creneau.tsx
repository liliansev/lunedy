"use client";

import { Check, ChevronDown, ExternalLink, MonitorPlay, TriangleAlert } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button, buttonVariants } from "@/components/admin/controles";
import type { SalleLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cardVariants } from "@/components/ui/card";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { initiales } from "@/lib/initiales";
import { styleMatiere } from "@/lib/matiere";
import { formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { momentDuJour } from "@/lib/heure-paris";
import { cn } from "@/lib/utils";

// Moment d'un créneau, calculé par le serveur
export type MomentCreneau = "en_cours" | "a_venir" | "passe";
// Formateur attendu ou qui a signé : `le`, date de sa signature
export type AnimateurLigne = { id: string; nom: string; le: string | null };

// Classes des deux boutons d'`actions` : au téléphone, ils se posent eux-mêmes dans la grille de la ligne. « Signer »
// partage la ligne des salles, à leur droite ; sans salle, il s'aligne sur le titre.
export const PLACE_SIGNER =
  "signer relative flex flex-none items-center gap-1.5 @max-[759px]:col-span-3 @max-[759px]:col-start-2 @max-[759px]:row-start-2 @max-[759px]:self-start @max-[759px]:justify-self-start @max-[759px]:group-has-[[data-salles]]/creneau:justify-self-end";
export const PLACE_MENU = "relative @max-[759px]:col-start-3 @max-[759px]:row-start-1";

const TITRES = { a_signer: "À signer", en_cours: "En cours", ouverte: "Signature encore ouverte", a_venir: "À venir", passe: "Passés" };

// Créneaux rangés par moment : ceux qui attendent une signature maintenant (`aSigner`), en cours, finis mais encore à
// signer (`ferme`), à venir (le plus proche d'abord), puis passés (le plus récent d'abord)
export function ListeCreneaux<T extends { id: string; moment: MomentCreneau; ferme: string | null }>({
  creneaux,
  ligne,
  aSigner = () => false,
}: {
  creneaux: T[];
  ligne: (creneau: T) => ReactNode;
  aSigner?: (creneau: T) => boolean;
}) {
  const base = useId();
  const rang = (c: T) => (aSigner(c) ? "a_signer" : c.moment === "passe" && c.ferme ? "ouverte" : c.moment);
  return (["a_signer", "en_cours", "ouverte", "a_venir", "passe"] as const).map((moment) => {
    const lignes = creneaux.filter((c) => rang(c) === moment);
    if (!lignes.length) return null;
    return (
      <section key={moment} aria-labelledby={`${base}-${moment}`} className="grid gap-2.5">
        <h2 id={`${base}-${moment}`} className="text-sm font-semibold text-ink">
          {TITRES[moment]}
          <span className="ml-2 font-normal text-ink-3 tabular-nums">{formaterNombre(lignes.length)}</span>
        </h2>
        <ul className={cn(cardVariants({ variant: "cadre" }), "overflow-hidden dark:border-line-strong")}>
          {(moment === "passe" ? lignes.toReversed() : lignes).map((c) => (
            <li key={c.id} className="border-t border-line first:border-t-0">
              {ligne(c)}
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

// Un créneau : sa date, ce qui s'y passe, qui l'anime et combien ont signé, sur une ligne. Le reste (signatures datées,
// salles et leurs groupes, ce qui est à régler) se déplie. Les salles d'un créneau en cours ou à venir s'ouvrent d'un clic
// sans déplier. Même dessin dans l'administration et dans l'espace formateur.
export function LigneCreneau({
  jour,
  debut,
  fin,
  intitule,
  live,
  moment,
  ferme,
  animateurs,
  signatures,
  attendus,
  salles,
  alertes,
  actions,
  onModifier,
  children,
}: {
  // « mar. 13 oct. »
  jour: string;
  debut: string;
  fin: string;
  intitule: string | null;
  live: string | null;
  moment: MomentCreneau;
  // Heure où la signature se ferme, tant qu'elle est ouverte
  ferme: string | null;
  animateurs: AnimateurLigne[];
  signatures: number;
  attendus: number;
  salles: SalleLigne[];
  alertes: string[];
  actions: ReactNode;
  // « Modifier le créneau », sous ce qui est à régler
  onModifier?: () => void;
  children?: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const [semaine, numero, mois] = jour.split(/\s/).map((m) => m.replace(".", ""));
  // Fini, mais la signature court encore : la ligne garde sa teinte et dit jusqu'à quand
  const ouverte = moment === "passe" && ferme !== null;
  const passe = moment === "passe" && !ouverte;
  const manque = ouverte && signatures < attendus;
  const titre = intitule ? typographie(intitule) : momentDuJour(debut, fin);
  const personne = attendus === 0;
  return (
    <div>
      <div className="group/creneau relative grid grid-cols-[40px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 px-ligne py-2 has-[[data-deplier]:hover]:bg-hover @min-[760px]:grid-cols-[40px_minmax(0,1fr)_172px_112px_132px_auto] @min-[760px]:gap-x-4 @min-[760px]:has-[.avec-qr]:grid-cols-[40px_minmax(0,1fr)_172px_112px_auto_auto]">
        <span
          aria-hidden="true"
          style={passe || moment === "en_cours" ? undefined : styleMatiere("bleu")}
          className={cn(
            "grid justify-items-center gap-0.5 rounded-md py-1.5 leading-none",
            passe ? "bg-surface-2 text-ink-2" : moment === "en_cours" ? "bg-live text-on-live" : "bg-(--matiere) text-encre-matiere",
          )}
        >
          <span className={cn("text-xs leading-none font-medium", passe && "text-ink-3")}>{mois}</span>
          <span className="text-base leading-none font-semibold tabular-nums">{numero}</span>
        </span>

        <div className="grid min-w-0 gap-0.5">
          <button
            type="button"
            data-deplier=""
            aria-expanded={ouvert}
            aria-controls={id}
            className="min-w-0 cursor-pointer text-left text-sm leading-snug font-semibold text-pretty text-ink outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            onClick={() => setOuvert(!ouvert)}
          >
            {titre}
            <span className="sr-only">, {jour}</span>
          </button>
          <span className="texte-meta flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-ink-3">
            <span className="whitespace-nowrap tabular-nums">
              {semaine}. {debut} à{INSECABLE}
              {fin}
            </span>
            {/* Au téléphone, le compte des signatures suit l'heure ; plus large, il a sa colonne */}
            <span className="whitespace-nowrap @min-[760px]:hidden">
              {personne ? (
                "Personne d’attendu"
              ) : (
                <>
                  <span className={cn("font-medium tabular-nums", manque ? "text-warn-text" : "text-ink-2")}>
                    {formaterNombre(signatures)}/{formaterNombre(attendus)}
                  </span>{" "}
                  signé{signatures > 1 ? "s" : ""}
                </>
              )}
            </span>
            {ouverte ? <span className="whitespace-nowrap">jusqu’à {ferme}</span> : null}
            {alertes.length ? (
              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-warn-text">
                <TriangleAlert className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                {alertes.length}
                {INSECABLE}à régler
              </span>
            ) : null}
          </span>
        </div>

        <div className="hidden min-w-0 @min-[760px]:block">
          <Animateurs animateurs={animateurs} />
        </div>
        <div className="hidden gap-1.5 @min-[760px]:grid">
          {personne ? (
            <span className="text-xs whitespace-nowrap text-ink-3">Personne d’attendu</span>
          ) : (
            <>
              <span className="text-xs whitespace-nowrap text-ink-3">
                <span className={cn("font-semibold tabular-nums", manque ? "text-warn-text" : "text-ink")}>
                  {formaterNombre(signatures)}/{formaterNombre(attendus)}
                </span>{" "}
                {signatures > 1 ? "signatures" : "signature"}
              </span>
              <Progress
                value={attendus ? Math.round((signatures / attendus) * 100) : 0}
                taille="fine"
                aria-label={`${signatures} stagiaires sur ${attendus} ont signé`}
              >
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
            </>
          )}
        </div>

        {/* Au téléphone, `actions` se défait : « Signer » passe sous le titre, le menu reste à droite */}
        <div className="contents @min-[760px]:relative @min-[760px]:flex @min-[760px]:items-center @min-[760px]:justify-end @min-[760px]:gap-1.5">
          {actions}
        </div>
        <ChevronDown
          className={cn(
            "pointer-events-none col-start-4 row-start-1 size-4 flex-none text-ink-3 transition-transform duration-150 @min-[760px]:col-start-6",
            ouvert && "rotate-180",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />

        {!passe && salles.length ? (
          // Sa marge de droite passe au-dessus de « Signer » : seuls les liens prennent le toucher
          <ul
            data-salles=""
            className="pointer-events-none relative col-start-2 col-end-[-1] row-start-2 flex flex-wrap gap-2 justify-self-start @max-[759px]:group-has-[.signer]/creneau:pr-26 @max-[759px]:group-has-[.avec-qr]/creneau:pr-36"
            aria-label="Salles de réunion"
          >
            {salles.map((s) => (
              <li key={s.id} className="pointer-events-auto max-w-full">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "relative cible-tactile max-w-full")}
                >
                  <span className="min-w-0 truncate">{typographie(s.libelle)}</span>
                  <ExternalLink className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                  <span className="sr-only">, ouvrir la réunion (nouvel onglet)</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div id={id} hidden={!ouvert} className="border-t border-line bg-surface-2 px-ligne py-4">
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 @min-[760px]:grid-cols-2">
          {alertes.length ? (
            <div className="grid min-w-0 justify-items-start gap-2 @min-[760px]:col-span-2">
              <h3 className="text-xs font-medium text-ink-3">À régler</h3>
              <ul className="grid gap-1.5 text-sm text-ink">
                {alertes.map((a) => (
                  <li key={a} className="flex items-start gap-2">
                    <TriangleAlert className="mt-0.5 size-4 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />
                    <span className="min-w-0">{a}</span>
                  </li>
                ))}
              </ul>
              {onModifier ? (
                <Button variant="outline" size="sm" onClick={onModifier}>
                  Modifier le créneau
                </Button>
              ) : null}
            </div>
          ) : null}
          {animateurs.length ? (
            <div className="grid min-w-0 content-start gap-2">
              <h3 className="text-xs font-medium text-ink-3">{animateurs.length > 1 ? "Formateurs" : "Formateur"}</h3>
              <ul className="grid gap-2.5">
                {animateurs.map((a) => (
                  <li key={a.id} className="flex min-w-0 items-center gap-2.5">
                    <Portrait animateur={a} />
                    <span className="grid min-w-0">
                      <span className="truncate text-sm text-ink">{a.nom}</span>
                      <span className="texte-meta text-ink-3">
                        {a.le ? `Signé le ${a.le}` : moment === "a_venir" ? "Signera le jour même" : "Pas encore signé"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {salles.length ? (
            <div className="grid min-w-0 content-start gap-2">
              <h3 className="text-xs font-medium text-ink-3">{salles.length > 1 ? "Salles" : "Salle"}</h3>
              <ul className="grid gap-2.5">
                {salles.map((s) => (
                  <li key={s.id} className="grid min-w-0">
                    <span className="truncate text-sm text-ink">{typographie(s.libelle)}</span>
                    <span className="texte-meta truncate text-ink-3">{s.qui ?? "Ouverte à tous"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {live ? (
            <p className="flex min-w-0 items-center gap-2 text-sm text-ink-2 @min-[760px]:col-span-2">
              <MonitorPlay className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 truncate">Live lié, {typographie(live)}</span>
            </p>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}

// Initiales d'un formateur, cochées une fois son créneau signé
function Portrait({ animateur }: { animateur: AnimateurLigne }) {
  return (
    <span className="relative flex-none" aria-hidden="true">
      <Avatar size="sm">
        <AvatarFallback className="text-[0.6875rem]">{initiales(animateur.nom)}</AvatarFallback>
      </Avatar>
      {animateur.le ? (
        <span className="absolute -right-1 -bottom-1 grid size-3.5 place-items-center rounded-full bg-success text-surface ring-2 ring-surface">
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      ) : null}
    </span>
  );
}

function Animateurs({ animateurs }: { animateurs: AnimateurLigne[] }) {
  if (!animateurs.length) return <span className="texte-meta text-ink-3">Sans formateur</span>;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex gap-1.5">
        {animateurs.slice(0, 3).map((a) => (
          <Portrait key={a.id} animateur={a} />
        ))}
      </span>
      <span className="min-w-0 truncate text-sm text-ink-2" aria-hidden="true">
        {animateurs.length > 1 ? `${animateurs.length}${INSECABLE}formateurs` : animateurs[0]!.nom}
      </span>
      <span className="sr-only">{animateurs.map((a) => `${a.nom}, ${a.le ? "a signé" : "n’a pas signé"}`).join(" ; ")}</span>
    </span>
  );
}
