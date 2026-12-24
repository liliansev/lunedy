import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { identiteSociete, PageLegale, type Section } from "@/components/legal/page-legale";
import { Skeleton } from "@/components/ui/skeleton";
import { clesDataFast } from "@/lib/datafast";
import { marque } from "@/lib/marque";
import { prestatairesPaiement } from "@/lib/prestataires-paiement";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { lireReglages } from "@/lib/reglages";

// Politique de confidentialité de la plateforme, pour une installation en marque blanche (lib/marque-base.ts : lien par
// défaut quand MARQUE_CONFIDENTIALITE_URL n'est pas donnée).
export const metadata: Metadata = { title: "Politique de confidentialité" };

const MISE_A_JOUR = "5 décembre 2026";

export default function PageConfidentialite() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Confidentialite />
    </Suspense>
  );
}

async function Confidentialite() {
  await connection();
  const [{ organisme }, { contact }, { creem, stripe }] = await Promise.all([lireReglagesQualiopi(), lireReglages(), prestatairesPaiement()]);
  const societe = identiteSociete(organisme, marque.nom);
  const responsable = societe.nom;
  const site = marque.domaineApp;
  const hebergeur = marque.hebergeur ? marque.hebergeur.split(",")[0].trim() : "Hébergeur";
  // Stripe reste un prestataire tant qu'une offre s'y vend, que le Lab y est abonné ou que son portail client sert.
  const stripeAussi = stripe || marque.lab || Boolean(marque.portailStripe);
  const deux = creem && stripeAussi;
  const encaisseurs = deux ? "Creem et Stripe" : creem ? "Creem" : "Stripe";

  const sections: Section[] = [
    {
      titre: "Responsable du traitement",
      paragraphes: [
        `Cette politique explique quelles données personnelles sont traitées lorsque vous utilisez la plateforme de formation ${site}, pourquoi elles le sont et comment exercer vos droits. Elle s'inscrit dans le cadre du Règlement général sur la protection des données (RGPD, règlement UE 2016/679) et de la loi Informatique et Libertés modifiée.`,
      ],
      lignes: [
        ...societe.lignes.map((l) => (l.terme === "Société" ? { ...l, terme: "Responsable" } : l)),
        { terme: "Marque", valeur: marque.nom },
        { terme: "Contact données", valeur: contact },
      ],
    },
    {
      titre: "Données traitées et finalités",
      paragraphes: [
        "Nous ne collectons que les données utiles à chaque usage ci-dessous. Elles ne sont ni vendues, ni louées, ni utilisées pour vous proposer de la publicité personnalisée.",
      ],
    },
    {
      titre: "Achat d'une formation",
      lignes: [
        {
          terme: "Données",
          valeur: `Nom, adresse e-mail, pays et adresse de facturation, offre achetée, montant, date et statut du paiement, historique de l'abonnement s'il y en a un. Les données de carte bancaire sont saisies directement sur la page de paiement de ${deux ? "Creem ou de Stripe" : encaisseurs} : nous n'y avons jamais accès en clair et ne les conservons pas.`,
        },
        {
          terme: "Finalités",
          valeur: "Traiter la commande, ouvrir votre accès, émettre la facture, gérer les abonnements en cours, les remboursements et les réclamations.",
        },
        { terme: "Base légale", valeur: "Exécution du contrat ; obligation légale pour la facturation et la comptabilité." },
        {
          terme: "Conservation",
          valeur: "Pendant toute la relation commerciale, puis 10 ans pour les pièces comptables (article L.123-22 du Code de commerce).",
        },
      ],
    },
    {
      titre: "Compte et suivi des formations",
      lignes: [
        {
          terme: "Données",
          valeur:
            "Nom, adresse e-mail, accès et leur échéance, progression dans les leçons et position de lecture des vidéos, réponses aux quiz, livrables déposés et leur correction, notes et marque-pages privés, questions et réponses publiées sous les leçons, captures jointes, préférences d'e-mails, dates de connexion et de visite.",
        },
        {
          terme: "Finalités",
          valeur:
            "Vous donner accès aux formations, reprendre là où vous vous êtes arrêté, corriger vos livrables, répondre à vos questions, mesurer l'usage des formations pour les améliorer.",
        },
        { terme: "Base légale", valeur: "Exécution du contrat ; intérêt légitime à améliorer les formations pour la mesure d'usage." },
        {
          terme: "Conservation",
          valeur:
            "Tant que votre compte existe. Depuis « Mon compte », vous pouvez télécharger vos données et supprimer votre compte : tout est alors effacé, sauf vos questions publiées, gardées sans votre nom pour ne pas couper les fils de réponses.",
        },
      ],
    },
    {
      titre: "Connexion",
      lignes: [
        {
          terme: "Données",
          valeur:
            "Adresse e-mail, liens de connexion à usage unique, sessions ouvertes (adresse IP et navigateur). Si vous choisissez « Continuer avec Google », Google nous confirme votre adresse ; aucun jeton Google n'est conservé.",
        },
        { terme: "Finalités", valeur: "Vous connecter sans mot de passe et protéger votre compte contre les abus." },
        { terme: "Base légale", valeur: "Exécution du contrat ; intérêt légitime à sécuriser la plateforme." },
        { terme: "Conservation", valeur: "Lien de connexion : quelques minutes ; session : jusqu'à sa fin ou votre déconnexion." },
      ],
    },
    {
      titre: "E-mails et support",
      lignes: [
        {
          terme: "Données",
          valeur:
            "Adresse e-mail, nom, contenu de vos messages, e-mails envoyés par la plateforme (connexion, accès, réponses à vos questions, rappels de lives) et leur statut de remise.",
        },
        { terme: "Finalités", valeur: "Vous envoyer les e-mails liés à vos formations, répondre à vos demandes, traiter les réclamations." },
        {
          terme: "Base légale",
          valeur:
            "Exécution du contrat. Les e-mails facultatifs (réponses, mentions, suivi) se coupent depuis « Mon compte » ou par le lien présent dans chacun d'eux.",
        },
        { terme: "Conservation", valeur: "Pendant la relation commerciale ; 3 ans après le dernier échange pour les autres personnes." },
      ],
    },
    {
      titre: "Sécurité et journaux techniques",
      lignes: [
        { terme: "Données", valeur: "Adresse IP, date et heure, page demandée, navigateur, codes d'erreur." },
        { terme: "Finalités", valeur: "Faire fonctionner la plateforme, la protéger contre les abus et diagnostiquer les erreurs." },
        { terme: "Base légale", valeur: "Intérêt légitime à assurer la sécurité et la disponibilité de la plateforme." },
        { terme: "Conservation", valeur: "Courte durée, de quelques jours à quelques semaines." },
      ],
    },
    {
      titre: "Destinataires et prestataires",
      paragraphes: [
        `Vos données sont accessibles à ${organisme.representantNom || "l'équipe"}${organisme.representantNom ? `, dirigeant de ${responsable},` : ""} et aux prestataires ci-dessous, chacun pour la seule mission qui le concerne. Ces prestataires agissent comme sous-traitants, sauf lorsqu'ils sont indiqués comme responsables de leur propre traitement. Vos données peuvent aussi être communiquées aux autorités administratives ou judiciaires lorsque la loi l'impose.`,
      ],
      lignes: [
        { terme: hebergeur, valeur: "Hébergement de la plateforme et de sa base de données, en Europe." },
        ...(creem
          ? [
              {
                terme: "Creem",
                valeur:
                  "Paiement des formations (carte bancaire, Apple Pay, Google Pay), facturation et TVA, en revendeur agréé (« Merchant of Record »). Creem est aussi responsable de ses propres traitements (prévention de la fraude, obligations fiscales).",
              },
            ]
          : []),
        ...(stripeAussi
          ? [
              {
                terme: "Stripe",
                valeur: creem
                  ? "Abonnements en cours et achats passés par Stripe : paiement, facturation et portail client. Stripe est aussi responsable de ses propres traitements (prévention de la fraude, Link)."
                  : "Paiement en ligne, facturation, gestion des abonnements et portail client. Stripe est aussi responsable de ses propres traitements (prévention de la fraude, Link).",
              },
            ]
          : []),
        { terme: "Resend", valeur: "Envoi des e-mails de la plateforme." },
        { terme: "Vimeo", valeur: "Hébergement et diffusion des vidéos des leçons." },
        { terme: "Cloudflare R2", valeur: "Stockage des fichiers joints aux leçons, des livrables et des captures, en Europe." },
        { terme: "Google", valeur: "Connexion avec un compte Google, si vous la choisissez." },
        ...(clesDataFast().size
          ? [
              {
                terme: "DataFast",
                valeur:
                  "Mesure des ventes venues de nos sites de présentation : pour un achat qui en vient, son montant, sa référence et l'adresse e-mail de l'achat lui sont transmis, afin de relier la vente à la visite qui l'a précédée (intérêt légitime à mesurer l'efficacité de ces sites).",
              },
            ]
          : []),
      ],
    },
    {
      titre: "Transferts hors de l'Union européenne",
      paragraphes: [
        "Plusieurs prestataires sont établis hors de l'Union européenne, notamment aux États-Unis, ou peuvent y accéder aux données. Ces transferts sont encadrés, selon le prestataire, par la décision d'adéquation de la Commission européenne relative au cadre de protection des données UE–États-Unis (Data Privacy Framework) lorsque le prestataire y est certifié, ou par les clauses contractuelles types adoptées par la Commission européenne.",
        `Vous pouvez obtenir des informations sur les garanties applicables à un prestataire en écrivant à ${contact}.`,
      ],
    },
    {
      titre: "Vos droits",
      paragraphes: ["Vous disposez à tout moment des droits suivants sur vos données :"],
      liste: [
        "droit d'accès et de rectification ;",
        "droit à l'effacement ;",
        "droit à la limitation du traitement ;",
        "droit à la portabilité ;",
        "droit d'opposition ;",
        "droit de retirer votre consentement à tout moment, sans remettre en cause les traitements déjà réalisés ;",
        "droit de définir des directives sur le sort de vos données après votre décès.",
      ],
    },
    {
      titre: "Exercer vos droits",
      paragraphes: [
        `Depuis « Mon compte », vous pouvez modifier votre nom et votre adresse, télécharger vos données et supprimer votre compte. Pour toute autre demande, écrivez à ${contact}. Nous répondons dans un délai d'un mois à compter de la réception de votre demande ; ce délai peut être prolongé de deux mois si la demande est complexe, et vous en êtes alors informé. En cas de doute sur votre identité, un justificatif peut vous être demandé.`,
        "Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la Commission nationale de l'informatique et des libertés (CNIL), sur www.cnil.fr.",
      ],
    },
    {
      titre: "Cookies et stockage local",
      paragraphes: [
        `La plateforme ne dépose aucun cookie publicitaire ni de mesure d'audience. Elle n'enregistre dans votre navigateur que ce qui est nécessaire à son fonctionnement : le cookie de session qui vous garde connecté, votre choix de thème (clair ou sombre) et, pendant une connexion, la dernière adresse saisie. ${deux ? "Creem et Stripe déposent leurs propres cookies, nécessaires au paiement, sur leur page de paiement" : `${encaisseurs} dépose ses propres cookies, nécessaires au paiement, sur sa page de paiement`}.`,
      ],
    },
    {
      titre: "Sécurité",
      paragraphes: [
        `La plateforme est servie exclusivement en HTTPS. L'accès aux outils qui contiennent vos données est limité et protégé par authentification. Les fichiers et vidéos ne se lisent que par des liens signés à durée courte. Les paiements sont traités par ${encaisseurs} ; aucune donnée de carte bancaire n'est stockée par ${responsable}.`,
      ],
    },
    {
      titre: "Évolution de cette politique",
      paragraphes: [
        `Cette politique peut évoluer, notamment en cas de changement de prestataire. La date de dernière mise à jour figure en haut de la page. Pour toute question, écrivez à ${contact}.`,
      ],
    },
  ];

  return <PageLegale surtitre={marque.nom} titre="Politique de confidentialité" miseAJour={MISE_A_JOUR} sections={sections} />;
}
