"use client";

import { ExternalLink } from "lucide-react";
import { useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { relierStripeAction } from "@/app/(admin)/admin/reglages/stripe-actions";
import { Button } from "@/components/admin/controles";
import { Badge } from "@/components/ui/badge";
import { echecAction } from "@/lib/action-echouee";
import type { EtatConnect } from "@/lib/organisme/stripe-connect";

// Paiements d'un organisme du registre (Stripe Connect, lib/organisme/stripe-connect.ts) : relier son compte Stripe, puis
// compléter l'inscription chez Stripe. Les ventes (offres, liens de paiement) passent par ce compte une fois actif.
const TEXTES: Record<Exclude<EtatConnect["etat"], "sans_objet">, { badge: string | null; texte: string; bouton: string | null }> = {
  indisponible: { badge: null, texte: "Les paiements ne sont pas encore ouverts sur cet espace.", bouton: null },
  non_relie: { badge: null, texte: "Reliez votre compte Stripe pour vendre vos offres et encaisser les paiements.", bouton: "Relier mon compte Stripe" },
  a_completer: { badge: "À compléter", texte: "Stripe attend encore quelques informations sur votre organisme.", bouton: "Compléter chez Stripe" },
  en_verification: { badge: "En vérification", texte: "Stripe vérifie vos informations. Les paiements s’ouvriront ensuite.", bouton: "Revoir chez Stripe" },
  actif: { badge: "Actif", texte: "Les paiements de vos offres arrivent sur votre compte Stripe.", bouton: null },
  erreur: { badge: null, texte: "Stripe ne répond pas pour le moment. Rechargez la page dans un instant.", bouton: null },
};

export function PaiementsStripe({ etat }: { etat: Exclude<EtatConnect, { etat: "sans_objet" }> }) {
  const [enCours, demarrer] = useTransition();
  const t = TEXTES[etat.etat];
  const nom = "nom" in etat ? etat.nom : null;

  function relier() {
    demarrer(async () => {
      try {
        const r = await relierStripeAction();
        if (r?.erreur) toast.error(r.erreur);
      } catch (e) {
        // La redirection vers Stripe passe par une exception de Next, laissée à React
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        toast.error(echecAction("réglages, compte Stripe", e));
      }
    });
  }

  return (
    <div className="grid gap-3 px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{nom ?? "Compte Stripe"}</p>
        {t.badge ? <Badge variant={etat.etat === "actif" ? "valide" : "neutre"}>{t.badge}</Badge> : null}
      </div>
      <p className="max-w-texte text-sm text-pretty text-ink-2">{t.texte}</p>
      {t.bouton ? (
        <Button className="w-fit" onClick={relier} disabled={enCours} aria-busy={enCours}>
          {t.bouton}
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Button>
      ) : null}
      {etat.etat === "actif" ? (
        <a
          href="https://dashboard.stripe.com"
          target="_blank"
          rel="noopener noreferrer"
          className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm"
        >
          Ouvrir mon tableau de bord Stripe
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      ) : null}
    </div>
  );
}
