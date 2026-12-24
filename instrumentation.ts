// Au démarrage du serveur Node : file de préparation des vidéos envoyées depuis le navigateur, tour des rappels de lives,
// tour des messages de fin de module ou de formation (envois en échec ou en attente du quota), tour d'une heure qui
// efface les captures des commentaires jamais publiées ou sous un message supprimé, tour des inscriptions (liens de
// paiement éteints à la fin des inscriptions ou quand l'offre est complète, lib/offres.ts), tour des e-mails d'accès d'un
// achat qui ne sont pas partis (lib/email-achat.ts), et tour des automatisations (fins d'accès, événements restés en
// attente, lib/automatisations.ts).
// Rien n'est attendu ici : le serveur répond tout de suite, les tours démarrent à côté.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Plusieurs organismes : le registre est lu avant de servir la première requête, puis chaque tour de fond passe sur
    // chaque organisme actif (lib/organisme/taches.ts).
    const { demarrerRegistre, modeMulti } = await import("@/lib/organisme/registre");
    if (modeMulti()) {
      // Pages prérendues d'une image construite pour un seul organisme : elles porteraient sa marque sur tous les hôtes
      const { multiConstruit } = await import("@/lib/organisme/construction");
      if (!multiConstruit()) throw new Error("[registre] REGISTRE_DATABASE_URL donnée à une image construite sans NEXT_PUBLIC_MULTI_ORGANISMES=1");
      await demarrerRegistre();
    } else {
      // Image pour plusieurs organismes sans registre : elle n'aurait ni base ni marque à servir
      const { multiConstruit } = await import("@/lib/organisme/construction");
      if (multiConstruit() && process.env.NODE_ENV === "production")
        throw new Error("[registre] image construite avec NEXT_PUBLIC_MULTI_ORGANISMES=1 : REGISTRE_DATABASE_URL manque");
      // Marque blanche : une image construite pour une autre marque que celle du serveur est signalée (variables changées
      // sans reconstruire).
      const { marque } = await import("@/lib/marque");
      const { marqueDuBuild } = await import("@/lib/marque-base");
      const duBuild = marqueDuBuild();
      if (duBuild.nom !== marque.nom || duBuild.accent?.couleur !== marque.accent?.couleur) {
        console.error(
          `[marque] image construite pour « ${duBuild.nom} », serveur lancé pour « ${marque.nom} » : reconstruisez l'image pour que les pages prérendues suivent.`,
        );
      }
    }
    const { demarrerRappels } = await import("@/lib/rappels");
    demarrerRappels();
    const { demarrerMessagesFin } = await import("@/lib/fin");
    demarrerMessagesFin();
    const { demarrerMenageCaptures } = await import("@/lib/commentaires");
    demarrerMenageCaptures();
    const { demarrerSuiviInscriptions } = await import("@/lib/offres");
    demarrerSuiviInscriptions();
    const { demarrerEmailsAchat } = await import("@/lib/email-achat");
    demarrerEmailsAchat();
    const { demarrerTourAutomatisations } = await import("@/lib/automatisations");
    demarrerTourAutomatisations();
    // Pack Qualiopi : questionnaire de satisfaction à froid envoyé 90 jours après la fin de session (lib/qualiopi/froid.ts)
    const { demarrerQuestionnairesFroid } = await import("@/lib/qualiopi/froid");
    demarrerQuestionnairesFroid();
    // Inscrits actifs du mois, et mois terminés figés (lib/inscrits-actifs.ts)
    const { demarrerInscritsActifs } = await import("@/lib/inscrits-actifs");
    demarrerInscritsActifs();
  }
}
