import { Bell, BellOff, CircleCheck, TriangleAlert, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { SqueletteLien } from "@/components/auth/bouton-lien";
import { CadrePublic } from "@/components/auth/cadre-public";
import { EnTeteConnexion } from "@/components/auth/entete-connexion";
import { FormulairePost } from "@/components/auth/formulaire-post";
import { CarteLienInvalide } from "@/components/auth/lien-invalide";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { eleveDuJeton, sujetDesabonnement } from "@/lib/compte";
import { marque } from "@/lib/marque";
import { EMAIL, FINE } from "@/lib/typographie";

export const metadata: Metadata = { title: `Ne plus recevoir ces ${EMAIL}s` };

const valeur = (brut: string | string[] | undefined) => (Array.isArray(brut) ? brut[0] : brut);
const ACTION = "/api/compte/desabonnement";

// Lien vers l'onglet Préférences de « Mon compte ». Sans session, la connexion y revient après le lien reçu (proxy.ts,
// suite de la connexion).
function AllerAuxPreferences({ variante }: { variante: "default" | "outline" }) {
  return (
    <Link href="/compte/preferences" className={buttonVariants({ variant: variante, size: "lg", className: "w-full" })}>
      <UserRound data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
      Aller à mes préférences
    </Link>
  );
}

function ErreurDemande() {
  return (
    <Alert variant="erreur">
      <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
      <AlertDescription>La demande n’a pas abouti. Réessayez dans un instant.</AlertDescription>
    </Alert>
  );
}

// Tuile de confirmation (coche sur pierre) et sa phrase, en tête de carte.
function Confirmation({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
      <span className="grid size-[52px] place-items-center rounded-tuile bg-accent-soft text-success-text">
        <CircleCheck className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="texte-meta text-pretty text-ink-2">{children}</p>
    </div>
  );
}

async function Contenu({ searchParams }: Pick<PageProps<"/connexion/desabonnement">, "searchParams">) {
  const parametres = await searchParams;
  const jeton = valeur(parametres.jeton);
  const sujet = sujetDesabonnement(valeur(parametres.sujet));
  const equipe = sujet === "automatisations";
  const eleve = await eleveDuJeton(jeton, sujet);
  const erreur = valeur(parametres.erreur) === "1";
  const champs = { jeton: jeton ?? "", ...(equipe ? { sujet } : {}) };

  if (!eleve) {
    return (
      <>
        {/* Arrêter ces e-mails depuis Mon compte : le bouton de la carte le propose. */}
        {/* Aucun jeton dans l'adresse (tapée à la main) : rien n'a été coupé, on ne le suppose pas (2026-11-13) */}
        <EnTeteConnexion titre="Ce lien ne fonctionne pas">
          {jeton ? "Votre messagerie l’a sans doute coupé" : `Ouvrez le lien en bas d’un ${EMAIL}`}
        </EnTeteConnexion>
        <CarteLienInvalide regle={jeton ? `Ouvrez le lien de l’${EMAIL} le plus récent.` : `Vous pouvez aussi régler vos ${EMAIL}s dans Mon compte.`}>
          <AllerAuxPreferences variante="default" />
        </CarteLienInvalide>
      </>
    );
  }

  // Ce que coupe ce lien, en une ligne sous le titre : coupés, rallumés, ou à couper.
  const phrase = {
    coupes: equipe ? "L’équipe ne vous écrira plus" : `Plus d’${EMAIL} quand on vous répond`,
    reactives: equipe ? "L’équipe vous écrira de nouveau" : `Un ${EMAIL} quand on vous répond`,
    question: equipe ? `Ceux de l’équipe ${marque.nomCourt}` : "Ceux des réponses et des mentions",
  };

  // Coupés (à l'instant, ou déjà) : l'annulation sur place, même jeton, en POST.
  if (!eleve.actif) {
    return (
      <>
        <EnTeteConnexion titre={valeur(parametres.fait) === "1" ? "C’est noté" : `Ces ${EMAIL}s sont coupés`}>{phrase.coupes}</EnTeteConnexion>
        <Card className="gap-6 p-6 sm:p-8">
          {erreur ? <ErreurDemande /> : null}
          <Confirmation>
            {equipe ? "Vos formations restent ouvertes." : "Les réponses restent visibles sous chaque leçon."} Changé d’avis{FINE}?
          </Confirmation>
          <FormulairePost action={ACTION} champs={{ ...champs, action: "reactiver" }} variant="outline">
            <Bell data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Réactiver ces {EMAIL}s
          </FormulairePost>
        </Card>
      </>
    );
  }

  // Rallumés depuis cette page
  if (valeur(parametres.reactive) === "1") {
    return (
      <>
        <EnTeteConnexion titre={`Ces ${EMAIL}s sont réactivés`}>{phrase.reactives}</EnTeteConnexion>
        <Card className="gap-6 p-6 sm:p-8">
          <Confirmation>Vous pourrez les couper à tout moment depuis Mon compte, section Préférences</Confirmation>
          <AllerAuxPreferences variante="outline" />
        </Card>
      </>
    );
  }

  return (
    <>
      <EnTeteConnexion
        titre={
          <>
            Ne plus recevoir ces {EMAIL}s{FINE}?
          </>
        }
      >
        {phrase.question}
      </EnTeteConnexion>
      <Card className="gap-6 p-6 sm:p-8">
        {erreur ? <ErreurDemande /> : null}
        {/* Un bouton plutôt qu'un lien qui agit seul : les antivirus des messageries ouvrent les liens avant vous. */}
        <FormulairePost action={ACTION} champs={champs}>
          <BellOff data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Ne plus recevoir ces {EMAIL}s
        </FormulairePost>
        <p className="texte-meta text-center text-pretty text-ink-3">
          Vos liens de connexion et les rappels de lives demandés continuent d’arriver. Vous pourrez revenir en arrière.
        </p>
      </Card>
    </>
  );
}

// Arrivée du lien « Ne plus recevoir ces e-mails » des notifications de commentaires, ou des e-mails de l'équipe envoyés
// par une automatisation (`?sujet=automatisations`) : publique (sous /connexion), le jeton signé de l'e-mail désigne
// l'élève (lib/compte.ts). La préférence ne change qu'au clic sur le bouton (POST vers /api/compte/desabonnement, qui
// revient ici avec ?fait=1), et se rallume de même (« Réactiver ces e-mails », ?reactive=1). Robots : ceux du layout
// racine (ni indexée ni suivie), comme les autres pages publiques.
export default function PageDesabonnement({ searchParams }: PageProps<"/connexion/desabonnement">) {
  return (
    <CadrePublic>
      <Suspense fallback={<SqueletteLien />}>
        <Contenu searchParams={searchParams} />
      </Suspense>
    </CadrePublic>
  );
}
