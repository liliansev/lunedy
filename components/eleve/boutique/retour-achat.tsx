import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { type RetourAchat, retourAchatSchema } from "@/lib/boutique";
import { FINE } from "@/lib/typographie";

const MESSAGES: Record<RetourAchat, { titre: string; texte: string; ton: "attention" | "info" | "succes" }> = {
  // Aussi le retour d'une lecture en échec dans /acheter (app/acheter/[formule]/route.ts) : le texte vaut pour les deux.
  indisponible: {
    titre: "Cette formule n’est pas disponible",
    texte: "Rien n’a été payé. Réessayez dans un instant, ou choisissez une autre formule s’il y en a une.",
    ton: "attention",
  },
  terminees: { titre: "Les inscriptions sont terminées", texte: `Rien n’a été payé${FINE}: cette offre ne prend plus d’inscription.`, ton: "attention" },
  complet: { titre: "Il n’y a plus de place", texte: `Rien n’a été payé${FINE}: toutes les places de cette offre sont prises.`, ton: "attention" },
  inscrit: { titre: "Votre inscription est déjà faite", texte: `Rien n’a été payé${FINE}: votre accès est déjà ouvert.`, ton: "succes" },
  deja: {
    titre: "Vous avez déjà tout ce que donne cette offre",
    texte: `Rien n’a été payé${FINE}: ses accès sont déjà ouverts sur votre compte.`,
    ton: "info",
  },
  essai: {
    titre: "Essai déjà utilisé",
    texte: `Rien n’a été payé${FINE}: l’essai de cette offre ne se prend qu’une fois. Choisissez une formule sans essai.`,
    ton: "info",
  },
  apercu: { titre: "Achat impossible en aperçu", texte: `Vous regardez l’espace en aperçu${FINE}: quittez l’aperçu pour acheter.`, ton: "info" },
};

// Retour de /acheter/<formule> quand l'achat n'a pas pu partir vers Stripe (?achat=…) : un encart en tête de page qui
// dit pourquoi, et que rien n'a été payé. Paramètre inconnu : rien.
export function RetourAchatEncart({ raison }: { raison: string | string[] | undefined }) {
  const lue = retourAchatSchema.safeParse(raison);
  if (!lue.success) return null;
  const message = MESSAGES[lue.data];
  const Icone = message.ton === "succes" ? CircleCheck : message.ton === "info" ? Info : TriangleAlert;
  return (
    <Alert variant={message.ton} role="status">
      <Icone strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>{message.titre}</AlertTitle>
      <AlertDescription>{message.texte}</AlertDescription>
    </Alert>
  );
}
