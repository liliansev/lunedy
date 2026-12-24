"use client";

import { CircleAlert, Plus, RotateCcw, Send, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Annonce, BlocSortie, BonResultat, BoutonCopier, ChampCode, EnteteSortie } from "@/components/bac-a-sable/elements";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat, type TonEtat } from "@/components/etat";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { AFFICHAGE_MAX, construireAdresse, envoyerRequete, type Parametre, type ReponseHttp } from "@/lib/bac-a-sable/http";
import { contient, formaterJson, lireJson, tailleLisible } from "@/lib/bac-a-sable/json";
import { FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { ConfigHttp } from "@/lib/validations/bac-a-sable";

type Methode = ConfigHttp["methode"];
type EtatHttp = { phase: "pret" } | { phase: "en-cours"; precedente: ReponseHttp | null } | { phase: "fini"; reponse: ReponseHttp };

// Le texte du statut manque souvent (HTTP/2) : les plus courants, en français.
const STATUTS: Record<number, string> = {
  200: "OK",
  201: "Créé",
  202: "Accepté",
  204: "Sans contenu",
  301: "Déplacé",
  302: "Redirigé",
  304: "Inchangé",
  400: "Requête invalide",
  401: "Non authentifié",
  403: "Interdit",
  404: "Introuvable",
  405: "Méthode refusée",
  409: "Conflit",
  422: "Données refusées",
  429: "Trop de requêtes",
  500: "Erreur du serveur",
  502: "Passerelle en erreur",
  503: "Service indisponible",
  504: "Délai dépassé",
};

function tonStatut(statut: number): TonEtat {
  if (statut < 300) return "succes";
  if (statut < 400) return "neutre";
  return "erreur";
}

// Mini HTTP Request : méthode, adresse, paramètres de requête en lignes (ajout, retrait), corps JSON pour un POST.
// L'appel part du navigateur de l'élève : statut, durée, taille et réponse mise en forme (longue : elle défile).
export function BacHttp({ config }: { config: ConfigHttp }) {
  const id = useId();
  const parametresOrigine = useMemo(
    () => Object.entries(config.parametres).map(([nom, valeur], i): Parametre => ({ id: i, nom, valeur })),
    [config.parametres],
  );
  const corpsOrigine = useMemo(() => (config.corps === undefined ? "{\n  \n}" : formaterJson(config.corps)), [config.corps]);
  const [methode, setMethode] = useState<Methode>(config.methode);
  const [url, setUrl] = useState(config.url);
  const [parametres, setParametres] = useState(parametresOrigine);
  const [corps, setCorps] = useState(corpsOrigine);
  const [etat, setEtat] = useState<EtatHttp>({ phase: "pret" });
  const prochainId = useRef(parametresOrigine.length);
  const controleur = useRef<AbortController | null>(null);
  const boutonAjouter = useRef<HTMLButtonElement>(null);
  const champCorps = useRef<HTMLTextAreaElement>(null);
  const lignes = useRef(new Map<number, HTMLInputElement>());
  useEffect(() => () => controleur.current?.abort(), []);

  const adresse = construireAdresse(url, parametres);
  const lectureCorps = methode === "POST" && corps.trim() ? lireJson(corps) : null;

  function changerParametre(idParametre: number, champ: "nom" | "valeur", valeur: string) {
    setParametres((liste) => liste.map((p) => (p.id === idParametre ? { ...p, [champ]: valeur } : p)));
  }

  function ajouterParametre() {
    const nouveau = prochainId.current++;
    setParametres((liste) => [...liste, { id: nouveau, nom: "", valeur: "" }]);
    requestAnimationFrame(() => lignes.current.get(nouveau)?.focus());
  }

  function retirerParametre(idParametre: number) {
    setParametres((liste) => liste.filter((p) => p.id !== idParametre));
    boutonAjouter.current?.focus();
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!adresse.ok) return setEtat({ phase: "fini", reponse: { ok: false, message: adresse.message } });
    if (lectureCorps && !lectureCorps.ok) return setEtat({ phase: "fini", reponse: { ok: false, message: `Corps${FINE}: ${lectureCorps.message}`, detail: lectureCorps.detail } });
    controleur.current?.abort();
    const c = new AbortController();
    controleur.current = c;
    setEtat((prec) => ({ phase: "en-cours", precedente: prec.phase === "fini" ? prec.reponse : prec.phase === "en-cours" ? prec.precedente : null }));
    const reponse = await envoyerRequete({
      methode,
      href: adresse.href,
      corps: lectureCorps?.ok ? JSON.stringify(lectureCorps.valeur) : undefined,
      signal: c.signal,
    });
    if (c.signal.aborted) return;
    setEtat({ phase: "fini", reponse });
  }

  const enCours = etat.phase === "en-cours";
  const reponse = etat.phase === "fini" ? etat.reponse : etat.phase === "en-cours" ? etat.precedente : null;
  const recue = reponse?.ok ? reponse : null;
  const bon = recue !== null && !enCours && config.attendu !== undefined && recue.json !== undefined && contient(recue.json, config.attendu);
  const texteReponse = recue ? (recue.json !== undefined ? formaterJson(recue.json) : recue.texte) : "";
  const tronquee = texteReponse.length > AFFICHAGE_MAX;
  const libelleStatut = recue ? `${recue.statut} ${STATUTS[recue.statut] ?? recue.texteStatut}`.trim() : "";
  const duree = recue ? `${formaterNombre(Math.max(1, Math.round(recue.duree)))}${INSECABLE}ms` : "";

  let annonce = "";
  if (etat.phase === "fini") {
    annonce = etat.reponse.ok ? `Réponse ${libelleStatut} en ${duree}.${bon ? " Bon résultat." : ""}` : `Erreur${FINE}: ${etat.reponse.message}`;
  }

  return (
    <form onSubmit={envoyer} className="grid gap-4" noValidate>
      <div className="grid gap-3 @min-[480px]/bac:grid-cols-[auto_minmax(0,1fr)] @min-[480px]/bac:items-end">
        <div className="grid gap-1.5">
          <p className="texte-meta flex min-h-5 items-center font-semibold text-ink" aria-hidden="true">
            Méthode
          </p>
          <ControleSegmente
            etiquette="Méthode"
            valeur={methode}
            onChange={(v) => setMethode(v as Methode)}
            elements={[
              { valeur: "GET", libelle: "GET" },
              { valeur: "POST", libelle: "POST" },
            ]}
            className="font-mono"
          />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-url`} className="block min-h-5 leading-snug text-ink">
            Adresse
            <span className="ml-2 font-normal text-ink-3">URL</span>
          </Label>
          <Input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-describedby={`${id}-adresse`}
            aria-invalid={!adresse.ok && url.trim() !== "" ? true : undefined}
            className="font-mono text-[0.875rem]"
          />
        </div>
      </div>

      <fieldset className="grid min-w-0 gap-2">
        <legend className="texte-meta mb-1.5 font-semibold text-ink">Paramètres de requête</legend>
        {parametres.length ? (
          <ul className="grid gap-2">
            {parametres.map((p, i) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                <Input
                  ref={(el) => {
                    if (el) lignes.current.set(p.id, el);
                    else lignes.current.delete(p.id);
                  }}
                  aria-label={`Nom du paramètre ${i + 1}`}
                  placeholder="nom"
                  value={p.nom}
                  onChange={(e) => changerParametre(p.id, "nom", e.target.value)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  className="font-mono text-[0.875rem]"
                />
                <Input
                  aria-label={`Valeur du paramètre ${p.nom.trim() || i + 1}`}
                  placeholder="valeur"
                  value={p.valeur}
                  onChange={(e) => changerParametre(p.id, "valeur", e.target.value)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  className="font-mono text-[0.875rem]"
                />
                <Button type="button" variant="ghost" size="icon" aria-label={`Retirer le paramètre ${p.nom.trim() || i + 1}`} onClick={() => retirerParametre(p.id)}>
                  <X strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="texte-meta text-ink-3">Aucun paramètre{FINE}: l’adresse est appelée telle quelle.</p>
        )}
        <Button ref={boutonAjouter} type="button" variant="outline" size="sm" className="w-fit" onClick={ajouterParametre}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter un paramètre
        </Button>
      </fieldset>

      {methode === "POST" ? (
        <ChampCode
          ref={champCorps}
          id={`${id}-corps`}
          libelle="Corps"
          precision="JSON"
          value={corps}
          onChange={(e) => setCorps(e.target.value)}
          erreur={lectureCorps && !lectureCorps.ok ? lectureCorps : null}
          className="max-h-[300px]"
          action={
            corps !== corpsOrigine ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCorps(corpsOrigine);
                  champCorps.current?.focus();
                }}
              >
                <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                Revenir au corps d’origine
              </Button>
            ) : null
          }
        />
      ) : null}

      <p id={`${id}-adresse`} className={cn("texte-meta min-w-0", adresse.ok || !url.trim() ? "text-ink-3" : "text-error")}>
        {adresse.ok ? (
          <>
            Adresse appelée{FINE}: <span className="font-mono text-xs break-all text-ink-2">{adresse.href}</span>
          </>
        ) : (
          typographie(adresse.message)
        )}
      </p>

      <div>
        <Button type="submit" chargement={enCours}>
          <Send strokeWidth={1.75} aria-hidden="true" />
          Envoyer
        </Button>
      </div>

      <div className="grid gap-1.5">
        <EnteteSortie titre="Réponse">
          {enCours ? (
            <span className="texte-meta inline-flex items-center gap-2 text-ink-3">
              <Spinner />
              Envoi…
            </span>
          ) : recue ? (
            <>
              <Etat ton={tonStatut(recue.statut)}>
                <span className="font-mono">{libelleStatut}</span>
              </Etat>
              <span className="donnee text-ink-3">
                {duree} · {tailleLisible(recue.taille)}
              </span>
            </>
          ) : null}
          {bon ? <BonResultat /> : null}
          {recue && !enCours && texteReponse ? <BoutonCopier valeur={texteReponse} libelle="Copier la réponse" /> : null}
        </EnteteSortie>
        <div className={cn("grid gap-1.5 transition-opacity duration-150 ease-fil", enCours && reponse && "opacity-60")}>
          {!reponse ? (
            <p className="texte-meta rounded-lg border border-dashed border-line-strong px-4 py-3 text-ink-3">Envoyez la requête pour voir la réponse de l’API.</p>
          ) : reponse.ok ? (
            <>
              <BlocSortie libelle="Réponse de l’API" className="max-h-[420px]">
                {texteReponse ? texteReponse.slice(0, AFFICHAGE_MAX) : <span className="text-on-canvas-2">(réponse vide)</span>}
              </BlocSortie>
              {tronquee ? (
                <p className="texte-meta text-ink-3">
                  {`Réponse longue${FINE}: seuls les ${formaterNombre(AFFICHAGE_MAX)} premiers caractères sont affichés. «${FINE}Copier${FINE}» prend toute la réponse.`}
                </p>
              ) : null}
            </>
          ) : (
            <Alert variant="erreur" role="none">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle className="font-medium">{typographie(reponse.message)}</AlertTitle>
              {reponse.detail ? (
                <AlertDescription>
                  <code className="font-mono text-[0.8125rem] break-words text-ink">{reponse.detail}</code>
                </AlertDescription>
              ) : null}
            </Alert>
          )}
        </div>
      </div>
      <Annonce>{annonce}</Annonce>
    </form>
  );
}
