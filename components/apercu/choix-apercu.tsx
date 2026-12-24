"use client";

import { KeyRound, LogIn, RotateCcw, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type CiblesApercu, ciblesVoirEnTantQue, voirEnTantQue } from "@/components/apercu/actions";
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { echecAction } from "@/lib/action-echouee";
import { LONGUEUR_MAX, LONGUEUR_MIN } from "@/lib/recherche-bornes";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Contenu de la fenêtre « Voir en tant que » : les groupes d'accès, puis les élèves cherchés. Même mécanique que la
// recherche de l'administration (components/admin/recherche/recherche-admin.tsx) : action serveur 200 ms après la frappe,
// réponses périmées ignorées, flèches, Entrée, Échap. Chargé à la demande par components/apercu/voir-en-tant-que.tsx :
// seul un admin s'en sert, un élève n'a pas à le télécharger.

const ATTENTE_MS = 200;

type Reponse = ({ q: string; essai: number } & CiblesApercu) | { q: string; essai: number; erreur: string; session: boolean };
const REESSAYER = "reessayer";
const CONNEXION = "se-reconnecter";
const cleGroupe = (id: string) => `groupe:${id}`;
const cleEleve = (id: string) => `eleve:${id}`;

export function Choix() {
  const champ = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState("");
  const [essai, setEssai] = useState(0);
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [selection, setSelection] = useState("");
  // Cible en cours d'ouverture (sa clé), puis l'éventuel refus du serveur (groupe archivé, élève disparu)
  const [ouverture, setOuverture] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const numero = useRef(0);
  const q = saisie.trim().slice(0, LONGUEUR_MAX);
  const cherche = q.length >= LONGUEUR_MIN;

  // Sans saisie : tous les groupes, tout de suite. Avec : 200 ms après la dernière frappe. Seule la réponse la plus
  // récente s'affiche.
  useEffect(() => {
    const n = ++numero.current;
    const minuteur = setTimeout(
      () => {
        ciblesVoirEnTantQue({ q })
          .then((r) => {
            if (n !== numero.current) return;
            if (!r.ok) {
              setReponse({ q, essai, erreur: r.erreur, session: r.session === true });
              return setSelection(r.session ? CONNEXION : REESSAYER);
            }
            setReponse({ q, essai, ...r.donnees });
            const premier = r.donnees.eleves[0] ? cleEleve(r.donnees.eleves[0].id) : r.donnees.groupes[0] ? cleGroupe(r.donnees.groupes[0].id) : "";
            // Avec une saisie, le premier résultat est choisi d'office (Entrée l'ouvre) ; sans, rien : on lit d'abord.
            setSelection(q ? premier : "");
          })
          .catch((erreur: unknown) => {
            const message = echecAction("voir en tant que, liste des cibles", erreur);
            if (n !== numero.current) return;
            setReponse({ q, essai, erreur: message, session: false });
            setSelection(REESSAYER);
          });
      },
      q ? ATTENTE_MS : 0,
    );
    return () => clearTimeout(minuteur);
  }, [q, essai]);

  const aJour = reponse?.q === q && reponse.essai === essai;
  const enCours = !aJour;
  const echec = aJour && reponse && "erreur" in reponse ? reponse : null;
  const affichee = reponse && !("erreur" in reponse) ? reponse : null;
  const rien = aJour && affichee && !affichee.groupes.length && !affichee.eleves.length;

  function ouvrir(cle: string, cible: { type: "groupe" | "eleve"; id: string }) {
    if (ouverture) return;
    setOuverture(cle);
    setRefus(null);
    voirEnTantQue(cible)
      .then((r) => {
        // Chargement complet (pas router.push) : la mise en page, les tiroirs et la bande repartent de l'aperçu ouvert.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- chargement complet voulu
        if (r.ok) return window.location.assign("/");
        setOuverture(null);
        setRefus(r.erreur);
      })
      .catch((erreur: unknown) => {
        setOuverture(null);
        setRefus(echecAction("ouverture de l’aperçu", erreur));
      });
  }

  const annonce = ouverture
    ? "Ouverture de l’aperçu"
    : refus
      ? refus
      : enCours
        ? "Chargement"
        : echec
          ? echec.erreur
          : affichee
            ? `${affichee.groupes.length} groupe${affichee.groupes.length > 1 ? "s" : ""} d’accès, ${affichee.eleves.length} élève${affichee.eleves.length > 1 ? "s" : ""}`
            : "";

  return (
    <Command
      filter={false}
      loop
      value={selection || null}
      onValueChange={(v) => setSelection(v ?? "")}
      query={saisie}
      onQueryChange={setSaisie}
      status={enCours ? "loading" : undefined}
      announcement={() => null}
      className="rounded-none bg-transparent p-2"
    >
      <CommandInput
        ref={champ}
        aria-label="Groupe d’accès ou élève à voir"
        maxLength={LONGUEUR_MAX}
        placeholder="Groupe d’accès, nom ou adresse d’un élève"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
      {refus ? (
        <p role="alert" className="px-2 pt-1 pb-2 text-sm text-error">
          {refus}
        </p>
      ) : null}
      <CommandEmpty className="px-2 py-6 text-center">
        {(etat) =>
          !etat.empty ? null : enCours || !reponse ? (
            <span className="inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Chargement…
            </span>
          ) : rien ? (
            <span className="grid gap-1">
              <span className="font-medium text-ink">
                {!q
                  ? "Aucun groupe d’accès"
                  : cherche
                    ? `Aucun groupe ni élève pour ${guillemets(q.length > 40 ? `${q.slice(0, 39)}…` : q)}`
                    : `Aucun groupe d’accès pour ${guillemets(q)}`}
              </span>
              {/* Sous le seuil, les élèves ne sont pas encore cherchés : ne pas annoncer un échec (repasse du 2026-12-05) */}
              <span className="text-ink-3">
                {!q
                  ? "Tapez le nom ou l’adresse d’un élève"
                  : cherche
                    ? "Essayez un autre nom, ou une adresse e-mail"
                    : "Encore un caractère pour chercher un élève"}
              </span>
            </span>
          ) : null
        }
      </CommandEmpty>
      <CommandList
        aria-label="Groupes d’accès et élèves"
        className={cn("max-h-none min-h-0 flex-1 transition-opacity duration-150", (enCours || ouverture) && affichee && "opacity-60")}
      >
        {echec ? (
          <>
            <div role="presentation" className="px-2 pt-5 pb-3 text-center text-error">
              {echec.erreur}
            </div>
            <CommandGroup>
              {echec.session ? (
                <CommandItem
                  value={CONNEXION}
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- session expirée : tout recharger
                  onSelect={() => window.location.assign("/connexion")}
                  className="rounded-[10px] px-2.5"
                >
                  <CommandItemIcon>
                    <LogIn strokeWidth={1.75} aria-hidden="true" />
                  </CommandItemIcon>
                  <span className="flex-1">Se reconnecter</span>
                </CommandItem>
              ) : (
                <CommandItem
                  value={REESSAYER}
                  onSelect={() => {
                    setSelection("");
                    setEssai((e) => e + 1);
                    champ.current?.focus();
                  }}
                  className="rounded-[10px] px-2.5"
                >
                  <CommandItemIcon>
                    <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                  </CommandItemIcon>
                  <span className="flex-1">Réessayer</span>
                </CommandItem>
              )}
            </CommandGroup>
          </>
        ) : affichee ? (
          <>
            {affichee.eleves.length ? (
              <CommandGroup>
                <CommandGroupLabel>Élèves</CommandGroupLabel>
                {affichee.eleves.map((e) => (
                  <Ligne
                    key={e.id}
                    cle={cleEleve(e.id)}
                    icone={<UserRound className="size-[15px]" strokeWidth={1.75} />}
                    titre={e.nom}
                    detail={e.email}
                    donnee
                    enCours={ouverture === cleEleve(e.id)}
                    bloque={ouverture !== null}
                    choisir={() => ouvrir(cleEleve(e.id), { type: "eleve", id: e.id })}
                  />
                ))}
                {affichee.autresEleves ? (
                  <p role="presentation" className="texte-meta px-2.5 pt-1 pb-2 text-ink-3">
                    {affichee.autresEleves} autre{affichee.autresEleves > 1 ? "s" : ""} élève{affichee.autresEleves > 1 ? "s" : ""}
                    {FINE}: précisez le nom ou l’adresse
                  </p>
                ) : null}
              </CommandGroup>
            ) : null}
            {affichee.groupes.length ? (
              <CommandGroup>
                <CommandGroupLabel>Groupes d’accès</CommandGroupLabel>
                {affichee.groupes.map((g) => (
                  <Ligne
                    key={g.id}
                    cle={cleGroupe(g.id)}
                    icone={<KeyRound className="size-[15px]" strokeWidth={1.75} />}
                    titre={g.nom}
                    detail={g.eleves ? `${g.eleves} élève${g.eleves > 1 ? "s" : ""}` : "Aucun élève"}
                    enCours={ouverture === cleGroupe(g.id)}
                    bloque={ouverture !== null}
                    choisir={() => ouvrir(cleGroupe(g.id), { type: "groupe", id: g.id })}
                  />
                ))}
              </CommandGroup>
            ) : null}
          </>
        ) : null}
      </CommandList>
      <p className="texte-meta mt-1 border-t border-line px-2 pt-2.5 pb-0.5 text-ink-3">
        {cherche || !affichee ? "L’aperçu ne touche pas au compte de l’élève" : "Tapez un nom pour voir comme un élève"}
      </p>
    </Command>
  );
}

function Ligne({
  cle,
  icone,
  titre,
  detail,
  donnee = false,
  enCours,
  bloque,
  choisir,
}: {
  cle: string;
  icone: React.ReactNode;
  titre: string;
  detail: string;
  donnee?: boolean;
  enCours: boolean;
  bloque: boolean;
  choisir: () => void;
}) {
  return (
    <CommandItem value={cle} onSelect={choisir} disabled={bloque && !enCours} className="items-start gap-3 rounded-[10px] px-2.5 py-2">
      <span className="mt-0.5 grid size-7 flex-none place-items-center rounded-md border border-line bg-surface text-ink-2" aria-hidden="true">
        {icone}
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate font-medium text-ink">{titre}</span>
        <span className={cn("texte-meta truncate text-ink-3", donnee && "donnee text-xs")}>{detail}</span>
      </span>
      {enCours ? <Spinner className="mt-1.5" /> : null}
    </CommandItem>
  );
}
