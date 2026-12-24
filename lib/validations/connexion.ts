import { z } from "zod";
import { EMAIL, INSECABLE } from "@/lib/typographie";

// Champ vide : un oubli, pas une faute de format ; chaque cas a son message.
export const connexionSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, `Saisissez votre adresse ${EMAIL}.`)
    .pipe(z.email(`Saisissez une adresse ${EMAIL} valide, par exemple prenom@exemple.fr.`)),
});

export type ConnexionInput = z.infer<typeof connexionSchema>;

// N'accepte qu'un chemin interne, pour ne jamais rediriger vers un autre site après connexion.
export function suiteSure(suite: string | null | undefined) {
  return suite && suite.startsWith("/") && !suite.startsWith("//") && !suite.startsWith("/\\") ? suite : "/";
}

// Suite par défaut (« / », aucune page demandée) : l'arrivée selon le rôle (app/(auth)/connexion/arrivee/route.ts), pour
// que l'admin aille droit à l'administration sans passer par l'accueil élève. Une page demandée reste celle demandée.
export const ARRIVEE = "/connexion/arrivee";
export const suiteDeConnexion = (suite: string) => (suite === "/" ? ARRIVEE : suite);

// Durée de vie d'un lien de connexion : la valeur appliquée (lib/auth.ts) et ce que l'élève en lit (e-mails, pages de
// connexion) viennent d'ici, pour ne jamais se contredire.
// Demandé sur la page de connexion, le lien est attendu : 15 minutes suffisent. Après un achat, l'e-mail d'accès arrive
// sans que l'élève l'attende devant sa boîte ; il l'ouvre le soir ou le lendemain, et le premier geste de l'acheteur ne
// doit pas être un lien périmé : 24 heures. Dans les deux cas, le lien ne sert qu'une fois.
export type DureeLien = { secondes: number; libelle: string };
export const DUREE_LIEN: DureeLien = { secondes: 15 * 60, libelle: `15${INSECABLE}minutes` };
export const DUREE_LIEN_ACHAT: DureeLien = { secondes: 24 * 60 * 60, libelle: `24${INSECABLE}heures` };
