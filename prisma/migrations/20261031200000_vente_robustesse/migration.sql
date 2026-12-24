-- Robustesse de la vente des offres, additive : état réel des liens de paiement chez Stripe (écart montré sur la page
-- de l'offre, « Réaligner ») et alertes envoyées une seule fois à l'adresse de contact. Rien à reprendre : la colonne est
-- facultative (null tant que le lien n'a pas été relu, le tour des inscriptions la remplit) et la table naît vide.

-- Dernier état lu ou écrit chez Stripe du lien de la formule
ALTER TABLE "Formule" ADD COLUMN "lienActif" BOOLEAN;

-- Alertes à l'administration (échec durable du webhook, surréservation, échéances non planifiées), une par clé
CREATE TABLE "AlerteEnvoyee" (
    "cle" TEXT NOT NULL,
    "envoyeeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlerteEnvoyee_pkey" PRIMARY KEY ("cle")
);
