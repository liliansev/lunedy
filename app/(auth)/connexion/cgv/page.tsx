import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { identiteSociete, PageLegale, type Section } from "@/components/legal/page-legale";
import { Skeleton } from "@/components/ui/skeleton";
import { marque } from "@/lib/marque";
import { prestatairesPaiement } from "@/lib/prestataires-paiement";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { lireReglages } from "@/lib/reglages";
import { LIBELLES_MENTION_TVA } from "@/lib/validations/qualiopi";

// Conditions générales de vente et d'utilisation d'une installation en marque blanche (lib/marque-base.ts : lien par
// défaut quand MARQUE_CGV_URL n'est pas donnée). Le paiement se dit d'après qui encaisse (lib/prestataires-paiement.ts)
// : Creem, revendeur agréé, pour les offres,
// Stripe pour ce qui s'y vend encore et le Lab.
export const metadata: Metadata = { title: "Conditions générales de vente" };

const MISE_A_JOUR = "5 décembre 2026";

export default function PageCgv() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Cgv />
    </Suspense>
  );
}

async function Cgv() {
  await connection();
  const [{ organisme }, { contact }, { creem, stripe }] = await Promise.all([lireReglagesQualiopi(), lireReglages(), prestatairesPaiement()]);
  const societe = identiteSociete(organisme, marque.nom);
  const vendeur = societe.nom;
  const site = marque.domaineApp;
  const mentionTva = organisme.mentionTva ? ` ${LIBELLES_MENTION_TVA[organisme.mentionTva]}.` : "";
  // Creem vend toutes taxes comprises et reverse la TVA : la mention de TVA de l'organisme ne vaut que sans lui.
  const prix = creem
    ? "Les prix sont indiqués en euros ; le prix affiché est le montant total à payer, toutes taxes comprises."
    : `Les prix sont indiqués en euros ; le prix affiché est le montant total à payer.${mentionTva}`;
  const STRIPE =
    "sur la page de paiement sécurisée de Stripe, prestataire certifié PCI-DSS, par carte bancaire, Link ou, lorsque l'offre le propose, en plusieurs fois, selon votre éligibilité";
  const SANS_CARTE =
    "Aucune information bancaire n'est stockée par le Vendeur. Les transactions sont sécurisées par le protocole 3D Secure si la banque émettrice le requiert.";
  const paiement = creem
    ? [
        "Les formations se paient en ligne sur la page de paiement sécurisée de Creem (creem.io), revendeur agréé (« Merchant of Record ») qui encaisse le paiement, émet la facture et reverse la TVA, par carte bancaire, Apple Pay ou Google Pay.",
        ...(stripe ? [`Certaines offres se règlent ${STRIPE}.`] : []),
        SANS_CARTE,
        `La commande est validée à la confirmation du paiement par ${stripe ? "le prestataire de paiement" : "Creem"}. Le reçu et la facture sont envoyés par e-mail dans la foulée.`,
      ]
    : [
        `Le paiement s'effectue en ligne, ${STRIPE}.`,
        SANS_CARTE,
        "La commande est validée à la confirmation du paiement par Stripe. Une facture est envoyée par e-mail dans la foulée.",
      ];
  const remboursement = creem
    ? `Le même moyen de paiement que celui utilisé pour l'achat (carte bancaire, Apple Pay ou Google Pay), effectué par ${stripe ? "le prestataire qui a encaissé le paiement" : "Creem"}. Le délai d'apparition sur votre relevé dépend ensuite de votre banque.`
    : "Le même moyen de paiement que celui utilisé pour l'achat. Le délai d'apparition sur votre relevé dépend ensuite de votre banque.";

  const sections: Section[] = [
    {
      titre: "Vendeur",
      lignes: [
        ...societe.lignes,
        { terme: "Marque", valeur: marque.nom },
        { terme: "Plateforme", valeur: site },
        { terme: "Contact et support", valeur: contact },
      ],
    },
    {
      titre: "Objet et champ d'application",
      paragraphes: [
        `Les présentes conditions générales de vente et d'utilisation (« Conditions ») régissent les relations contractuelles entre ${vendeur} (« le Vendeur »), qui exploite la marque « ${marque.nom} », et toute personne, particulier ou professionnel (« le Client »), qui achète une formation du Vendeur ou y accède sur la plateforme ${site}.`,
        "Toute commande implique l'acceptation pleine et entière des présentes Conditions, accessibles à tout moment depuis le pied des pages de la plateforme. Les Conditions applicables sont celles en vigueur à la date de la commande.",
      ],
    },
    {
      titre: "Offres et prix",
      paragraphes: [
        "Le contenu de chaque formation (leçons, durée, exercices) et son prix sont décrits sur la page de l'offre. Le prix applicable est celui affiché sur la page de l'offre et sur la page de paiement au moment de la commande.",
        prix,
      ],
    },
    {
      titre: "Paiement",
      paragraphes: paiement,
    },
    {
      titre: "Accès aux formations",
      paragraphes: [
        `L'accès est ouvert sur la plateforme ${site} dès la confirmation du paiement : un e-mail contenant un lien de connexion personnel est envoyé à l'adresse utilisée pour l'achat.`,
        "L'accès à une formation achetée en paiement unique est illimité dans le temps (« accès à vie »), tant que la plateforme reste opérationnelle et pendant 5 ans au moins à compter de la date d'achat. Il n'est conditionné à aucun renouvellement ni abonnement.",
        "Les formations peuvent porter sur des outils édités par des tiers. L'accès à ces outils, leurs tarifs et leurs conditions relèvent de leurs éditeurs ; un compte ou un abonnement auprès d'eux peut être nécessaire pour pratiquer.",
      ],
    },
    ...(marque.lab
      ? [
          {
            titre: "Abonnés du Lab (abonnements souscrits avant le 23 septembre 2026)",
            paragraphes: [
              "L'abonnement Le Lab n'est plus proposé à la souscription depuis le 23 septembre 2026. Les abonnements souscrits avant cette date se poursuivent aux conditions acceptées lors de la souscription.",
              `Vous pouvez résilier votre abonnement à tout moment, avant la prochaine échéance pour éviter le prélèvement suivant, depuis l'espace de facturation ouvert par « Mon compte » (portail de Stripe, qui prélève ces abonnements) ou en écrivant à ${contact}.`,
              "Après la résiliation, l'accès au Lab reste ouvert jusqu'à la fin de la période déjà payée, et aucun nouveau prélèvement n'est effectué.",
            ],
          },
        ]
      : []),
    {
      titre: "Garantie 14 jours satisfait ou remboursé",
      paragraphes: [
        `Chaque formation est garantie satisfait ou remboursé pendant 14 jours à compter de la date d'achat. Si elle ne vous convient pas, pour quelque raison que ce soit, un e-mail à ${contact} envoyé dans ce délai suffit : vous êtes remboursé intégralement, sans justification.`,
        "La garantie s'applique même si vous avez déjà commencé à suivre la formation. C'est une garantie commerciale : elle s'ajoute aux droits que vous tenez de la loi et ne les réduit pas. Une fois le remboursement effectué, l'accès à la formation concernée est clôturé.",
      ],
    },
    {
      titre: "Droit de rétractation",
      paragraphes: [
        "Conformément à l'article L.221-18 du Code de la consommation, le Client particulier dispose d'un délai de 14 jours à compter de la conclusion du contrat pour exercer son droit de rétractation.",
        "Les formations sont un contenu numérique fourni en ligne, accessible dès la confirmation du paiement. Conformément à l'article L.221-28, 13° du même code, le droit de rétractation ne peut plus être exercé lorsque l'exécution a commencé avec votre accord préalable exprès et votre renoncement exprès à ce droit.",
        "Cette exception ne vous prive pas du remboursement : pendant les 14 jours qui suivent l'achat, la garantie commerciale décrite ci-dessus vous permet d'être remboursé intégralement d'une formation, même après y avoir accédé, sur simple demande par e-mail.",
        `Pour exercer ce droit, adressez une déclaration sans ambiguïté à ${contact}, en indiquant l'offre concernée, la date de commande et l'adresse e-mail utilisée pour l'achat.`,
        "Le droit de rétractation ne s'applique pas aux achats effectués par un professionnel pour les besoins de son activité, sauf dans les cas prévus par l'article L.221-3 du Code de la consommation. La garantie 14 jours, elle, s'applique à tout acheteur, particulier ou professionnel.",
      ],
    },
    {
      titre: "Remboursement",
      lignes: [
        {
          terme: "Comment demander",
          valeur: `Un e-mail à ${contact} dans les 14 jours suivant l'achat, en indiquant la formation concernée et l'adresse e-mail utilisée pour l'achat. Aucune justification n'est demandée.`,
        },
        {
          terme: "Délai de traitement",
          valeur: "La demande est confirmée par e-mail et le remboursement est effectué au plus tard 14 jours après sa réception.",
        },
        {
          terme: "Moyen de remboursement",
          valeur: remboursement,
        },
        { terme: "Montant", valeur: "Remboursement intégral du prix payé pour la formation, sans frais." },
      ],
    },
    {
      titre: "Utilisation des contenus et de la plateforme",
      paragraphes: [
        "L'achat d'une formation accorde un droit d'usage strictement personnel et non transférable du contenu pédagogique. Toute reproduction, diffusion publique ou revente, totale ou partielle, est interdite.",
        "Les accès à la plateforme sont nominatifs : ils ne doivent pas être partagés. Tout abus entraîne la résiliation immédiate sans remboursement et, le cas échéant, des poursuites (article L.122-4 du Code de la propriété intellectuelle).",
        "Vous restez responsable des questions et commentaires que vous publiez sous les leçons. Les propos illicites ou injurieux, le spam et la prospection non sollicitée auprès des autres élèves sont interdits ; le Vendeur peut retirer un contenu qui enfreint ces règles.",
        `Les textes, vidéos, supports et ressources des formations sont la propriété du Vendeur. Les marques citées appartiennent à leurs propriétaires respectifs. Les formations sont conçues et vendues de manière indépendante par ${vendeur} : les éditeurs des outils cités n'en sont ni les vendeurs ni les garants.`,
      ],
    },
    {
      titre: "Responsabilité",
      paragraphes: [
        "Le Vendeur s'engage à fournir un contenu de qualité, à jour et techniquement accessible. Il ne peut toutefois garantir de résultat commercial ou financier à la suite d'une formation : l'application des connaissances reste à la charge et sous la responsabilité du Client.",
        "En cas d'indisponibilité technique de la plateforme de plus de 48 heures, le Client peut demander un geste commercial adapté (par exemple un délai d'accès supplémentaire).",
        "Le Vendeur n'est pas responsable des évolutions, interruptions ou changements de tarifs des outils tiers présentés dans les formations.",
      ],
    },
    {
      titre: "Données personnelles",
      paragraphes: [
        `Les données nécessaires à la commande et à l'accès aux formations sont traitées par ${vendeur}. Leur utilisation, les prestataires concernés et vos droits sont décrits dans la politique de confidentialité.`,
      ],
    },
    {
      titre: "Support et réclamations",
      paragraphes: [
        `Pour toute question sur une commande, un accès, un remboursement ou une réclamation, écrivez à ${contact}, en précisant l'adresse e-mail utilisée pour l'achat.`,
      ],
    },
    {
      titre: "Droit applicable et litiges",
      paragraphes: [
        "Les présentes Conditions sont régies par le droit français.",
        `En cas de litige, le Client est invité à contacter d'abord le Vendeur à ${contact} pour rechercher une solution amiable.`,
        organisme.mediateur
          ? `À défaut, conformément à l'article L.612-1 du Code de la consommation, le Client particulier peut recourir gratuitement au médiateur de la consommation dont relève le Vendeur : ${organisme.mediateur}. En dernier ressort, les tribunaux français sont seuls compétents.`
          : `À défaut, conformément à l'article L.612-1 du Code de la consommation, le Client particulier a le droit de recourir gratuitement à un médiateur de la consommation, dont les coordonnées sont communiquées sur simple demande à ${contact}. En dernier ressort, les tribunaux français sont seuls compétents.`,
      ],
    },
  ];

  return <PageLegale surtitre={marque.nom} titre="Conditions générales de vente et d'utilisation" miseAJour={MISE_A_JOUR} sections={sections} />;
}
