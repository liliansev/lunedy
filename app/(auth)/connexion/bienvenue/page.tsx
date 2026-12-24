import { ArrowRight, CalendarDays, CircleCheck, Clock, House, LayoutDashboard, LogIn, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { EnTeteConnexion, PhraseAdresse, SqueletteEnTete } from "@/components/auth/entete-connexion";
import { EtapesConnexion } from "@/components/auth/etapes-connexion";
import { PiedCarte } from "@/components/auth/pied-carte";
import { LienContact, SiContact } from "@/components/contact";
import { AttenteAcces } from "@/components/eleve/boutique/attente-acces";
import { MerciAchat } from "@/components/eleve/boutique/merci-achat";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { accesDuPaiement, merciDeLaSession, sessionPaiementSchema, situationDuPaiement } from "@/lib/boutique";
import { ouvertParLePaiement } from "@/lib/liens-publics";
import type { MerciOffre } from "@/lib/merci";
import { utilisateurCourant } from "@/lib/session";
import { EMAIL, FINE, guillemets, INSECABLE } from "@/lib/typographie";

export const metadata: Metadata = { title: "Merci pour votre achat" };

const ACCES_OUVERT = (
  <>
    «{FINE}Accès ouvert{FINE}»
  </>
);

// Titres et phrase partagés par l'élève connecté et l'acheteur sans session : le même moment se dit avec les mêmes mots.
const PAIEMENT_RECU = (
  <>
    Paiement <span className="surligneur">reçu</span>
  </>
);
// « nous ouvrons votre accès » d'un bloc : la phrase ne se coupe pas après « nous »
const ACCES_EN_COURS = (
  <>
    Merci, <span className="inline-block">nous ouvrons votre accès</span>
  </>
);
const DUREE_OUVERTURE = "Cela prend en général quelques secondes";

// Arrivée après un paiement par lien d'offre (lib/offres.ts, redirection du Payment Link vers
// /connexion/bienvenue?session=cs_…). Page publique, sous /connexion pour échapper à la protection des pages :
// - acheteur sans session (lien collé sur la page de vente) : la page se relit jusqu'à ce que le webhook ait ouvert
//   l'accès, puis confirme le paiement, nomme l'offre et l'adresse (masquée) où part le lien de connexion ;
// - élève connecté (achat depuis une vitrine du LMS) : les accès ouverts par cette session de paiement (Acces.reference,
//   écrite par le webhook : un par tag de l'offre) avec leurs formations et les espaces de participant, ou l'attente de
//   leur ouverture : quelques secondes d'ordinaire, quelques jours ouvrés pour un paiement différé (SEPA, noté par le
//   webhook), ou rien à attendre quand ce paiement a ouvert l'accès sur un autre compte (adresse montrée masquée).
// La page n'affirme que ce qu'elle sait : « Paiement reçu » (au surligneur) seulement quand l'accès existe ; pendant
// l'attente, « Merci, nous ouvrons votre accès » et une seule réassurance. Le prestataire de paiement n'est jamais nommé.
export default function PageBienvenue({ searchParams }: PageProps<"/connexion/bienvenue">) {
  return (
    // Les cartes de la page donnent le contact quand il sert : le pied légal ne le redit pas
    <CadrePublic sansAide>
      <Suspense fallback={<SqueletteBienvenue />}>
        <Bienvenue searchParams={searchParams} />
      </Suspense>
    </CadrePublic>
  );
}

async function Bienvenue({ searchParams }: Pick<PageProps<"/connexion/bienvenue">, "searchParams">) {
  const [{ session, checkout_id }, utilisateur] = await Promise.all([searchParams, utilisateurCourant()]);
  // Stripe revient avec ?session=cs_…, Creem avec ?checkout_id=ch_… (lib/creem.ts)
  const lue = sessionPaiementSchema.safeParse(session ?? checkout_id);
  // Sans session de connexion : le paiement confirmé et le message après l'achat, si le webhook a déjà ouvert les accès.
  if (!utilisateur) {
    // Sans session de paiement lisible (adresse tapée, paramètre abîmé) : rien n'affirme qu'un lien part (2026-11-13)
    if (!lue.success) return <BienvenueSansPaiement />;
    // L'un après l'autre : le webhook peut passer entre deux lectures, et le message suit toujours l'accès ouvert.
    const ouvert = await ouvertParLePaiement(lue.data);
    const merci = ouvert ? await merciDeLaSession(lue.data) : null;
    return <BienvenueAcheteur merci={merci} ouvert={ouvert} />;
  }

  if (!lue.success) return <MerciConnecte />;
  const acces = await accesDuPaiement(utilisateur.id, lue.data);
  const situation = acces ? null : await situationDuPaiement(utilisateur.id, lue.data);
  if (situation?.etat === "autre_compte") return <AccesSurUnAutreCompte adresse={situation.adresse} />;
  if (situation?.etat === "differe") return <PaiementDiffere />;

  return (
    <>
      <EnTeteConnexion titre={acces ? PAIEMENT_RECU : ACCES_EN_COURS}>
        {/* Accès ouvert : le titre suffit, la carte nomme l'offre. */}
        {acces ? null : DUREE_OUVERTURE}
      </EnTeteConnexion>
      <Card className="gap-0 py-0">
        {/* Zone annoncée, la même avant et après l'ouverture de l'accès : les relectures de la page (AttenteAcces) y
            remplacent l'attente par l'accès ouvert, que les lecteurs d'écran entendent. */}
        <div aria-live="polite" className="grid gap-5 p-6 sm:p-8">
          {acces ? (
            <>
              <AccesOuvert offre={acces.nom} />
              {acces.merci ? <MerciAchat merci={acces.merci} /> : null}
              <div className="grid gap-2">
                {acces.formations.map((formation, i) => (
                  <Link
                    key={formation.slug}
                    href={`/formations/${formation.slug}`}
                    className={buttonVariants({ variant: i === 0 ? "default" : "outline", size: "lg", className: "w-full justify-between" })}
                  >
                    <span className="min-w-0 truncate">{acces.formations.length > 1 ? formation.titre : "Commencer la formation"}</span>
                    <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                ))}
                {acces.espaces.map((espace, i) => (
                  <Link
                    key={espace.cle}
                    href={`/espaces/${espace.cle}`}
                    className={buttonVariants({ variant: acces.formations.length || i ? "outline" : "default", size: "lg", className: "w-full" })}
                  >
                    <LayoutDashboard data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                    {acces.espaces.length > 1 ? `Espace ${espace.nom}` : "Mon espace"}
                  </Link>
                ))}
                {acces.lives && !acces.espaces.length ? (
                  <Link
                    href="/evenements"
                    className={buttonVariants({ variant: acces.formations.length ? "outline" : "default", size: "lg", className: "w-full" })}
                  >
                    <CalendarDays data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                    Voir les lives
                  </Link>
                ) : null}
                {!acces.formations.length && !acces.lives && !acces.espaces.length ? (
                  <Link href="/" className={buttonVariants({ size: "lg", className: "w-full" })}>
                    <House data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                    Aller à l’accueil
                  </Link>
                ) : null}
              </div>
            </>
          ) : (
            <AttenteAcces />
          )}
        </div>
        {/* Pendant l'attente, pas de pied : la seule réassurance est celle du repli d'AttenteAcces. */}
        {acces ? (
          <PiedCarte>Vous retrouverez cette offre dans Mes formations, et son paiement dans Mon compte, rubrique Factures et abonnement.</PiedCarte>
        ) : null}
      </Card>
    </>
  );
}

function AccesOuvert({ offre }: { offre: string }) {
  return (
    <p className="flex items-start gap-3 font-semibold text-pretty text-ink">
      <CircleCheck className="mt-[3px] size-[18px] flex-none text-success-text" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0">Votre accès à {guillemets(offre)} est ouvert</span>
    </p>
  );
}

// Paiement différé (prélèvement SEPA) : la banque répond en jours, rien à relire toutes les 2 s ; l'e-mail préviendra.
function PaiementDiffere() {
  return (
    <>
      <EnTeteConnexion titre="Paiement en cours">Votre banque le confirme sous 2 à 5{INSECABLE}jours</EnTeteConnexion>
      <Card className="gap-0 py-0">
        <div className="grid gap-5 p-6 sm:p-8">
          <p className="flex items-start gap-3 font-semibold text-ink">
            <Clock className="mt-0.5 size-[18px] flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            Rien d’autre à faire{FINE}: un {EMAIL} vous préviendra dès que votre accès s’ouvrira.
          </p>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
            <House data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Aller à l’accueil
          </Link>
        </div>
        <SiContact>
          <PiedCarte>
            Rien après 5{INSECABLE}jours ouvrés{FINE}? Écrivez à <LienContact className="lien" />.
          </PiedCarte>
        </SiContact>
      </Card>
    </>
  );
}

// Ce paiement a ouvert ses accès sur un autre compte que celui connecté (adresse saisie au paiement différente) :
// l'adresse, masquée, et les deux issues (se connecter avec elle, ou écrire pour regrouper les comptes). Titre sans
// surligneur : l'accès est ouvert, mais pas ici.
function AccesSurUnAutreCompte({ adresse }: { adresse: string }) {
  return (
    <>
      <EnTeteConnexion titre="Paiement reçu">Accès ouvert sur une autre adresse</EnTeteConnexion>
      <Card className="gap-0 py-0">
        <div className="grid gap-5 p-6 sm:p-8">
          <p className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-pretty text-ink-2">
            <UserRound className="mt-0.5 size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Ce paiement a ouvert l’accès sur l’adresse <span className="font-semibold break-words text-ink">{adresse}</span> (celle saisie au paiement).
              Connectez-vous avec elle, ou <LienContact className="lien">écrivez-nous</LienContact> pour regrouper les comptes.
            </span>
          </p>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
            <House data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Aller à l’accueil
          </Link>
        </div>
        <PiedCarte>
          L’{EMAIL} {ACCES_OUVERT}, avec son lien de connexion, est envoyé à cette adresse.
        </PiedCarte>
      </Card>
    </>
  );
}

// Élève connecté, sans session de paiement lisible dans l'adresse (ancien lien de paiement, adresse recopiée) : merci,
// et ses formations, où la nouvelle apparaît dès que l'accès s'ouvre.
function MerciConnecte() {
  return (
    <>
      <EnTeteConnexion
        // Pas de surligneur : sans session de paiement lue, la page ne sait pas encore que le paiement est passé
        titre="Merci pour votre achat"
      >
        Votre accès s’ouvre dès la confirmation
      </EnTeteConnexion>
      <Card className="gap-0 py-0">
        <div className="grid gap-6 p-6 sm:p-8">
          <Link href="/" className={buttonVariants({ size: "lg", className: "w-full" })}>
            Voir mes formations
            <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
        <PiedCarte>
          Rien après 10{INSECABLE}minutes{FINE}? Vérifiez l’{EMAIL} {ACCES_OUVERT}, puis écrivez à <LienContact className="lien" />.
        </PiedCarte>
      </Card>
    </>
  );
}

// Acheteur sans session (lien de paiement collé sur la page de vente). Tant que le webhook n'a rien ouvert, la page attend
// et se relit seule (AttenteAcces) ; elle dit déjà où le lien arrivera, pour qui fermerait l'onglet. L'accès ouvert, elle
// confirme le paiement, nomme l'offre, donne le message après l'achat s'il y en a un, puis envoie à la boîte mail. Une idée
// par bloc : l'en-tête dit où part le lien, la carte comment reconnaître l'e-mail, le pied quoi faire s'il n'arrive pas.
// La durée du lien est dans l'e-mail lui-même.
function BienvenueAcheteur({ merci, ouvert }: { merci: MerciOffre | null; ouvert: { offre: string; adresse: string } | null }) {
  return (
    <>
      <EnTeteConnexion titre={ouvert ? PAIEMENT_RECU : ACCES_EN_COURS}>
        {ouvert ? <PhraseAdresse avant="Votre lien part vers " adresse={ouvert.adresse} /> : DUREE_OUVERTURE}
      </EnTeteConnexion>
      <Card className="gap-0 py-0">
        <div className="grid gap-6 p-6 sm:p-8">
          {/* Zone annoncée, la même avant et après l'ouverture de l'accès (voir l'élève connecté, plus haut). */}
          <div aria-live="polite">{ouvert ? <AccesOuvert offre={ouvert.offre} /> : <AttenteAcces sansSession />}</div>
          {merci ? <MerciAchat merci={merci} principal /> : null}
          <EtapesConnexion etape={2} />
          {ouvert ? (
            <>
              <p className="text-pretty text-ink-2">
                Ouvrez l’{EMAIL} <span className="font-semibold text-ink">{ACCES_OUVERT}</span> pour entrer. Ensuite, vous revenez quand vous voulez avec la
                même adresse, sans mot de passe.
              </p>
              <Link href="/connexion" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
                <LogIn data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                Aller à la connexion
              </Link>
            </>
          ) : (
            <p className="text-pretty text-ink-2">
              Votre lien de connexion arrivera à l’adresse du paiement, dans un {EMAIL} <span className="font-semibold text-ink">{ACCES_OUVERT}</span>.
            </p>
          )}
        </div>
        {/* Pendant l'attente, pas de pied : la seule réassurance est celle du repli d'AttenteAcces. */}
        {ouvert ? (
          <PiedCarte>
            Rien après 10{INSECABLE}minutes{FINE}? Vérifiez les indésirables, sinon écrivez à <LienContact className="lien" />.
          </PiedCarte>
        ) : null}
      </Card>
    </>
  );
}

// Acheteur sans session de connexion ni session de paiement lisible (adresse tapée ou abîmée) : la page ne sait rien du
// paiement, elle dit ce qui se passe d'ordinaire et mène à la connexion, sans le fil coché (2026-11-13).
function BienvenueSansPaiement() {
  return (
    <>
      <EnTeteConnexion titre={`Vous venez de payer${FINE}?`}>Votre lien de connexion arrive par {EMAIL}</EnTeteConnexion>
      <Card className="gap-0 py-0">
        <div className="grid gap-6 p-6 sm:p-8">
          <p className="text-pretty text-ink-2">
            Son objet commence par <span className="font-semibold text-ink">{ACCES_OUVERT}</span>. Vous avez déjà un compte{FINE}? Connectez-vous avec son
            adresse.
          </p>
          <Link href="/connexion" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
            <LogIn data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Aller à la connexion
          </Link>
        </div>
        <PiedCarte>
          Rien après 10{INSECABLE}minutes{FINE}? Vérifiez les indésirables, sinon écrivez à <LienContact className="lien" />.
        </PiedCarte>
      </Card>
    </>
  );
}

// Aux dimensions de la page : titre et phrase, puis la carte et son pied.
function SqueletteBienvenue() {
  return (
    <>
      <p role="status" className="sr-only">
        Chargement…
      </p>
      <SqueletteEnTete />
      <Card className="gap-0 py-0" aria-hidden="true">
        <div className="grid gap-5 p-6 sm:p-8">
          <Skeleton className="h-[42px] w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
        <div className="border-t border-line bg-surface-2 px-6 py-4 sm:px-8">
          <Skeleton className="h-10 w-full" />
        </div>
      </Card>
    </>
  );
}
