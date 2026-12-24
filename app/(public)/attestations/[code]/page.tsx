import { BadgeCheck, Hash } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { PiedCarte } from "@/components/auth/pied-carte";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { attestationPublique } from "@/lib/attestations";
import { normaliserCode } from "@/lib/attestations/contenu";
import { dateInsecable, guillemets } from "@/lib/typographie";

// Vérification d'une attestation éditée par un élève (lib/attestations) : le numéro imprimé au bas du PDF mène ici, sans
// session. La page confirme que l'attestation existe et rappelle ce qu'elle atteste (nom, formation, dates, organisme),
// sans l'adresse, l'entreprise ni le montant. Jamais indexée.

export const metadata: Metadata = { title: "Vérification d’une attestation", robots: { index: false, follow: false } };

const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
const jour = (d: Date) => dateInsecable(JOUR.format(d));

export default function PageAttestation({ params }: PageProps<"/attestations/[code]">) {
  return (
    <CadrePublic>
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-carte" />}>
        <Verification params={params} />
      </Suspense>
    </CadrePublic>
  );
}

function Ligne({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="texte-meta text-ink-3">{libelle}</dt>
      <dd className="text-pretty text-ink">{children}</dd>
    </div>
  );
}

async function Verification({ params }: { params: PageProps<"/attestations/[code]">["params"] }) {
  await connection();
  const code = normaliserCode((await params).code);
  const a = code ? await attestationPublique(code) : null;
  if (!code || !a) notFound();
  const inscription = a.type === "INSCRIPTION";

  return (
    <>
      <header className="grid gap-2">
        <h1 className="titre-page text-balance">Attestation authentique</h1>
        <p className="text-pretty text-ink-2">
          {a.organisme} a bien édité cette attestation le {jour(a.emiseLe)}.
        </p>
      </header>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid gap-5 p-6 sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <span className="grid size-[52px] place-items-center rounded-tuile bg-success/12 text-success-text">
              <BadgeCheck className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="font-semibold text-ink">{inscription ? "Attestation d’inscription" : "Attestation de fin de formation"}</p>
          </div>
          <dl className="grid gap-4">
            <Ligne libelle="Au nom de">{a.nom}</Ligne>
            <Ligne libelle="Formation">{guillemets(a.formation)}</Ligne>
            <Ligne libelle="Inscription">{jour(a.inscriptionLe)}</Ligne>
            {a.finLe ? <Ligne libelle="Formation terminée">{jour(a.finLe)}</Ligne> : null}
          </dl>
        </div>
        <PiedCarte Icone={Hash}>
          Attestation n°&nbsp;<span className="donnee text-ink">{code}</span>. Comparez ces informations avec le document qui vous a été remis.
        </PiedCarte>
      </Card>
    </>
  );
}
