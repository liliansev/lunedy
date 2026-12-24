import "server-only";
import { Document, renderToBuffer, Text, View } from "@react-pdf/renderer";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";
import { Champ, PageDocument, Puce, styles, T } from "./commun";
import type { ContexteInscription } from "./donnees";
import { aujourdhuiIso, blocsMarkdown, heures, jourLong, nombre, nomFichier, pourcent } from "./format";

// Attestation de fin de formation (article L6353-1 du Code du travail) : « À l'issue de la formation, le prestataire
// délivre au stagiaire une attestation mentionnant les objectifs, la nature et la durée de l'action et les résultats de
// l'évaluation des acquis de la formation. » Objectifs et modalités d'évaluation viennent de la fiche de la formation.

export type ResultatsEvaluation = {
  entree: { score: number | null; createdAt: Date } | null;
  sortie: { score: number | null; createdAt: Date } | null;
};

function Attestation({ ctx, evaluation, maintenant }: { ctx: ContexteInscription; evaluation: ResultatsEvaluation; maintenant: Date }) {
  const { organisme, inscription, fiche, heures: h } = ctx;
  const { session } = inscription;
  const objectifs = blocsMarkdown(fiche.objectifs);
  const modalitesEvaluation = blocsMarkdown(fiche.modalitesEvaluation);
  const prevue = session.dureeHeures ?? fiche.dureeHeures ?? null;
  const signataire = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  const { entree, sortie } = evaluation;

  return (
    <Document title={`Attestation de fin de formation, ${inscription.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument organisme={organisme} edite={`Attestation éditée le ${jourLong(maintenant)}.`}>
        <T style={styles.titre}>ATTESTATION DE FIN DE FORMATION</T>
        <T style={styles.sousTitre}>Article L6353-1 du Code du travail</T>

        <Text style={styles.paragraphe}>
          <T>Je soussigné(e) </T>
          <T style={styles.gras}>{organisme.representantNom ?? ""}</T>
          <T>, représentant légal de </T>
          <T style={styles.gras}>{organisme.raisonSociale}</T>
          <T>, atteste que :</T>
        </Text>

        <View style={[styles.encart, { marginTop: 6 }]}>
          <Champ libelle="Stagiaire" valeur={inscription.user.name} />
          {inscription.entreprise ? <Champ libelle="Entreprise" valeur={inscription.entreprise} /> : null}
          <Champ libelle="Formation suivie" valeur={session.formation.titre} />
          <Champ libelle="Session" valeur={session.nom} />
          <Champ libelle="Nature de l’action" valeur="Action de formation (article L6313-1 du Code du travail)" />
          <Champ libelle="Modalité" valeur={LIBELLES_MODALITE[session.modalite]} />
          {session.lieu ? <Champ libelle="Lieu" valeur={session.lieu} /> : null}
          <Champ libelle="Dates" valeur={`du ${jourLong(ctx.du)} au ${jourLong(ctx.au)}`} />
          <Champ libelle="Durée réalisée" valeur={heures(h.heures)} />
          {prevue !== null ? <Champ libelle="Durée prévue" valeur={heures(prevue)} /> : null}
        </View>

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Objectifs de la formation</T>
          {objectifs.length ? (
            objectifs.map((b, i) =>
              b.puce ? (
                <Puce key={i}>{b.texte}</Puce>
              ) : (
                <T key={i} style={styles.paragraphe}>
                  {b.texte}
                </T>
              ),
            )
          ) : (
            <T style={styles.doux}>Objectifs non renseignés dans la fiche de la formation.</T>
          )}
        </View>

        <View style={styles.section} wrap={false}>
          <T style={styles.sectionTitre}>Résultats de l’évaluation des acquis</T>
          {sortie || entree ? (
            <View>
              {sortie ? (
                <Champ
                  libelle="Évaluation de sortie"
                  valeur={
                    sortie.score !== null
                      ? `${pourcent(sortie.score)} de bonnes réponses, le ${jourLong(sortie.createdAt)}`
                      : `répondue le ${jourLong(sortie.createdAt)}`
                  }
                />
              ) : (
                <Champ libelle="Évaluation de sortie" valeur="non réalisée" />
              )}
              {entree ? (
                <Champ
                  libelle="Positionnement d’entrée"
                  valeur={
                    entree.score !== null
                      ? `${pourcent(entree.score)} de bonnes réponses, le ${jourLong(entree.createdAt)}`
                      : `répondu le ${jourLong(entree.createdAt)}`
                  }
                />
              ) : null}
              {sortie?.score != null && entree?.score != null ? (
                <Champ
                  libelle="Progression"
                  valeur={`${sortie.score - entree.score >= 0 ? "+" : ""}${nombre(Math.round((sortie.score - entree.score) * 10) / 10)}\u00a0points entre l’entrée et la sortie`}
                />
              ) : null}
            </View>
          ) : (
            <T style={styles.doux}>Aucune évaluation des acquis enregistrée pour ce stagiaire.</T>
          )}
          {modalitesEvaluation.length ? (
            <View style={{ marginTop: 6 }}>
              <T style={styles.intertitre}>Modalités d’évaluation</T>
              {modalitesEvaluation.map((b, i) =>
                b.puce ? (
                  <Puce key={i}>{b.texte}</Puce>
                ) : (
                  <T key={i} style={[styles.petit, styles.paragraphe]}>
                    {b.texte}
                  </T>
                ),
              )}
            </View>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", marginTop: 16, gap: 24 }} wrap={false}>
          <View style={{ width: 170 }}>
            <Text style={{ marginBottom: 7 }}>
              <T>Fait à </T>
              <T style={styles.gras}>{organisme.ville ?? ""}</T>
            </Text>
            <Text>
              <T>le </T>
              <T style={styles.gras}>{jourLong(maintenant)}</T>
            </Text>
          </View>
          <View style={[styles.cadre, { flex: 1, height: 90, alignItems: "center" }]}>
            <T style={{ textAlign: "center" }}>Cachet et signature de l’organisme</T>
            {signataire ? <T style={[styles.semi, { textAlign: "center", marginTop: 4 }]}>{signataire}</T> : null}
          </View>
        </View>
      </PageDocument>
    </Document>
  );
}

export async function pdfAttestation(ctx: ContexteInscription, evaluation: ResultatsEvaluation, maintenant = new Date()) {
  const buffer = await renderToBuffer(<Attestation ctx={ctx} evaluation={evaluation} maintenant={maintenant} />);
  const fichier = `${nomFichier("attestation-fin-formation", ctx.inscription.user.name, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}
