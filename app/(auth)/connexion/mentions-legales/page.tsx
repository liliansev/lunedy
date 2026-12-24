import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { MentionsOrganisme } from "@/app/(public)/mentions-organisme";
import { CadrePublic } from "@/components/auth/cadre-public";
import { LienContact } from "@/components/contact";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { marque } from "@/lib/marque";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { FINE, guillemets, typographie } from "@/lib/typographie";

// Mentions légales d'une installation en marque blanche (lib/marque.ts), sans session : éditeur (identité de
// l'organisme réglée dans l'administration, lib/qualiopi/organisme.ts), directeur de la publication (son représentant
// légal), contact et hébergeur (MARQUE_HEBERGEUR). Sous /connexion : publique sans toucher au proxy (proxy.ts laisse
// passer /connexion…).
export const metadata: Metadata = { title: "Mentions légales" };

export default function PageMentionsLegales() {
  return (
    <CadrePublic fond="papier" className="max-w-page-formulaire" sansAide>
      <header className="grid gap-2">
        <p className="surtitre text-ink-3">{marque.nom}</p>
        <h1 className="titre-page text-balance">Mentions légales</h1>
      </header>
      <Suspense fallback={<Squelette />}>
        <Mentions />
      </Suspense>
    </CadrePublic>
  );
}

async function Mentions() {
  await connection();
  const { organisme } = await lireReglagesQualiopi();
  if (!organisme.raisonSociale && !marque.hebergeur) notFound();
  const representant = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  return (
    <Card className="gap-0 py-0">
      <dl className="grid">
        <Ligne terme="Éditeur">
          <MentionsOrganisme organisme={organisme} />
        </Ligne>
        {representant ? <Ligne terme="Directeur de la publication">{typographie(representant)}</Ligne> : null}
        <Ligne terme="Contact">
          <LienContact className="lien" />
        </Ligne>
        <Ligne terme="Hébergement">{marque.hebergeur ? typographie(marque.hebergeur) : <span className="text-ink-3">Non renseigné</span>}</Ligne>
      </dl>
      <p className="texte-meta border-t border-line px-5 py-3.5 text-pretty text-ink-3">
        Vos données de compte servent à vous donner accès à vos formations{FINE}; vous pouvez les télécharger ou supprimer votre compte depuis{" "}
        {guillemets("Mon compte")}.
      </p>
    </Card>
  );
}

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line px-5 py-3.5 first:border-t-0">
      <dt className="texte-meta text-ink-3">{terme}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

function Squelette() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des mentions légales…
      </p>
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}
