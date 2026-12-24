import { CadrePublic } from "@/components/auth/cadre-public";
import { LienContact } from "@/components/contact";
import { CarteIntrouvable } from "@/components/page-introuvable";
import { buttonVariants } from "@/components/ui/button";

// Numéro d'attestation inconnu (faute de frappe, document modifié) : la personne qui vérifie n'a pas de compte, donc ni
// « Aller à mon espace » ni retour à l'accueil (constat du 2026-12-10). On lui dit de relire le numéro, et à qui écrire.
// Le <title> de React 19 nomme l'onglet (seul le not-found.tsx racine accepte `metadata`).
export default function AttestationIntrouvable() {
  return (
    <CadrePublic sansAide>
      <title>Attestation introuvable</title>
      <CarteIntrouvable
        titre="Aucune attestation sous ce numéro"
        texte="Vérifiez le numéro imprimé au pied de l’attestation"
        actions={<LienContact className={buttonVariants({ variant: "outline" })}>Nous écrire</LienContact>}
        aide="Les lettres O et I comptent comme les chiffres 0 et 1."
      />
    </CadrePublic>
  );
}
