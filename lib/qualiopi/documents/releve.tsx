import "server-only";
import { Document, renderToBuffer, View } from "@react-pdf/renderer";
import { LIBELLES_FINANCEMENT, LIBELLES_MODALITE, LIBELLES_STATUT_INSCRIPTION } from "@/lib/validations/qualiopi";
import { Champ, COULEURS, PageDocument, styles, T } from "./commun";
import type { ContexteInscription, JourReleve } from "./donnees";
import { aujourdhuiIso, duree, heure, heures, jourLong, jourSemaineDate, nomFichier, nombre } from "./format";

// Relevé de réalisation (preuve d'assiduité en distanciel, indicateur 11 et contrôles des financeurs) : par jour de
// Paris pendant la session, le temps passé sur les leçons de la formation (TempsLecon, page visible et active), les
// leçons ouvertes et terminées, les quiz, les créneaux signés (heure et empreinte abrégée de la signature), et le total.

const empreinteCourte = (e: string) => `${e.slice(0, 12)}…`;

function Jour({ j }: { j: JourReleve }) {
  return (
    <View style={{ marginBottom: 10 }} wrap={false}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          borderBottomWidth: 0.75,
          borderBottomColor: COULEURS.encre,
          paddingBottom: 2,
          marginBottom: 4,
        }}
      >
        <T style={styles.gras}>{jourSemaineDate(j.jour)}</T>
        {/* Temps des leçons du jour ; un jour de classe virtuelle sans leçon n'affiche pas « 0 min » (le créneau dit ses heures) */}
        {j.secondes > 0 || !j.signatures.length ? <T style={styles.gras}>{duree(j.secondes)}</T> : null}
      </View>
      {j.lecons.length ? (
        <View style={{ marginBottom: 3 }}>
          <T style={[styles.petit, styles.semi, styles.doux]}>Leçons ouvertes</T>
          {j.lecons.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", paddingLeft: 6 }}>
              <T style={[styles.petit, { flex: 1 }]}>
                {l.module} · {l.titre}
              </T>
              <T style={[styles.petit, { width: 60, textAlign: "right" }]}>{duree(l.secondes)}</T>
            </View>
          ))}
        </View>
      ) : null}
      {j.terminees.length ? (
        <View style={{ marginBottom: 3 }}>
          <T style={[styles.petit, styles.semi, styles.doux]}>Leçons terminées</T>
          <T style={[styles.petit, { paddingLeft: 6 }]}>{j.terminees.join(" ; ")}</T>
        </View>
      ) : null}
      {j.quiz.length ? (
        <View style={{ marginBottom: 3 }}>
          <T style={[styles.petit, styles.semi, styles.doux]}>Quiz</T>
          {j.quiz.map((q, i) => (
            <T key={i} style={[styles.petit, { paddingLeft: 6 }]}>
              {heure(q.heure)} · {q.titre} : {nombre(q.score)}
              {" "}% ({q.reussie ? "réussi" : "non réussi"})
            </T>
          ))}
        </View>
      ) : null}
      {j.signatures.length ? (
        <View>
          <T style={[styles.petit, styles.semi, styles.doux]}>Créneaux signés</T>
          {j.signatures.map((s, i) => (
            <T key={i} style={[styles.petit, { paddingLeft: 6 }]}>
              {s.intitule} ({heure(s.debut)} à {heure(s.fin)}), signé à {heure(s.signeLe)}, empreinte {empreinteCourte(s.empreinte)}
            </T>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Releve({ ctx, jours, maintenant }: { ctx: ContexteInscription; jours: JourReleve[]; maintenant: Date }) {
  const { organisme, inscription, heures: h } = ctx;
  const { session } = inscription;
  return (
    <Document title={`Relevé de réalisation, ${inscription.user.name}`} author={organisme.raisonSociale} language="fr-FR">
      <PageDocument
        organisme={organisme}
        edite={`Relevé édité le ${jourLong(maintenant)} à ${heure(maintenant)}, heures de Paris.`}
      >
        <T style={styles.titre}>RELEVÉ DE RÉALISATION</T>
        <T style={styles.sousTitre}>Preuve d’assiduité de la formation à distance</T>

        <View>
          <Champ libelle="Stagiaire" valeur={inscription.user.name} />
          <Champ libelle="Adresse e-mail" valeur={inscription.user.email} />
          {inscription.entreprise ? <Champ libelle="Entreprise" valeur={inscription.entreprise} /> : null}
          <Champ
            libelle="Financement"
            valeur={`${LIBELLES_FINANCEMENT[inscription.financement]}${inscription.numeroDossier ? `, dossier ${inscription.numeroDossier}` : ""}`}
          />
          <Champ libelle="Statut" valeur={LIBELLES_STATUT_INSCRIPTION[inscription.statut]} />
        </View>
        <View style={{ marginTop: 4 }}>
          <Champ libelle="Formation" valeur={session.formation.titre} />
          <Champ libelle="Session" valeur={`${session.nom} (${LIBELLES_MODALITE[session.modalite]})`} />
          <Champ libelle="Dates de la session" valeur={`du ${jourLong(session.debut)} au ${jourLong(session.fin)}`} />
          {inscription.entreeLe || inscription.sortieLe ? (
            <Champ
              libelle="Entrée et sortie"
              valeur={`${inscription.entreeLe ? `entrée le ${jourLong(inscription.entreeLe)}` : "entrée non notée"}${inscription.sortieLe ? `, sortie le ${jourLong(inscription.sortieLe)}` : ""}${inscription.motifSortie ? ` (${inscription.motifSortie})` : ""}`}
            />
          ) : null}
        </View>

        <View style={[styles.encart, { marginTop: 10, flexDirection: "row", justifyContent: "space-between" }]} wrap={false}>
          <View>
            <T style={[styles.petit, styles.doux]}>Temps passé sur les leçons</T>
            <T style={styles.gras}>{duree(h.distanceSecondes)}</T>
          </View>
          <View>
            <T style={[styles.petit, styles.doux]}>Créneaux signés</T>
            <T style={styles.gras}>
              {h.creneauxSignes} sur {h.creneauxTotal} ({duree(h.creneauxSecondes)})
            </T>
          </View>
          <View>
            <T style={[styles.petit, styles.doux]}>Heures retenues</T>
            <T style={styles.gras}>
              {heures(h.heures)}
              {h.saisie ? " (saisies)" : ""}
            </T>
          </View>
          <View>
            <T style={[styles.petit, styles.doux]}>Jours d’activité</T>
            <T style={styles.gras}>{jours.length}</T>
          </View>
        </View>
        <T style={[styles.petit, styles.doux, { marginTop: 4 }]}>
          {h.saisie ? "Heures saisies par l’équipe de l’organisme ; le temps mesuré sur la plateforme est détaillé ci-dessous. " : ""}
          Le temps passé ne compte que lorsque la page de la leçon est ouverte, visible et active. Chaque signature est horodatée et scellée par une empreinte
          SHA-256 du tracé, de la date, de l’adresse IP et du navigateur.
        </T>

        <View style={styles.section}>
          <T style={styles.sectionTitre}>Activité par jour</T>
          {jours.length ? jours.map((j) => <Jour key={j.jour.getTime()} j={j} />) : <T style={styles.doux}>Aucune activité enregistrée pendant la session.</T>}
        </View>

      </PageDocument>
    </Document>
  );
}

export async function pdfReleve(ctx: ContexteInscription, jours: JourReleve[], maintenant = new Date()) {
  const buffer = await renderToBuffer(<Releve ctx={ctx} jours={jours} maintenant={maintenant} />);
  const fichier = `${nomFichier("releve-realisation", ctx.inscription.user.name, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}
