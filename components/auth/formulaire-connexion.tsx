"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowRightLeft, Check, ExternalLink, Mail, RotateCcw, TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EnTeteConnexion } from "@/components/auth/entete-connexion";
import { EtapesConnexion } from "@/components/auth/etapes-connexion";
import { messagerieDe } from "@/components/auth/messageries";
import { PiedCarte } from "@/components/auth/pied-carte";
import { LienContact, SiContact } from "@/components/contact";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth-client";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { EMAIL, FINE, INSECABLE } from "@/lib/typographie";
import { connexionSchema, DUREE_LIEN, DUREE_LIEN_ACHAT, suiteDeConnexion, suiteSure, type ConnexionInput } from "@/lib/validations/connexion";
import { useMarque } from "@/components/marque";

// Better-Auth renvoie ici avec ?error=… quand un lien a expiré ou a déjà servi.
const MESSAGES_LIEN: Record<string, string> = {
  INVALID_TOKEN: "Il a expiré ou a déjà servi.",
  EXPIRED_TOKEN: `Il a expiré${FINE}: un lien ne vaut que ${DUREE_LIEN.libelle}, ${DUREE_LIEN_ACHAT.libelle} après un achat.`,
};

// Retour de Google avec ?google=1&error=… (errorCallbackURL de la connexion avec Google, lib/auth.ts)
const MESSAGES_GOOGLE: Record<string, string> = {
  signup_disabled: `Aucun compte n’existe pour cette adresse Google. Choisissez le compte Google de l’adresse de votre achat, ou recevez un lien par ${EMAIL} ci-dessous.`,
  account_not_linked: `Google n’a pas confirmé cette adresse. Recevez un lien par ${EMAIL} ci-dessous.`,
  access_denied: "Vous avez interrompu la connexion avec Google.",
};

// Délai entre deux liens envoyés : 30 s. La limite de Better-Auth (3 demandes par minute, lib/auth.ts) glisse sur la
// dernière demande acceptée, si bien que 30 s ne suffisent pas toujours (un 429 reste possible au quatrième envoi
// rapproché) : après un refus pour cause de limite, le décompte repart pour la fenêtre entière de 60 s.
const DELAI_RENVOI = 30;
const DELAI_LIMITE = 60;
// Au-delà de la durée de vie du lien, la vue « envoyé » gardée dans l'onglet n'a plus de sens.
const VALIDITE_LIEN_MS = DUREE_LIEN.secondes * 1000;
// Lu dans les gestionnaires d'événements, le minuteur et les lectures de stockage seulement, jamais pendant le rendu.
const horloge = () => Date.now();
// Pointeur fin (souris, pavé) : seul cas où l'on place le curseur dans le champ sans geste de l'élève. Au doigt, un focus
// programmatique sur un champ ouvre le clavier d'iOS : on focalise le conteneur.
const pointeurFin = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const sAbonnerARien = () => () => {};

const Contact = () => <LienContact className="lien" />;

// ——— Vue « envoyé » gardée dans l'onglet (sessionStorage), pour la retrouver si le téléphone a déchargé la page pendant
// le passage à la messagerie. Mémoire du module d'abord (le stockage peut être refusé : navigation privée, réglages),
// stockage ensuite ; lue par useSyncExternalStore (rien côté serveur, puis la valeur de l'onglet).
type Envoi = { email: string; le: number };
const CLE_ENVOI = "lms:connexion:envoi";
let envoiMemoire: Envoi | null | undefined;
const ecouteursEnvoi = new Set<() => void>();

function lireEnvoiStocke(): Envoi | null {
  try {
    const brut = sessionStorage.getItem(CLE_ENVOI);
    if (!brut) return null;
    const lu = JSON.parse(brut) as Partial<Envoi>;
    if (typeof lu.email !== "string" || typeof lu.le !== "number" || horloge() - lu.le > VALIDITE_LIEN_MS) return null;
    return { email: lu.email, le: lu.le };
  } catch {
    return null;
  }
}
function envoiCourant() {
  if (envoiMemoire === undefined) envoiMemoire = lireEnvoiStocke();
  return envoiMemoire;
}
function noterEnvoi(envoi: Envoi | null) {
  envoiMemoire = envoi;
  try {
    if (envoi) sessionStorage.setItem(CLE_ENVOI, JSON.stringify(envoi));
    else sessionStorage.removeItem(CLE_ENVOI);
  } catch {
    // Stockage refusé : la vue tient tant que la page reste ouverte.
  }
  for (const ecouteur of ecouteursEnvoi) ecouteur();
}
function abonnerEnvoi(ecouteur: () => void) {
  ecouteursEnvoi.add(ecouteur);
  return () => {
    ecouteursEnvoi.delete(ecouteur);
  };
}

