import "server-only";
import { createHmac } from "node:crypto";
import { formationsDuMenu } from "@/lib/catalogue";
import { env } from "@/lib/env";
import { fonctionActive } from "@/lib/fonctions";
import { organismeCourant } from "@/lib/organisme/contexte";
import { utilisateurReel } from "@/lib/session";

// Chat des élèves. Chatwoot, libre et auto-hébergé, à la place d'Intercom ou de Crisp. La bulle
// (components/eleve/chat/widget-chat.tsx) n'apparaît que pour un élève réellement connecté (rôle ELEVE : ni l'admin,
// qui répond depuis Chatwoot, ni un formateur ou un juré, ni un aperçu), quand la fonction « Chat d'aide » est allumée
// (Réglages, Fonctions) et que Chatwoot est réglé (CHATWOOT_*, organisme unique). Identité vérifiée : la boîte « Site
// web » de Chatwoot exige l'empreinte HMAC-SHA256 de l'identifiant, calculée ici avec sa clé (CHATWOOT_HMAC_TOKEN,
// jamais envoyée au navigateur). Sans elle, un élève pourrait se faire passer pour un autre dans le chat et lire ses
// conversations. L'identifiant est celui du compte, l'adresse et le nom suivent. L'agent qui répond (n8n) lit les
// formations de l'élève par /api/v1/assistant, avec sa propre clé.

export type ChatEleve = {
  url: string;
  jeton: string;
  identifiant: string;
  empreinte: string;
  nom: string;
  email: string;
  // Attributs du contact dans Chatwoot, visibles par l'équipe à côté de la conversation (clés définies dans Chatwoot)
  attributs: Record<string, string>;
};

export const empreinteIdentite = (identifiant: string, cle: string) => createHmac("sha256", cle).update(identifiant).digest("hex");

// Lu sous <Suspense> (session) par components/eleve/chat/chat-eleve.tsx. Rend null dès qu'une condition manque, sans
// rien lire de plus : la plupart des pages vues par l'admin ne touchent ni aux formations ni aux réglages.
export async function chatDeLEleve(): Promise<ChatEleve | null> {
  const { CHATWOOT_URL: url, CHATWOOT_WEBSITE_TOKEN: jeton, CHATWOOT_HMAC_TOKEN: cle } = env;
  if (!url || !jeton || !cle) return null;
  const org = organismeCourant();
  if (!org.unique) return null;
  const utilisateur = await utilisateurReel();
  if (utilisateur?.role !== "ELEVE") return null;
  if (!(await fonctionActive("chat"))) return null;

  const formations = await formationsDuMenu(utilisateur.id).catch((erreur: unknown) => {
    console.error("[chat] formations non lues", erreur);
    return null;
  });
  const attributs: Record<string, string> = { fiche_eleve: `${org.urlApp}/admin/eleves/${utilisateur.id}` };
  if (formations) attributs.formations = formations.length ? formations.map((f) => `${f.titre} (${f.terminees}/${f.totalLecons})`).join(", ") : "Aucune";

  return {
    url: url.replace(/\/+$/, ""),
    jeton,
    identifiant: utilisateur.id,
    empreinte: empreinteIdentite(utilisateur.id, cle),
    nom: utilisateur.nom,
    email: utilisateur.email,
    attributs,
  };
}
