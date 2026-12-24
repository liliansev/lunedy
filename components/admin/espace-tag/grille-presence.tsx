"use client";

import { PenLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useOptimistic, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import type { SourcePresence } from "@/generated/prisma/enums";
import { changerPresence } from "@/app/(admin)/admin/groupes/[id]/actions";
import { heureParis, jourCourt, jourLong, jourSemaine, ORIGINE_PRESENCE } from "@/components/admin/espace-tag/affichage";
import { Checkbox } from "@/components/ui/checkbox";
import { toastAnnulable } from "@/components/ui/toast";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { echecAction } from "@/lib/action-echouee";
import { FINE, guillemets, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

type Live = { id: string; titre: string; debut: Date };
type Ligne = { id: string; nom: string; email: string; actif: boolean };
type Case = { evenementId: string; userId: string; source: SourcePresence; notee: Date };
type Etat = { source: SourcePresence; notee: Date } | null;

const cleCase = (evenementId: string, userId: string) => `${evenementId}:${userId}`;
const fraction = (n: number, total: number) => `${n}${FINE}/${FINE}${total}`;

// Grille de présence d'un bootcamp : un participant par ligne, un live commencé par colonne (date courte en en-tête),
// une case par croisement. Cochée = présent ; l'origine se lit au survol et dans le nom de la case (« a rejoint » :
// clic sur « Rejoindre » ; « noté à la main » : cochée ici, marquée d'un crayon). Cocher crée une présence notée à la
// main, décocher la supprime (« Annuler » la rend avec son origine). Mise à jour optimiste : la case bascule tout de
// suite, un refus la remet et le dit. Totaux par participant (« 3 / 5 ») et par live. Dès 640 px de carte, un tableau
// qui défile horizontalement (colonne des noms collée à gauche) ; en dessous, une liste par participant.
export function GrillePresence({
  tagId,
  lives,
  lignes,
  cases,
  maintenant,
}: {
  tagId: string;
  lives: Live[];
  lignes: Ligne[];
  cases: Case[];
  maintenant: Date;
}) {
  const router = useRouter();
  const [, demarrer] = useTransition();
  const base = useMemo(() => new Map<string, Etat>(cases.map((c) => [cleCase(c.evenementId, c.userId), { source: c.source, notee: c.notee }])), [cases]);
  const [etats, appliquer] = useOptimistic(base, (m, { cle, etat }: { cle: string; etat: Etat }) => new Map(m).set(cle, etat));

  const etatDe = (evenementId: string, userId: string) => etats.get(cleCase(evenementId, userId)) ?? null;
  const presence = (evenementId: string, userId: string) => etatDe(evenementId, userId)?.source ?? null;

  function changer(live: Live, ligne: Ligne, present: boolean, retablir?: NonNullable<Etat>) {
    const avant = etatDe(live.id, ligne.id);
    demarrer(async () => {
      appliquer({ cle: cleCase(live.id, ligne.id), etat: present ? (retablir ?? avant ?? { source: "ADMIN", notee: new Date() }) : null });
      try {
        const r = await changerPresence({
          tagId,
          evenementId: live.id,
          userId: ligne.id,
          present,
          ...(retablir ? { retablir: { source: retablir.source, notee: retablir.notee.toISOString() } } : {}),
        });
        if (!r.ok) toast.error(r.erreur);
        else if (!present && avant) {
          toastAnnulable(`Présence de ${ligne.nom} au live du ${jourCourt(live.debut, maintenant)} retirée.`, () => changer(live, ligne, true, avant));
        }
      } catch (erreur) {
        toast.error(echecAction("groupe d’accès, présence aux lives", erreur));
      }
      router.refresh();
    });
  }

  const presentsDe = (ligne: Ligne) => lives.filter((l) => presence(l.id, ligne.id)).length;
  const presentsAu = (live: Live) => lignes.filter((p) => presence(live.id, p.id)).length;

  // Nom de la case pour les lecteurs d'écran : qui, quel live, et l'origine si la case est cochée.
  const nomCase = (live: Live, ligne: Ligne, source: SourcePresence | null) =>
    `${ligne.nom}, live ${guillemets(typographie(live.titre))} du ${jourLong(live.debut)} à ${heureParis(live.debut)}${source ? ` (${ORIGINE_PRESENCE[source]})` : ""}`;

  const caseDe = (live: Live, ligne: Ligne) => {
    const source = presence(live.id, ligne.id);
    return (
      <span className="inline-flex items-center gap-1" title={source ? `Présent, ${ORIGINE_PRESENCE[source]}` : "Absent"}>
        <Checkbox checked={source !== null} onCheckedChange={(coche) => changer(live, ligne, coche === true)} aria-label={nomCase(live, ligne, source)} />
        <PenLine className={cn("size-3 flex-none text-ink-3", source !== "ADMIN" && "invisible")} strokeWidth={1.75} aria-hidden="true" />
      </span>
    );
  };

  const nomParticipant = (ligne: Ligne) => (
    <span className="grid min-w-0">
      <Link
        href={`/admin/eleves/${ligne.id}`}
        className="relative truncate text-sm font-semibold transition-colors hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
      >
        {ligne.nom}
      </Link>
      <span className="texte-meta truncate text-ink-3">{ligne.actif ? ligne.email : `Accès terminé · ${ligne.email}`}</span>
    </span>
  );

  return (
    <div className="grid">
      {/* Tableau dès 640 px de carte : colonne des noms collée à gauche, la région défile s'il y a beaucoup de lives */}
      <div className="hidden @min-[640px]:block">
        <Table etiquette="Grille de présence aux lives" className="w-auto min-w-full">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="sticky left-0 z-[1] w-[240px] min-w-[200px] px-4">
                Participant
              </TableHead>
              {lives.map((l) => (
                <TableHead key={l.id} scope="col" className="h-auto px-2 py-2 text-center normal-case" title={typographie(l.titre)}>
                  <span className="sr-only">
                    {typographie(l.titre)}, {jourLong(l.debut)} à{" "}
                  </span>
                  <span aria-hidden="true" className="donnee block text-xs text-ink-2">
                    {jourCourt(l.debut, maintenant)}
                  </span>
                  <span className="donnee block text-xs text-ink-3">{heureParis(l.debut)}</span>
                </TableHead>
              ))}
              <TableHead scope="col" className="px-4 text-right">
                Total
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lignes.map((p) => (
              <TableRow key={p.id} className="group">
                <TableCell className="sticky left-0 z-[1] max-w-[240px] bg-surface px-4 py-2.5 transition-colors duration-150 ease-fil group-hover:bg-hover">
                  {nomParticipant(p)}
                </TableCell>
                {lives.map((l) => (
                  <TableCell key={l.id} className="px-2 py-2.5 text-center">
                    {caseDe(l, p)}
                  </TableCell>
                ))}
                <TableCell className="px-4 text-right">
                  <span className="sr-only">Présent à </span>
                  <span className="donnee text-ink-2">{fraction(presentsDe(p), lives.length)}</span>
                  <span className="sr-only"> lives</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="hover:bg-transparent">
              <TableCell className="sticky left-0 z-[1] bg-surface-2 px-4 texte-meta font-medium text-ink-2">Présents</TableCell>
              {lives.map((l) => (
                <TableCell key={l.id} className="px-2 text-center">
                  <span className="donnee text-xs text-ink-2">{fraction(presentsAu(l), lignes.length)}</span>
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      {/* Téléphone (moins de 640 px de carte) : une liste par participant, un live par ligne */}
      <ul className="grid @min-[640px]:hidden" aria-label="Présence aux lives, par élève">
        {lignes.map((p) => (
          <li key={p.id} className="grid border-b border-line">
            <div className="flex items-center justify-between gap-3 bg-surface-2 px-4 py-2.5">
              {nomParticipant(p)}
              <span className="donnee flex-none text-ink-2">
                <span className="sr-only">Présent à </span>
                {fraction(presentsDe(p), lives.length)}
                <span className="sr-only"> lives</span>
              </span>
            </div>
            <ul className="grid">
              {lives.map((l) => {
                const source = presence(l.id, p.id);
                return (
                  <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line px-4 py-2.5">
                    <span className="grid min-w-0">
                      <span className="donnee text-xs text-ink-2">
                        {jourSemaine(l.debut, maintenant)} · {heureParis(l.debut)}
                      </span>
                      <span className="line-clamp-2 text-sm">{typographie(l.titre)}</span>
                    </span>
                    <span className="flex items-center gap-2.5">
                      <span className="texte-meta text-ink-3" aria-hidden="true">
                        {source ? ORIGINE_PRESENCE[source] : "absent"}
                      </span>
                      <Checkbox checked={source !== null} onCheckedChange={(coche) => changer(l, p, coche === true)} aria-label={nomCase(l, p, source)} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      <p className="texte-meta border-t border-line px-4 py-2.5 text-ink-3 @min-[640px]:border-t-0">
        Case cochée{FINE}: présent. Sans crayon, l’élève a cliqué sur «{FINE}Rejoindre{FINE}»{FINE}; avec le crayon
        <PenLine className="mx-1 inline size-3 align-[-1px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">(crayon)</span>, la présence a été notée à la main. Décocher retire la présence.
      </p>
    </div>
  );
}