// ——— Dernière adresse à qui un lien est parti depuis cet appareil (localStorage), proposée après un lien périmé : beaucoup
// d'anciens membres Circle ont deux adresses. « Ce n'est pas vous ? » l'oublie.
const CLE_DERNIERE = "lms:connexion:derniere-adresse";
let derniereMemoire: string | null | undefined;
const ecouteursDerniere = new Set<() => void>();

function derniereAdresse() {
  if (derniereMemoire === undefined) {
    try {
      derniereMemoire = localStorage.getItem(CLE_DERNIERE);
    } catch {
      derniereMemoire = null;
    }
  }
  return derniereMemoire;
}
function noterDerniereAdresse(email: string | null) {
  derniereMemoire = email;
  try {
    if (email) localStorage.setItem(CLE_DERNIERE, email);
    else localStorage.removeItem(CLE_DERNIERE);
  } catch {
    // Stockage refusé : rien à proposer la prochaine fois, sans autre conséquence.
  }
  for (const ecouteur of ecouteursDerniere) ecouteur();
}
function abonnerDerniere(ecouteur: () => void) {
  ecouteursDerniere.add(ecouteur);
  return () => {
    ecouteursDerniere.delete(ecouteur);
  };
}

type ErreurEnvoi = "limite" | "echec" | null;

