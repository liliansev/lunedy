import "server-only";
import { Document, renderToBuffer, Text, View } from "@react-pdf/renderer";
import { Case, COULEURS, EXPOSANT, PageDocument, styles, T } from "./commun";
import type { ContexteInscription } from "./donnees";
import { aujourdhuiIso, heures, jourLong, nomFichier } from "./format";

// Certificat de réalisation, fidèle au modèle du ministère du Travail applicable depuis le 1er juin 2020 (version
// « action concourant au développement des compétences », relevée sur la copie publiée par la DREETS Occitanie) :
// mêmes libellés, mêmes cases, mêmes renvois, rempli avec l'organisme, le stagiaire, la session et les heures réalisées
// (lib/qualiopi/heures.ts). Le papier à en-tête demandé par le modèle est l'en-tête de l'organisme.

function Ligne({ avant, valeur, apres }: { avant: string; valeur: string; apres?: string }) {
  return (
    <Text style={{ marginBottom: 5 }}>
      <T>{avant}</T>
      <T style={styles.gras}>{valeur}</T>
      {apres ? <T>{apres}</T> : null}
    </Text>
  );
}

function Certificat({ ctx, maintenant }: { ctx: ContexteInscription; maintenant: Date }) {
  const { organisme, inscription, heures: h } = ctx;
  const signataire = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  return (
    <Document title={`Certificat de réalisation, ${inscription.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Certificat édité le ${jourLong(maintenant)}.`}>
        <T style={[styles.titre, { marginBottom: 20 }]}>CERTIFICAT DE RÉALISATION</T>

        <Ligne avant="Je soussigné(e) " valeur={organisme.representantNom ?? ""} />
        <Text style={{ marginBottom: 5 }}>
          <T style={styles.gras}>représentant légal du dispensateur de l’action concourant au développement des compétences </T>
          <T style={styles.gras}>{organisme.raisonSociale}</T>
          <T>,</T>
        </Text>
        <T style={[styles.gras, { marginBottom: 12 }]}>atteste que :</T>

        <Ligne avant="Mme/M. " valeur={inscription.user.name} />
        <Ligne avant="salarié(e) de l’entreprise " valeur={inscription.entreprise ?? "sans objet"} />
        <Ligne avant="a suivi l’action " valeur={inscription.session.formation.titre} />

        <T style={[styles.italique, { marginTop: 8, marginBottom: 6 }]}>Nature de l’action concourant au développement des compétences :</T>
        <Case cochee libelle="action de formation" appel="1" />
        <Case cochee={false} libelle="bilan de compétences" />
        <Case cochee={false} libelle="action de VAE" />
        <Case cochee={false} libelle="action de formation par apprentissage" />

        <View style={{ marginTop: 12 }}>
          <Text style={{ marginBottom: 5 }}>
            <T>qui s’est déroulée du </T>
            <T style={styles.gras}>{jourLong(ctx.du)}</T>
            <T> au </T>
            <T style={styles.gras}>{jourLong(ctx.au)}</T>
          </Text>
          <Text style={{ marginBottom: 5 }}>
            <T>pour une durée de </T>
            <T style={styles.gras}>{heures(h.heures)}</T>
            <T> réalisées.</T>
            <Text style={EXPOSANT}>2</Text>
          </Text>
        </View>

        <T style={{ marginTop: 10, textAlign: "justify" }}>
          Sans préjudice des délais imposés par les règles fiscales, comptables ou commerciales, je m’engage à conserver l’ensemble des pièces justificatives
          qui ont permis d’établir le présent certificat pendant une durée de 3 ans à compter de la fin de l’année du dernier paiement. En cas de cofinancement
          des fonds européens la durée de conservation est étendue conformément aux obligations conventionnelles spécifiques.
        </T>

        <View style={{ flexDirection: "row", marginTop: 18, gap: 24 }} wrap={false}>
          <View style={{ width: 170 }}>
            <Ligne avant="Fait à : " valeur={organisme.ville ?? ""} />
            <Ligne avant="Le : " valeur={jourLong(maintenant)} />
          </View>
          <View style={[styles.cadre, { flex: 1, height: 110, alignItems: "center" }]}>
            <T style={{ textAlign: "center" }}>Cachet et signature</T>
            <T style={{ textAlign: "center" }}>du responsable du dispensateur de formation</T>
            <T style={[styles.italique, { textAlign: "center", marginBottom: 6 }]}>(nom, prénom, qualité du signataire)</T>
            {signataire ? <T style={[styles.semi, { textAlign: "center" }]}>{signataire}</T> : null}
          </View>
        </View>

        <View style={{ marginTop: 16, borderTopWidth: 0.5, borderTopColor: COULEURS.encre, width: 160, marginBottom: 4 }} />
        <T style={[styles.petit, { marginBottom: 2 }]}>
          1 Lorsque l’action est mise en œuvre dans le cadre d’un projet de transition professionnelle, le certificat de réalisation doit être transmis
          mensuellement.
        </T>
        <T style={styles.petit}>
          2 Dans le cadre des formations à distance prendre en compte la réalisation des activités pédagogiques et le temps estimé pour les réaliser.
        </T>
      </PageDocument>
    </Document>
  );
}

export async function pdfCertificat(ctx: ContexteInscription, maintenant = new Date()) {
  const buffer = await renderToBuffer(<Certificat ctx={ctx} maintenant={maintenant} />);
  const fichier = `${nomFichier("certificat-realisation", ctx.inscription.user.name, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}
