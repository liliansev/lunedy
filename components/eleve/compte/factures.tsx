import { ReceiptEuro } from "lucide-react";
import Link from "next/link";
import { LienFacturation, LIGNE } from "@/components/eleve/compte/section-compte";
import { EtatVide } from "@/components/etat-vide";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dateCourte, suite } from "@/components/eleve/format";
import type { AchatEleve } from "@/lib/documents-eleve";
import { dateInsecable } from "@/lib/typographie";
import { cn } from "@/lib/utils";

function montant(m: { centimes: number; devise: string }) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: m.devise }).format(m.centimes / 100);
}

// Onglet « Factures » de Mon compte (2026-12-10, puis onglet le 2026-12-11). Rien à montrer : un état vide. Aucun
// prestataire n'est nommé.
export function ListeFactures({
  achats,
  portailStripe,
  facturesStripe,
  abonnementStripe,
}: {
  achats: AchatEleve[];
  portailStripe: string | null;
  facturesStripe: boolean;
  abonnementStripe: boolean;
}) {
  // Une facture s'ouvre chez Creem pour un achat d'offre, dans le portail Stripe pour un achat d'avant
  const lignes = achats.map((a) => ({ ...a, facture: a.fournisseur === "creem" || Boolean(portailStripe) }));
  const precedents = facturesStripe && portailStripe && !achats.some((a) => a.fournisseur !== "creem") ? portailStripe : null;
  const viaCreem = achats.some((a) => a.fournisseur === "creem");
  if (!achats.length && !precedents)
    return (
      <Card className="py-0">
        <EtatVide
          Icone={ReceiptEuro}
          titre="Aucune facture pour l’instant"
          action={
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Revenir à l’accueil
            </Link>
          }
        >
          Chaque achat aura ici sa facture
        </EtatVide>
      </Card>
    );

  return (
    <Card className="gap-0 py-0">
      {lignes.map((a) => (
        <div key={a.reference} className={cn(LIGNE, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1")}>
          <div className="grid min-w-0 gap-0.5">
            <span className="truncate font-semibold text-ink" title={a.titre}>
              {a.titre}
            </span>
            <span className="texte-meta text-ink-3">
              {suite(dateInsecable(dateCourte(a.le)), a.montant ? montant(a.montant) : null, a.test ? "Achat d’essai" : null)}
            </span>
          </div>
          {a.facture ? (
            <LienFacturation href={`/api/compte/factures/${encodeURIComponent(a.reference)}`} petit>
              Facture<span className="sr-only">, {a.titre}</span>
            </LienFacturation>
          ) : null}
        </div>
      ))}
      {precedents ? (
        <div className={cn(LIGNE, "grid gap-2")}>
          <div>
            <LienFacturation href={precedents}>{abonnementStripe ? "Abonnement et anciennes factures" : "Anciennes factures"}</LienFacturation>
          </div>
          <p className="texte-meta text-pretty text-ink-3">{`Achats d’avant le ${dateInsecable("5 décembre 2026")}, avec l’adresse e-mail de l’achat`}</p>
        </div>
      ) : null}
      {viaCreem ? (
        <p className={cn(LIGNE, "texte-meta text-pretty text-ink-3")}>
          Au téléchargement de la facture, vous pouvez y ajouter le nom et l’adresse de votre entreprise.
        </p>
      ) : null}
    </Card>
  );
}
