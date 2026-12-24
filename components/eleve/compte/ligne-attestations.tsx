"use client";

import { ArrowRight, FileCheck, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { LigneMenu } from "@/components/eleve/ligne-menu";
import { MenuItem, MenuItemIcon, MenuSeparator } from "@/components/ui/menu";

type Type = "INSCRIPTION" | "FIN";

// Ce que le menu propose pour un type d'attestation (lib/attestations, EtatAttestation), dates déjà écrites :
// l'éditer, la retélécharger telle qu'elle a été éditée, ou attendre la fin de la formation.
export type ChoixAttestation =
  | { mode: "editer"; editee: string | null }
  | { mode: "garder"; code: string; editee: string }
  | { mode: "attendre"; reste: string | null };

const ECHEC = "L’attestation n’a pas pu être téléchargée. Vérifiez votre connexion puis réessayez.";
const LIBELLE: Record<Type, string> = { INSCRIPTION: "Attestation d’inscription", FIN: "Attestation de fin de formation" };
const ICONE: Record<Type, ReactNode> = { INSCRIPTION: <FileText strokeWidth={1.75} />, FIN: <FileCheck strokeWidth={1.75} /> };

// Une formation dans l'onglet « Attestations » de Mon compte (/compte/attestations). Au clic ça ouvre le menu avec les
// liens d'attestation inscription, fin de formation. » La ligne ouvre un menu : l'attestation d'inscription, celle de
// fin (grisée avec ce qui reste tant que la formation n'est pas finie) et « Continuer la formation ». Puis (2026-12-11,
// « les attestations sont liées au compte de la personne comme les factures, c'est immuable ; il doit les retrouver
// même s'il n'a plus accès à la formation ») : une attestation déjà éditée dit sa date, et reste téléchargeable telle
// quelle quand l'élève ne peut plus l'éditer (GET /api/compte/attestations/<numéro>). Éditer la demande au serveur
// (POST /api/compte/attestations), qui l'édite au nom et à l'entreprise du profil, ou redonne la même si rien n'a
// changé ; le fichier se télécharge sans quitter la page, le menu se referme et la ligne tourne jusqu'au fichier. En
// aperçu (« Voir en tant que »), l'admin reçoit la même attestation marquée « aperçu », au nom du compte regardé, sans
// numéro ni enregistrement (`apercu` envoyé à l'API, qui revérifie).
export function LigneAttestations({
  formationId,
  formation,
  visuel,
  sous,
  inscription,
  fin,
  continuer,
  apercu = false,
}: {
  formationId: string;
  formation: string;
  visuel: ReactNode;
  sous: string;
  inscription: ChoixAttestation | null;
  fin: ChoixAttestation | null;
  /** Adresse de la formation, tant qu'il reste à la suivre. */
  continuer: string | null;
  apercu?: boolean;
}) {
  const router = useRouter();
  const [enCours, setEnCours] = useState<Type | null>(null);

  async function telecharger(type: Type, choix: ChoixAttestation) {
    if (enCours || choix.mode === "attendre") return;
    setEnCours(type);
    try {
      const r =
        choix.mode === "garder"
          ? await fetch(`/api/compte/attestations/${encodeURIComponent(choix.code)}`)
          : await fetch("/api/compte/attestations", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ formationId, type, apercu }),
            });
      if (!r.ok) {
        toast.error((await r.text().catch(() => "")) || ECHEC);
        return;
      }
      const fichier = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "attestation.pdf";
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = fichier;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast(apercu ? "Aperçu téléchargé, sans numéro ni enregistrement." : `${LIBELLE[type]} téléchargée.`);
      // Une édition peut avoir créé l'attestation : sa date paraît dans le menu
      if (choix.mode === "editer" && !apercu) router.refresh();
    } catch (erreur) {
      console.error(erreur);
      toast.error(ECHEC);
    } finally {
      setEnCours(null);
    }
  }

  function element(type: Type, choix: ChoixAttestation | null) {
    if (!choix) return null;
    if (choix.mode === "attendre") {
      // Grisée mais lisible (pas d'opacité) : elle dit ce qui reste avant de pouvoir l'obtenir
      return (
        <MenuItem key={type} label={LIBELLE[type]} disabled className="data-[disabled]:opacity-100">
          <MenuItemIcon>{ICONE[type]}</MenuItemIcon>
          <span className="grid min-w-0 gap-0.5 text-ink-3">
            <span>{LIBELLE[type]}</span>
            <span className="text-xs text-pretty">{choix.reste ? `Il vous reste ${choix.reste}` : "Quand toutes les leçons seront terminées"}</span>
          </span>
        </MenuItem>
      );
    }
    return (
      // Sans promesse rendue : le menu se referme aussitôt (une promesse le tiendrait ouvert, l'élément en attente),
      // et c'est la ligne qui tourne jusqu'au fichier.
      <MenuItem
        key={type}
        label={LIBELLE[type]}
        onSelect={() => {
          void telecharger(type, choix);
        }}
      >
        <MenuItemIcon>{ICONE[type]}</MenuItemIcon>
        {choix.editee ? (
          <span className="grid min-w-0 gap-0.5">
            <span>{LIBELLE[type]}</span>
            <span className="text-xs text-ink-3">{`Éditée le ${choix.editee}`}</span>
          </span>
        ) : (
          LIBELLE[type]
        )}
      </MenuItem>
    );
  }

  return (
    <LigneMenu
      visuel={visuel}
      titre={formation}
      sous={sous}
      occupe={enCours !== null}
      nomMenu="attestations"
      menu={
        <>
          {element("INSCRIPTION", inscription)}
          {element("FIN", fin)}
          {continuer ? (
            <>
              <MenuSeparator />
              <MenuItem label="Continuer la formation" render={<Link href={continuer} />}>
                <MenuItemIcon>
                  <ArrowRight strokeWidth={1.75} />
                </MenuItemIcon>
                Continuer la formation
              </MenuItem>
            </>
          ) : null}
        </>
      }
    />
  );
}
