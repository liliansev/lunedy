import { couperNotifications, eleveDuJeton, type SujetDesabonnement, sujetDesabonnement } from "@/lib/compte";
import { prisma } from "@/lib/db";
import { urlApp } from "@/lib/organisme/contexte";

// Préférence de chaque sujet (même table que lib/compte.ts, PREFERENCE).
const PREFERENCE = { commentaires: "notifCommentaires", automatisations: "emailsAutomatisations" } as const;

// « Réactiver ces e-mails », juste après un désabonnement depuis la page (toucher trop rapide) : même jeton, même
// journal que « Mon compte » (`compte.preference`), avec `par: "lien"`.
async function reactiverNotifications(userId: string, sujet: SujetDesabonnement) {
  const cle = PREFERENCE[sujet];
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { [cle]: true } }),
    prisma.activite.create({ data: { userId, type: "compte.preference", details: { [cle]: true, par: "lien" } } }),
  ]);
}

// « Ne plus recevoir ces e-mails » (réponses et mentions sous les leçons, ou e-mails de l'équipe envoyés par une
// automatisation : `sujet`) : sans session, le jeton signé de l'e-mail suffit (lib/compte.ts). Deux appelants :
// - les boutons de la page /connexion/desabonnement (formulaire, champ `jeton`), renvoyés vers la page qui confirme ;
//   `action=reactiver` rallume ce qui vient d'être coupé (seulement depuis ce formulaire) ;
// - le désabonnement en un clic des messageries (RFC 8058 : POST `List-Unsubscribe=One-Click`, jeton dans l'adresse),
//   qui attend un simple 200 et ne fait que couper.
// Jamais en GET : un antivirus de messagerie qui ouvre le lien ne change rien.
export async function POST(requete: Request) {
  const adresse = new URL(requete.url);
  let formulaire: FormData | null = null;
  try {
    formulaire = await requete.formData();
  } catch {
    // Corps vide ou illisible : le jeton de l'adresse suffit.
  }
  const jeton = formulaire?.get("jeton") ?? adresse.searchParams.get("jeton");
  const sujet = sujetDesabonnement(formulaire?.get("sujet") ?? adresse.searchParams.get("sujet"));
  const unClic = formulaire?.get("List-Unsubscribe") === "One-Click";
  const reactiver = !unClic && formulaire?.get("action") === "reactiver";
  const page = (parametres: Record<string, string>) => {
    const url = new URL("/connexion/desabonnement", urlApp());
    for (const [cle, valeur] of Object.entries(parametres)) url.searchParams.set(cle, valeur);
    return Response.redirect(url, 303);
  };
  const lien = { jeton: String(jeton ?? ""), ...(sujet !== "commentaires" ? { sujet } : {}) };
  let eleve: Awaited<ReturnType<typeof eleveDuJeton>>;
  try {
    eleve = await eleveDuJeton(jeton, sujet);
    if (eleve && reactiver && !eleve.actif) await reactiverNotifications(eleve.id, sujet);
    else if (eleve?.actif && !reactiver) await couperNotifications(eleve.id, unClic ? "un-clic" : "lien", sujet);
  } catch (erreur) {
    // Base injoignable : rien ne change ; la messagerie réessaiera (503), l'élève voit la page avec un message clair.
    console.error(`[compte] ${reactiver ? "réactivation" : "désabonnement"} non enregistré`, sujet, erreur);
    if (unClic) return new Response("Désabonnement momentanément impossible, réessayez plus tard.", { status: 503, headers: { "Retry-After": "300" } });
    return page({ ...lien, erreur: "1" });
  }
  if (!eleve) return unClic ? new Response("Lien invalide.", { status: 404 }) : page({});
  if (unClic) return new Response(sujet === "automatisations" ? "E-mails de l’équipe coupés." : "E-mails de réponses et de mentions coupés.", { status: 200 });
  return page({ ...lien, ...(reactiver ? { reactive: "1" } : { fait: "1" }) });
}
