import "server-only";
import { Document, Page, renderToBuffer, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { AUCUN_ATTENDU } from "@/lib/qualiopi/affectations";
import { etatFormateurs, raisonNonAttendu } from "@/lib/qualiopi/emargement-regles";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";
import { Champ, COULEURS, EnteteOrganisme, PiedOrganisme, styles, T, TraceSignature } from "./commun";
import type { ContexteSession } from "./donnees";
import { aujourdhuiIso, heure, jourCourt, jourLong, nomFichier } from "./format";

// Feuille d'émargement d'une session : une page par créneau (date, heures, intitulé), un stagiaire par ligne avec son
// tracé de signature rendu en vectoriel et l'heure de signature, puis la signature de chaque formateur. Un créneau
// terminé sans signature marque le stagiaire « Absent », justifié ou non si l'équipe l'a noté (le motif reste au dossier
// d'audit : la feuille circule entre les stagiaires) ; entré après le créneau ou sorti avant, il n'est pas attendu.

type Creneau = Pick<ContexteSession["session"]["creneaux"][number], "debut" | "fin">;
type Inscrit = Pick<ContexteSession["session"]["inscriptions"][number], "entreeLe" | "sortieLe">;

// État d'un stagiaire sans signature sur un créneau (feuille PDF et emargement.csv du dossier d'audit)
export function etatAbsence(inscrit: Inscrit, creneau: Creneau, absence: { justifiee: boolean } | undefined, maintenant: Date) {
  const raison = raisonNonAttendu(inscrit, creneau);
  if (raison) return raison === "entree" ? "Non attendu (entrée après le créneau)" : "Non attendu (sorti avant le créneau)";
  if (absence) return absence.justifiee ? "Absent, justifié" : "Absent, non justifié";
  return creneau.fin < maintenant ? "Absent" : "À signer";
}

// Formateurs d'un créneau : signatures reçues, puis noms encore attendus (feuille PDF et emargement.csv). Sans formateur
// relié à la session, le nom saisi dans ses réglages.
export function formateursDuCreneau(ctx: ContexteSession, creneau: ContexteSession["session"]["creneaux"][number]) {
  const signes = creneau.signaturesFormateur;
  const { restants, complet } = etatFormateurs(ctx.attendus.get(creneau.id) ?? AUCUN_ATTENDU, signes);
  if (complet) return { signes, restants: [] };
  if (restants.length) return { signes, restants: restants.map((f) => f.nom) };
  return { signes, restants: ctx.session.formateurNom ? [ctx.session.formateurNom] : [] };
}

function CadreFormateur({ nom, children }: { nom: string; children: ReactNode }) {
  return (
    <View style={[styles.cadre, { width: "48%", minHeight: 72 }]} wrap={false}>
      <T style={[styles.semi, { marginBottom: 4 }]}>Signature du formateur{nom ? ` : ${nom}` : ""}</T>
      {children}
    </View>
  );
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
  const attendus = session.inscriptions.filter((i) => signatures.has(i.id) || !raisonNonAttendu(i, creneau)).length;
  const absences = new Map(creneau.absences.map((a) => [a.inscriptionId, a]));
  const { signes, restants } = formateursDuCreneau(ctx, creneau);
  const formateurs = [...signes.map((s) => s.nomSigne), ...restants];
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
        {formateurs.length ? <Champ libelle={formateurs.length > 1 ? "Formateurs" : "Formateur"} valeur={formateurs.join(", ")} /> : null}
        <Champ libelle="Présents" valeur={`${presents} sur ${attendus}`} />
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
                      const etat = etatAbsence(inscrit, creneau, absences.get(inscrit.id), maintenant);
                      return <T style={etat.startsWith("Absent") ? [styles.semi, { color: COULEURS.alerte }] : [styles.petit, styles.doux]}>{etat}</T>;
                    })()
                  )}
                </View>
                <View style={{ width: 118, paddingHorizontal: 4 }}>
                  {s ? (
                    <>
                      <T style={styles.petit}>
                        {jourCourt(s.signeLe)} à {heure(s.signeLe)}
                      </T>
                      <T style={[styles.petit, styles.doux]}>
                        {s.mode === "LIEN" ? "Par lien, empreinte" : "Empreinte"} {s.empreinte.slice(0, 8)}…
                      </T>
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

      <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {signes.map((s) => (
          <CadreFormateur key={s.id} nom={s.nomSigne}>
            <TraceSignature trace={s.trace} largeur={126} />
            <T style={[styles.petit, styles.doux]}>
              Signée le {jourLong(s.signeLe)} à {heure(s.signeLe)}
              {s.empreinte ? `, empreinte ${s.empreinte.slice(0, 8)}…` : ""}
            </T>
          </CadreFormateur>
        ))}
        {(restants.length || signes.length ? restants : [""]).map((nom, i) => (
          <CadreFormateur key={`${nom}-${i}`} nom={nom}>
            <T style={[styles.doux, { marginTop: 8 }]}>Non signée.</T>
          </CadreFormateur>
        ))}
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
