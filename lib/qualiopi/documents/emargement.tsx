import "server-only";
import { Document, Page, renderToBuffer, View } from "@react-pdf/renderer";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";
import { Champ, COULEURS, EnteteOrganisme, PiedOrganisme, styles, T, TraceSignature } from "./commun";
import type { ContexteSession } from "./donnees";
import { aujourdhuiIso, heure, jourCourt, jourLong, nomFichier } from "./format";

// Feuille d'émargement d'une session : une page par créneau (date, heures, intitulé), un stagiaire par ligne avec son
// tracé de signature rendu en vectoriel et l'heure de signature, puis la signature du formateur. Un créneau terminé sans
// signature marque le stagiaire « Absent » ; un stagiaire entré après le créneau ou sorti avant n'est pas attendu.

type Creneau = Pick<ContexteSession["session"]["creneaux"][number], "debut" | "fin">;
type Inscrit = Pick<ContexteSession["session"]["inscriptions"][number], "entreeLe" | "sortieLe">;

// État d'un stagiaire sans signature sur un créneau (feuille PDF et emargement.csv du dossier d'audit)
export function etatAbsence(inscrit: Inscrit, creneau: Creneau, maintenant: Date) {
  if (inscrit.entreeLe && inscrit.entreeLe > creneau.fin) return "Non attendu (entrée après le créneau)";
  if (inscrit.sortieLe && inscrit.sortieLe < creneau.debut) return "Non attendu (sorti avant le créneau)";
  return creneau.fin < maintenant ? "Absent" : "À signer";
}

function PageCreneau({
  ctx,
  creneau,
  maintenant,
  edite,
}: {
  ctx: ContexteSession;
  creneau: ContexteSession["session"]["creneaux"][number];
  maintenant: Date;
  edite: string;
}) {
  const { session, organisme } = ctx;
  const signatures = new Map(creneau.signatures.map((s) => [s.inscriptionId, s]));
  const presents = session.inscriptions.filter((i) => signatures.has(i.id)).length;
  const formateur = creneau.formateurNom ?? session.formateurNom;
  return (
    <Page size="A4" style={styles.page}>
      <EnteteOrganisme organisme={organisme} />
      <T style={styles.titre}>FEUILLE D’ÉMARGEMENT</T>
      <T style={[styles.sousTitre, { marginBottom: 16 }]}>
        {session.formation.titre} · {session.nom}
      </T>

      <View style={[styles.encart, { marginBottom: 10 }]}>
        <Champ libelle="Date" valeur={`${jourLong(creneau.debut)}, de ${heure(creneau.debut)} à ${heure(creneau.fin)} (heure de Paris)`} />
        <Champ libelle="Intitulé" valeur={creneau.intitule ?? creneau.evenement?.titre ?? "Créneau de formation"} />
        <Champ libelle="Modalité" valeur={LIBELLES_MODALITE[session.modalite]} />
        {session.lieu ? <Champ libelle="Lieu" valeur={session.lieu} /> : null}
        {formateur ? <Champ libelle="Formateur" valeur={formateur} /> : null}
        <Champ libelle="Présents" valeur={`${presents} sur ${session.inscriptions.length}`} />
      </View>

      <View style={styles.tableau}>
        <View style={styles.tableauEntete} fixed>
          <T style={[styles.tableauEnteteCellule, { flex: 1 }]}>Stagiaire</T>
          <T style={[styles.tableauEnteteCellule, { width: 130 }]}>Signature</T>
          <T style={[styles.tableauEnteteCellule, { width: 118 }]}>Signé le</T>
        </View>
        {session.inscriptions.length ? (
          session.inscriptions.map((inscrit) => {
            const s = signatures.get(inscrit.id);
            return (
              <View key={inscrit.id} style={[styles.tableauLigne, { minHeight: 42, paddingVertical: 2, alignItems: "center" }]} wrap={false}>
                <View style={{ flex: 1, paddingHorizontal: 4 }}>
                  <T style={styles.semi}>{inscrit.user.name}</T>
                  <T style={[styles.petit, styles.doux]}>{inscrit.user.email}</T>
                </View>
                <View style={{ width: 130, paddingHorizontal: 4 }}>
                  {s ? (
                    <TraceSignature trace={s.trace} largeur={111} />
                  ) : (
                    (() => {
                      const etat = etatAbsence(inscrit, creneau, maintenant);
                      return <T style={etat === "Absent" ? [styles.semi, { color: COULEURS.alerte }] : [styles.petit, styles.doux]}>{etat}</T>;
                    })()
                  )}
                </View>
                <View style={{ width: 118, paddingHorizontal: 4 }}>
                  {s ? (
                    <>
                      <T style={styles.petit}>
                        {jourCourt(s.signeLe)} à {heure(s.signeLe)}
                      </T>
                      <T style={[styles.petit, styles.doux]}>Empreinte {s.empreinte.slice(0, 8)}…</T>
                    </>
                  ) : null}
                </View>
              </View>
            );
          })
        ) : (
          <View style={styles.tableauLigne}>
            <T style={[styles.tableauCellule, styles.doux]}>Aucun stagiaire inscrit à la session.</T>
          </View>
        )}
      </View>

      <View style={{ marginTop: 14, flexDirection: "row", gap: 16 }} wrap={false}>
        <View style={[styles.cadre, { flex: 1, minHeight: 72 }]}>
          <T style={[styles.semi, { marginBottom: 4 }]}>Signature du formateur{formateur ? ` : ${formateur}` : ""}</T>
          {creneau.formateurTrace ? (
            <>
              <TraceSignature trace={creneau.formateurTrace} largeur={126} />
              {creneau.formateurSigneLe ? (
                <T style={[styles.petit, styles.doux]}>
                  Signée le {jourLong(creneau.formateurSigneLe)} à {heure(creneau.formateurSigneLe)}
                </T>
              ) : null}
            </>
          ) : (
            <T style={[styles.doux, { marginTop: 8 }]}>Non signée.</T>
          )}
        </View>
      </View>
      <PiedOrganisme organisme={organisme} edite={edite} />
    </Page>
  );
}

function Emargement({ ctx, maintenant }: { ctx: ContexteSession; maintenant: Date }) {
  const { session, organisme } = ctx;
  const edite = `Feuille éditée le ${jourLong(maintenant)} à ${heure(maintenant)}. Signatures électroniques simples, horodatées et scellées (SHA-256).`;
  return (
    <Document title={`Feuille d’émargement, ${session.nom}`} author={organisme.raisonSociale} language="fr-FR">
      {session.creneaux.length ? (
        session.creneaux.map((c) => <PageCreneau key={c.id} ctx={ctx} creneau={c} maintenant={maintenant} edite={edite} />)
      ) : (
        <Page size="A4" style={styles.page}>
          <EnteteOrganisme organisme={organisme} />
          <T style={styles.titre}>FEUILLE D’ÉMARGEMENT</T>
          <T style={styles.sousTitre}>
            {session.formation.titre} · {session.nom}
          </T>
          <T style={styles.doux}>Aucun créneau d’émargement n’est prévu pour cette session.</T>
          <PiedOrganisme organisme={organisme} edite={edite} />
        </Page>
      )}
    </Document>
  );
}

export async function pdfEmargement(ctx: ContexteSession, maintenant = new Date()) {
  const buffer = await renderToBuffer(<Emargement ctx={ctx} maintenant={maintenant} />);
  const fichier = `${nomFichier("emargement", ctx.session.nom, aujourdhuiIso(maintenant))}.pdf`;
  return { buffer, fichier };
}
