import { CircleCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { AnciennesAncres } from "@/components/eleve/compte/anciennes-ancres";
import { ChangerAdresse } from "@/components/eleve/compte/changer-adresse";
import { FormulaireProfil } from "@/components/eleve/compte/formulaire-profil";
import { CorpsOnglet, LIGNE, TeteOnglet } from "@/components/eleve/compte/section-compte";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { lireProfil } from "@/lib/compte";
import { exigerUtilisateur } from "@/lib/session";
import { FINE } from "@/lib/typographie";

export const metadata: Metadata = { title: "Mon compte" };

// Retour du lien de confirmation d'une nouvelle adresse (lib/auth.ts) : ?adresse=changee, avec ?error=… s'il a échoué.
function lireRetourAdresse(brut: Record<string, string | string[] | undefined>) {
  const valeur = (cle: string) => (Array.isArray(brut[cle]) ? brut[cle][0] : brut[cle]);
  if (valeur("adresse") !== "changee") return null;
  return valeur("error") ? "echec" : "changee";
}

// Onglet « Profil » de Mon compte (2026-12-11, onglets : app/(eleve)/compte/layout.tsx) : nom, entreprise et adresse
// postale, imprimés sur les attestations (2026-12-10, « tout devrait être au même endroit pour les infos à enregistrer »),
// puis l'adresse e-mail de connexion. Toujours le compte réel, aperçu ou non (ses actions passent par Better-Auth).
export default async function PageProfil({ searchParams }: PageProps<"/compte">) {
  const [utilisateur, params] = await Promise.all([exigerUtilisateur(), searchParams]);
  const profil = await lireProfil(utilisateur.id);
  const retourAdresse = lireRetourAdresse(params);

  return (
    <CorpsOnglet>
      <AnciennesAncres />
      <TeteOnglet titre="Profil" />
      {retourAdresse === "changee" ? (
        <Alert variant="succes">
          <CircleCheck strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Adresse confirmée</AlertTitle>
          <AlertDescription>Votre compte utilise maintenant {utilisateur.email}. C’est cette adresse qu’il faut saisir pour vous connecter.</AlertDescription>
        </Alert>
      ) : retourAdresse === "echec" ? (
        <Alert variant="erreur">
          <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Ce lien de confirmation ne fonctionne plus</AlertTitle>
          <AlertDescription>
            Il a expiré, a déjà servi ou a été ouvert dans un autre compte. Vérifiez l’adresse ci-dessous{FINE}; au besoin, recommencez le changement.
          </AlertDescription>
        </Alert>
      ) : null}
      <Card id="profil" className="scroll-mt-20 gap-0 py-0">
        <div className={LIGNE}>
          <FormulaireProfil profil={{ nom: utilisateur.nom, societe: profil.societe, adresse: profil.adresse }} />
        </div>
        <div className={LIGNE}>
          <ChangerAdresse email={utilisateur.email} />
        </div>
      </Card>
    </CorpsOnglet>
  );
}