// Le « G » de Google, aux couleurs de la marque (consignes de Google pour ce bouton) : jamais teinté par le thème
function LogoGoogle() {
  return (
    <svg data-icon="inline-start" viewBox="0 0 18 18" className="size-[18px]" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

function MessageErreurEnvoi({ erreur }: { erreur: Exclude<ErreurEnvoi, null> }) {
  return (
    <Alert variant="erreur">
      <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
      {erreur === "limite" ? (
        <AlertDescription>Trop de demandes d’affilée. Patientez une minute avant de réessayer.</AlertDescription>
      ) : (
        <AlertDescription>
          L’envoi n’a pas abouti. Vérifiez votre connexion puis réessayez
          <SiContact>
            {FINE}; si cela continue, écrivez à <Contact />
          </SiContact>
          .
        </AlertDescription>
      )}
    </Alert>
  );
}

// Un lien expiré revient avec ?error=… : sur cette page (errorCallbackURL du formulaire et de l'e-mail d'accueil), ou dans
// l'adresse de suite quand le lien n'en avait pas (e-mail d'accueil plus ancien, sans errorCallbackURL : Better-Auth renvoie
// vers « /?error=… », que la protection des pages redirige ici). L'erreur est retirée de la suite, pour ne pas la
// retrouver après la connexion. `relance` : venu de la page d'un lien périmé (/connexion/lien), qui l'a déjà dit.
function lireAdresse(params: URLSearchParams) {
  const suite = new URL(suiteSure(params.get("suite")), "http://local");
  // Retour de Google : son erreur a son propre message, ce n'est pas un lien périmé
  const deGoogle = params.has("google");
  const erreur = params.get("error") ?? suite.searchParams.get("error");
  suite.searchParams.delete("error");
  return {
    suite: `${suite.pathname}${suite.search}${suite.hash}`,
    erreurLien: deGoogle ? null : erreur,
    erreurGoogle: deGoogle ? erreur : null,
    relance: params.has("relance"),
    // Nouvelle adresse confirmée sur un appareil sans session (/connexion/adresse) : Better-Auth n'en ouvre pas, et la
    // protection des pages mène ici au lieu de « Mon compte », qui l'aurait dit.
    adresseChangee: !erreur && suite.pathname === "/compte" && suite.searchParams.get("adresse") === "changee",
  };
}

type Focus = "titre" | "champ" | "champ-souris" | null;

// `compte` : la session déjà ouverte sur cet appareil (lue par la page), ou null.
// La note aux membres de Circle n'a de sens que pendant la bascule (Circle s'arrête le 2027-01-22) : elle disparaît
// seule fin février 2027 (2026-11-13).
const FIN_NOTE_CIRCLE = Date.parse("2027-03-01T00:00:00+01:00");

// `google` : la connexion avec Google est réglée sur ce serveur (lib/env.ts) ; sinon, le lien par e-mail seul.
export function FormulaireConnexion({ compte, google = false }: { compte: { nom: string; email: string } | null; google?: boolean }) {
  const params = useSearchParams();
  // Note de la migration depuis Circle : facultative (FONCTION_CIRCLE, lib/marque.ts)
  const { circle } = useMarque();
  const { suite: suiteLue, erreurLien, erreurGoogle, relance, adresseChangee } = lireAdresse(params);
  // Ancre de la page demandée (/compte#preferences d'un e-mail parti avant les onglets, /compte/donnees#suppression) : le navigateur la garde en suivant la redirection vers la connexion
  // (proxy.ts), mais le serveur ne l'a jamais vue ; on la rend à la suite, pour y revenir après le lien.
  const ancre = useSyncExternalStore(
    sAbonnerARien,
    () => window.location.hash,
    () => "",
  );
  const suite = ancre && !suiteLue.includes("#") ? `${suiteLue}${ancre}` : suiteLue;

  const envoi = useSyncExternalStore(abonnerEnvoi, envoiCourant, () => null);
  const envoyeA = envoi?.email ?? null;
  const derniere = useSyncExternalStore(abonnerDerniere, derniereAdresse, () => null);
  const [autreCompte, setAutreCompte] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<ErreurEnvoi>(null);
  // Connexion avec Google : départ vers Google en cours, ou départ impossible (réseau)
  const [versGoogle, setVersGoogle] = useState(false);
  const [echecGoogle, setEchecGoogle] = useState(false);
  // Retour arrière depuis Google sur une page gardée en mémoire par le navigateur (Safari surtout) : le bouton ne doit
  // pas rester occupé.
  useEffect(() => {
    const auRetour = (evenement: PageTransitionEvent) => {
      if (evenement.persisted) setVersGoogle(false);
    };
    window.addEventListener("pageshow", auRetour);
    return () => window.removeEventListener("pageshow", auRetour);
  }, []);
  // Renvoi : heure du dernier lien parti, et décompte avant le suivant
  const [renvoyeA, setRenvoyeA] = useState<string | null>(null);
  const [prochainEnvoi, setProchainEnvoi] = useState(0);
  const [maintenant, setMaintenant] = useState(horloge);
  // Annonce pour les lecteurs d'écran : région toujours montée, hors des vues
  const [annonce, setAnnonce] = useState("");
  const titreEnvoye = useRef<HTMLHeadingElement>(null);
  const formulaire = useRef<HTMLFormElement>(null);
  // Le focus suit la vue : le titre après l'envoi, le champ après « Changer d'adresse ». Au premier affichage du
  // formulaire, le champ seulement à la souris (`champ-souris`).
  const aFocaliser = useRef<Focus>("champ-souris");

  const form = useForm<ConnexionInput>({ resolver: zodResolver(connexionSchema), defaultValues: { email: "" } });
  const { isSubmitting } = form.formState;
  const { setFocus, setValue } = form;
  const saisie = useWatch({ control: form.control, name: "email" });

  // Vue connectée : la session ouverte, sauf si l'élève a choisi une autre adresse ou vient d'en demander une.
  // Un refus de Google (autre compte tenté depuis une session ouverte) montre le formulaire et son message.
  const vueConnecte = compte !== null && !autreCompte && !envoyeA && !erreurGoogle;
  // Dernière adresse proposée : seulement après un lien périmé, dans un champ encore vide.
  const proposer = (relance || erreurLien !== null) && !vueConnecte && !envoyeA;
  useEffect(() => {
    if (proposer && derniere && !form.getValues("email")) setValue("email", derniere);
  }, [proposer, derniere, form, setValue]);
  const derniereProposee = proposer && derniere !== null && saisie === derniere;

  // Vue restaurée (onglet rechargé) : le décompte repart de l'heure du dernier envoi.
  const prochain = Math.max(prochainEnvoi, envoi ? envoi.le + DELAI_RENVOI * 1000 : 0);
  const attente = Math.max(0, Math.ceil((prochain - maintenant) / 1000));
  useEffect(() => {
    if (attente <= 0) return;
    const minuteur = setTimeout(() => setMaintenant(horloge()), 1000);
    return () => clearTimeout(minuteur);
  }, [attente, maintenant]);

  useEffect(() => {
    const cible = aFocaliser.current;
    if (!cible || vueConnecte) return;
    if (cible === "titre") {
      if (!titreEnvoye.current) return;
      titreEnvoye.current.focus();
    } else if (envoyeA) {
      return;
    } else if (pointeurFin()) {
      setFocus("email");
    } else if (cible === "champ") {
      formulaire.current?.focus();
    }
    aFocaliser.current = null;
  });

  // Départ vers Google : au retour, Better-Auth ouvre la session et renvoie à la suite demandée ; un refus (adresse
  // inconnue, connexion interrompue) revient ici avec ?google=1&error=….
  async function continuerAvecGoogle() {
    setEchecGoogle(false);
    setVersGoogle(true);
    const parti = await authClient.signIn
      .social({ provider: "google", callbackURL: suiteDeConnexion(suite), errorCallbackURL: `/connexion?google=1&suite=${encodeURIComponent(suite)}` })
      .then(({ error }) => !error)
      .catch((erreur: unknown) => {
        console.error("[connexion] départ vers Google impossible", erreur);
        return false;
      });
    // Parti : le bouton reste occupé jusqu'au changement de page
    if (parti) return;
    setVersGoogle(false);
    setEchecGoogle(true);
    setAnnonce("La connexion avec Google n’a pas pu démarrer.");
  }

  async function envoyer({ email }: ConnexionInput) {
    setErreurEnvoi(null);
    const renvoi = envoyeA !== null;
    // Une coupure réseau fait lever l'appel (au lieu de renvoyer `error`) : même message qu'un refus du serveur.
    const statut = await authClient.signIn
      .magicLink({
        email,
        callbackURL: suiteDeConnexion(suite),
        errorCallbackURL: `/connexion?suite=${encodeURIComponent(suite)}`,
      })
      .then(({ error }) => (error ? error.status : 200))
      .catch((erreur: unknown) => {
        console.error("[connexion] demande de lien impossible", erreur);
        return 0;
      });
    if (statut !== 200) {
      const code = statut === 429 ? "limite" : "echec";
      setErreurEnvoi(code);
      setAnnonce(code === "limite" ? "Trop de demandes d’affilée." : "L’envoi n’a pas abouti.");
      if (code === "limite") {
        const instant = horloge();
        setMaintenant(instant);
        setProchainEnvoi(instant + DELAI_LIMITE * 1000);
      }
      return;
    }
    const instant = horloge();
    setMaintenant(instant);
    setProchainEnvoi(instant + DELAI_RENVOI * 1000);
    if (renvoi) {
      const heure = new Date(instant).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      setRenvoyeA(heure);
      setAnnonce(`Nouveau lien envoyé à ${heure}.`);
    } else {
      setRenvoyeA(null);
      setAnnonce("");
      aFocaliser.current = "titre";
    }
    noterDerniereAdresse(email);
    noterEnvoi({ email, le: instant });
  }

  // Le champ reprend l'adresse envoyée (faute de frappe à corriger), même après un rechargement de l'onglet.
  function changerAdresse() {
    setValue("email", envoyeA ?? "");
    noterEnvoi(null);
    setErreurEnvoi(null);
    setRenvoyeA(null);
    aFocaliser.current = "champ";
  }

  function utiliserAutreAdresse() {
    setAutreCompte(true);
    aFocaliser.current = "champ";
  }

  function oublierDerniere() {
    noterDerniereAdresse(null);
    setValue("email", "");
    aFocaliser.current = "champ";
  }

  // Pourquoi le bouton attend : la limite de 3 demandes par minute
  const messageAttente =
    attente > 0 ? (
      <p id="renvoi-attente" className="texte-meta text-center text-ink-3">
        Nouvel envoi possible dans <span className="donnee text-ink-2">{attente}</span>
        {INSECABLE}s
      </p>
    ) : null;

  const regionAnnonce = (
    <p role="status" aria-live="polite" className="sr-only">
      {annonce}
    </p>
  );

  if (vueConnecte && compte) {
    return (
      <>
        {regionAnnonce}
        <EnTeteConnexion
          titre={
            <>
              Content de vous <span className="surligneur">revoir</span>
            </>
          }
        >
          Une session est déjà ouverte ici
        </EnTeteConnexion>
        <Card className="gap-6 p-6 sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5">
            <Avatar size="lg">
              <AvatarFallback className={teinteAvatar(compte.nom)}>{initiales(compte.nom)}</AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 gap-0.5">
              <p className="titre-carte truncate">{compte.nom}</p>
              <p className="texte-meta [overflow-wrap:anywhere] text-ink-3">{compte.email}</p>
            </div>
          </div>
          <div className="grid gap-2">
            {/* Chargement complet : sans page demandée, l'arrivée selon le rôle est une route (l'admin va à l'administration) */}
            <a href={suiteDeConnexion(suite)} className={buttonVariants({ size: "lg", className: "w-full" })}>
              Aller à mon espace
              <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
            </a>
            <Button variant="ghost" size="lg" className="w-full" onClick={utiliserAutreAdresse}>
              Utiliser une autre adresse
            </Button>
          </div>
        </Card>
      </>
    );
  }

  if (envoyeA) {
    const messagerie = messagerieDe(envoyeA);
    return (
      <>
        {regionAnnonce}
        <EnTeteConnexion titreRef={titreEnvoye} titre="Vérifiez votre boîte mail">
          Le lien vaut {DUREE_LIEN.libelle} et ne sert qu’une fois
        </EnTeteConnexion>
        <Card className="gap-0 py-0">
          <div className="grid gap-6 p-6 sm:p-8">
            <EtapesConnexion etape={2} />
            {/* L'adresse en entier (une faute de frappe doit se voir), et « Modifier » juste à côté : c'est là qu'on voit
                l'erreur (2026-11-13, à la place du bouton « Changer d'adresse » pleine largeur). */}
            <p className="text-pretty text-ink-2">
              Envoyé à <strong className="font-semibold [overflow-wrap:anywhere] text-ink">{envoyeA}</strong>
              {" · "}
              <button type="button" onClick={changerAdresse} className="lien whitespace-nowrap" aria-label="Modifier l’adresse">
                Modifier
              </button>
            </p>

            {erreurEnvoi ? <MessageErreurEnvoi erreur={erreurEnvoi} /> : null}
            {renvoyeA && !erreurEnvoi ? (
              <p className="texte-meta flex items-center gap-1.5 text-ink-2">
                <Check className="size-4 text-success-text" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Nouveau lien envoyé à <span className="donnee text-ink">{renvoyeA}</span>.
                </span>
              </p>
            ) : null}

            {/* Une action pleine largeur, la messagerie connue (Gmail, Outlook) : c'est là que l'élève va. « Renvoyer » en
                bouton discret qui porte son attente (« Renvoyer dans 28 s »), plus un compte à rebours à part (2026-11-13). */}
            <div className="grid justify-items-center gap-2">
              {messagerie ? (
                <a href={messagerie.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", className: "w-full" })}>
                  Ouvrir {messagerie.nom}
                  <ExternalLink data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
                  <span className="sr-only">(nouvel onglet)</span>
                </a>
              ) : null}
              <Button
                variant={messagerie ? "ghost" : "outline"}
                size="lg"
                className={messagerie ? undefined : "w-full"}
                chargement={isSubmitting}
                disabled={attente > 0}
                focusableWhenDisabled
                onClick={() => {
                  // Vue restaurée après un rechargement : le champ, démonté, n'a plus la valeur ; on la lui rend.
                  if (envoyeA) setValue("email", envoyeA);
                  void form.handleSubmit(envoyer)();
                }}
              >
                <RotateCcw data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                {attente > 0 ? (
                  // Un seul enfant : le bouton espace ses enfants (icône, texte), pas les morceaux d'une phrase
                  <span>
                    Renvoyer dans <span className="donnee">{attente}</span>
                    {INSECABLE}s
                  </span>
                ) : (
                  "Renvoyer le lien"
                )}
              </Button>
            </div>
          </div>
          {/* Le contact est dans le pied légal, juste dessous : il n'est pas écrit deux fois (2026-11-13) */}
          <PiedCarte Icone={Mail}>Rien reçu{FINE}? Regardez les indésirables, ou essayez l’autre adresse de votre compte.</PiedCarte>
        </Card>
      </>
    );
  }

  const erreurEmail = form.formState.errors.email;
  // Première vue : le bouton n'attend qu'après un refus pour limite (changer d'adresse juste après un envoi reste libre)
  const bloque = erreurEnvoi === "limite" && attente > 0;
  return (
    <>
      {regionAnnonce}
      <EnTeteConnexion titre="Connexion à votre espace">
        {google ? <>E{EMAIL.slice(1)} ou Google, sans mot de passe</> : <>Un lien par {EMAIL}, sans mot de passe</>}
      </EnTeteConnexion>
      <Card className="gap-0 py-0">
        {/* Le fil des trois étapes n'apparaît qu'après l'envoi : ici, le champ vient en premier. tabIndex -1 : au doigt,
            « Changer d'adresse » focalise le formulaire plutôt que le champ (pas de clavier ouvert d'office). */}
        <form
          ref={formulaire}
          tabIndex={-1}
          onSubmit={(evenement) => void form.handleSubmit(envoyer)(evenement)}
          noValidate
          className="grid gap-6 p-6 outline-none sm:p-8"
        >
          {adresseChangee ? (
            <Alert variant="succes">
              <Check strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>Adresse confirmée</AlertTitle>
              <AlertDescription>Connectez-vous maintenant avec votre nouvelle adresse.</AlertDescription>
            </Alert>
          ) : null}
          {erreurGoogle ? (
            <Alert variant="erreur">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>La connexion avec Google n’a pas abouti</AlertTitle>
              <AlertDescription>{MESSAGES_GOOGLE[erreurGoogle] ?? `Réessayez, ou recevez un lien par ${EMAIL} ci-dessous.`}</AlertDescription>
            </Alert>
          ) : null}
          {erreurLien ? (
            <Alert variant="erreur">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>Ce lien de connexion ne fonctionne plus</AlertTitle>
              <AlertDescription>
                {MESSAGES_LIEN[erreurLien] ?? "La connexion n’a pas abouti."} <span className="whitespace-nowrap">Demandez-en</span> un nouveau ci-dessous.
              </AlertDescription>
            </Alert>
          ) : null}

          <Field invalid={erreurEmail ? true : undefined} className="gap-1.5">
            <FieldLabel>Adresse {EMAIL}</FieldLabel>
            <Input
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              className="h-12 px-4 text-base [--icone-retrait:1rem]"
              {...form.register("email")}
            />
            <FieldError match>{erreurEmail?.message}</FieldError>
            {derniereProposee && !erreurEmail ? (
              <FieldDescription>
                Dernière adresse utilisée sur cet appareil.{" "}
                <button type="button" onClick={oublierDerniere} className="lien">
                  Ce n’est pas vous{FINE}?
                </button>
              </FieldDescription>
            ) : null}
          </Field>

          {erreurEnvoi ? <MessageErreurEnvoi erreur={erreurEnvoi} /> : null}

          {/* L'action en pastille noire (jaune en sombre), à la largeur du champ ; elle attend après un refus pour limite */}
          <div className="grid gap-2">
            <Button
              type="submit"
              size="lg"
              chargement={isSubmitting}
              disabled={bloque}
              focusableWhenDisabled
              aria-describedby={bloque ? "renvoi-attente" : undefined}
              className="w-full"
            >
              <Mail data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              Recevoir mon lien
            </Button>
            {bloque ? messageAttente : null}
          </div>

          {/* Second chemin, sous le premier : même compte, sans attendre l'e-mail. Contour, pour laisser la pastille au lien. */}
          {google ? (
            <div className="grid gap-4">
              <div className="flex items-center gap-3 text-sm text-ink-3" role="presentation">
                <Separator className="flex-1" />
                ou
                <Separator className="flex-1" />
              </div>
              <div className="grid gap-2">
                <Button type="button" variant="outline" size="lg" chargement={versGoogle} onClick={() => void continuerAvecGoogle()} className="w-full">
                  <LogoGoogle />
                  Continuer avec Google
                </Button>
                {echecGoogle ? (
                  <p role="alert" className="text-sm text-error">
                    La connexion avec Google n’a pas pu démarrer. Vérifiez votre connexion puis réessayez.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </form>
        {circle && maintenant < FIN_NOTE_CIRCLE ? (
          <PiedCarte Icone={ArrowRightLeft}>
            <strong className="font-semibold text-ink">Vous arrivez de Circle{FINE}?</strong> Connectez-vous avec l’adresse {EMAIL} de votre compte Circle
            {FINE}: vos accès y sont rattachés.
          </PiedCarte>
        ) : null}
      </Card>
    </>
  );
}
